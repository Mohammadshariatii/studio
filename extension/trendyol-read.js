// خواندن صفحه‌ی کالای Trendyol: قیمت مبدأ، عنوان، برند، مسیر دسته، وزن و حجم.
// تابع خالص است (فقط HTML و متن صفحه را می‌گیرد) تا با HTML نمونه تست شود.
// هم در content script افزونه اجرا می‌شود و هم در تست‌ها؛ برای همین روی globalThis گذاشته می‌شود.

(() => {
  /** «1.989,06» یا «7450» یا 7450 → عدد. */
  function toNumber(raw) {
    if (typeof raw === "number") return raw;
    if (typeof raw !== "string") return undefined;
    const s = raw.trim();
    const n = /,\d{1,2}$/.test(s) ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s.replace(/,/g, ""));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }

  const asText = (n) => String(Math.round(n * 1000) / 1000);
  const lower = (s) => s.toLocaleLowerCase("tr");

  /** شیء JSON که از index شروع می‌شود (با «{»)، با رعایت رشته‌ها. */
  function sliceObject(src, start) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < src.length; i++) {
      const c = src[i];
      if (inString) {
        if (c === "\\") i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) return src.slice(start, i + 1);
    }
    return undefined;
  }

  function tryParse(text) {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  /** داده‌ی اولیه‌ی صفحه، مثل window.__PRODUCT_DETAIL_APP_INITIAL_STATE__ = {...} */
  function pageStates(html) {
    const states = [];
    const re = /window\.(__[A-Za-z0-9_]*PRODUCT[A-Za-z0-9_]*__)\s*=\s*\{/g;
    let m;
    while ((m = re.exec(html))) {
      const obj = sliceObject(html, m.index + m[0].length - 1);
      const parsed = obj && tryParse(obj);
      if (parsed) states.push(parsed);
    }
    return states;
  }

  function ldJson(html) {
    const out = [];
    const re = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html))) {
      const parsed = tryParse(m[1]);
      if (!parsed) continue;
      const items = Array.isArray(parsed) ? parsed : parsed["@graph"] ?? [parsed];
      out.push(...items);
    }
    return out;
  }

  // کالاهای پیشنهادی و فروشنده‌های دیگر قیمت خودشان را دارند؛ نباید با قیمت این کالا قاطی شوند.
  const SKIP = /recommend|similar|other|cross|combin|variant|merchant|collection|widget/i;

  function walk(node, visit, key = "") {
    if (!node || typeof node !== "object" || SKIP.test(key)) return;
    visit(node, key);
    for (const [k, v] of Object.entries(node)) walk(v, visit, k);
  }

  const priceValue = (v) => toNumber(v && typeof v === "object" ? v.value : v);
  const nameOf = (v) => (typeof v === "string" ? v : v && typeof v.name === "string" ? v.name : undefined);

  // ترتیب مهم است: اولین قاعده‌ای که جور شود، دسته است.
  const CATEGORY_RULES = [
    [/parfüm|parfum|\bedp\b|\bedt\b|kolonya/, (t) => (/erkek/.test(t) ? "cologne" : "perfume")],
    [/\bsaat/, "watch"],
    [/makyaj|\bruj|maskara|fondöten|cilt bakım|kozmetik|\boje/, "cosmetics"],
    [/şişme|puffer|kaban|palto|parka/, "puffer"],
    [/\bmont|ceket|yağmurluk|rüzgarlık|blazer/, "jacket"],
    [/\bbot\b|\bbotu?\b|çizme|bootie/, "boots"],
    [/ayakkabı|sneaker|loafer/, "shoes"],
    [/kazak|hırka|triko|süveter/, "knit"],
    [/\bjean|\bkot\b/, "jeans"],
    [/t-shirt|tişört|tshirt/, "tshirt"],
    [/çanta/, "bag"],
    [/aksesuar|takı|kolye|küpe|kemer|şapka|gözlük/, "accessory"],
  ];

  function guessCategory(path, title) {
    for (const source of [path.join(" / "), title ?? ""]) {
      const t = lower(source);
      if (!t) continue;
      for (const [re, id] of CATEGORY_RULES) {
        if (re.test(t)) return typeof id === "function" ? id(t) : id;
      }
    }
    return undefined;
  }

  /** «850 gr»، «1,2 kg»، «500 g» → کیلو. */
  function weightKg(raw) {
    const m = /(\d+(?:[.,]\d+)?)\s*(kg|kilogram|gr|g|gram)\b/i.exec(raw);
    if (!m) return undefined;
    const n = Number(m[1].replace(",", "."));
    return /^k/i.test(m[2]) ? n : n / 1000;
  }

  function volumeMl(raw) {
    const m = /(\d+(?:[.,]\d+)?)\s*ml\b/i.exec(raw ?? "");
    return m ? Number(m[1].replace(",", ".")) : undefined;
  }

  /** قیمت‌های «Sepette» (سبد) و «Plus» در متن نمایش‌داده‌ی صفحه. */
  function basketPrices(text) {
    const out = [];
    const re = /(sepette|plus)[^\d\n]{0,40}?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*TL/gi;
    let m;
    while ((m = re.exec(text ?? ""))) {
      const n = toNumber(m[2]);
      if (n) out.push(n);
    }
    return out;
  }

  /**
   * @param {string} html  HTML کامل صفحه (document.documentElement.outerHTML)
   * @param {string} text  متن نمایش‌داده‌ی صفحه (document.body.innerText)
   */
  function readTrendyol(html, text) {
    const prices = [];
    const originals = [];
    const attributes = {};
    let title, brand;
    const path = [];

    for (const state of pageStates(html)) {
      const product = state.product ?? state;
      title ??= nameOf(product.name) ?? product.name;
      brand ??= nameOf(product.brand);
      const hierarchy = product.category?.hierarchy;
      if (typeof hierarchy === "string") path.push(...hierarchy.split("/").map((s) => s.trim()));
      walk(product, (node) => {
        for (const k of ["sellingPrice", "discountedPrice", "basketPrice"]) {
          const v = priceValue(node[k]);
          if (v) prices.push(v);
        }
        const original = priceValue(node.originalPrice);
        if (original) originals.push(original);
        const key = nameOf(node.key);
        const value = nameOf(node.value);
        if (key && value) attributes[lower(key)] ??= value;
      });
    }

    for (const item of ldJson(html)) {
      if (item["@type"] === "Product") {
        title ??= item.name;
        brand ??= nameOf(item.brand);
        const offers = Array.isArray(item.offers) ? item.offers[0] : item.offers;
        const v = toNumber(offers?.price);
        if (v) prices.push(v);
      }
      if (item["@type"] === "BreadcrumbList" && path.length === 0) {
        for (const li of item.itemListElement ?? []) {
          const name = nameOf(li.item) ?? li.name;
          if (name && lower(name) !== "trendyol") path.push(name);
        }
      }
    }

    prices.push(...basketPrices(text));
    const price = prices.length ? Math.min(...prices) : undefined;
    const original = originals.length ? Math.max(...originals) : undefined;

    const weightAttr = attributes["ağırlık"];
    const volumeAttr = attributes["hacim"] ?? attributes["hacim (ml)"];
    const kg = weightAttr ? weightKg(weightAttr) : undefined;
    const ml = volumeMl(volumeAttr) ?? volumeMl(title);

    const result = {
      categoryPath: path,
      discounted: price !== undefined && original !== undefined && original > price * 1.03,
    };
    if (price !== undefined) result.sourcePrice = asText(price);
    if (title) result.title = title;
    if (brand) result.brand = brand;
    const categoryId = guessCategory(path, title);
    if (categoryId) result.categoryId = categoryId;
    if (kg) result.weightKg = asText(kg);
    if (ml) result.volumeMl = asText(ml);
    return result;
  }

  globalThis.StudioTrendyol = { readTrendyol };
})();
