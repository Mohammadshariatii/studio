// خواندن صفحه‌ی کالای Trendyol: قیمت مبدأ، عنوان، برند، مسیر دسته، وزن و حجم.
// تابع خالص است (فقط HTML و متن صفحه را می‌گیرد) تا با HTML نمونه تست شود.
// هم در content script افزونه اجرا می‌شود و هم در تست‌ها؛ برای همین روی globalThis گذاشته می‌شود.

(() => {
  /**
   * عدد قیمت → عدد. نوشتار ترکی: نقطه جداکننده‌ی هزارگان و ویرگول ممیز است
   * («1.989,06»، «7.450»). نوشتار داده‌ی ماشینی: «4100.90».
   */
  function toNumber(raw) {
    if (typeof raw === "number") return raw > 0 ? raw : undefined;
    if (typeof raw !== "string") return undefined;
    const s = raw.trim();
    const turkish = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+,\d{1,2}$/.test(s);
    const n = turkish ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }

  const asText = (n) => String(Math.round(n * 1000) / 1000);
  /** قیمت با دو رقم اعشار (کوروش)؛ استودیو بیشتر از این را نمی‌پذیرد. */
  const priceText = (n) => String(Math.round(n * 100) / 100);
  /** حروف کوچک، با i و ı یکی؛ تا «T-SHIRT» و «AYAKKABI» هم جور شوند. */
  const lower = (s) => s.replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i");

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

  /**
   * داده‌ی اولیه‌ی صفحه. صفحه‌ی فعلی Trendyol: window["__envoy__SHARED_PROPS"]={"product":{...}}
   * شکل قدیمی‌تر: window.__PRODUCT_DETAIL_APP_INITIAL_STATE__ = {...}
   * صفحه‌ی نظرها («…/yorumlar»): window["__review-detail__PROPS"]={"product":{...}}
   */
  function pageStates(html) {
    const states = [];
    const re = /window(?:\.__[A-Za-z0-9_]*PRODUCT[A-Za-z0-9_]*__|\["__(?:envoy__SHARED_|review-detail__)PROPS"\])\s*=\s*\{/g;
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

  /** کوچک و بی‌نشانه: «Çanta» → «canta»، «İŞ» → «is»؛ تا \b و الگوهای ساده درست کار کنند. */
  const fold = (s) =>
    lower(s).replace(/ç/g, "c").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/â/g, "a");

  // ترتیب مهم است: اولین قاعده‌ای که جور شود، دسته است. متن پیش از مقایسه fold می‌شود.
  // کالاهایی که دسته‌ی خودشان را ندارند به دسته‌ای می‌روند که وزن معمولش نزدیک‌تر است
  // (مثلاً پیراهن (Gömlek) و دامن ← بافت ۰٫۵ کیلو؛ بلوز و شلوارک ← تیشرت ۰٫۲ کیلو).
  const PUFFER = /sisme|puffer|\bpufr\b|kaban|palto|parka|trenckot|\bkase\b/;
  const CATEGORY_RULES = [
    [/deodorant|kordon/, (t) => (/deodorant/.test(t) ? "cosmetics" : "accessory")],
    [/parfum|\bedp\b|\bedt\b|kolonya|eau de/, (t, all) => (/erkek/.test(all) ? "cologne" : "perfume")],
    [/\bsaat/, "watch"],
    [/makyaj|\bruj\b|maskara|fondoten|cilt bakim|sac bakim|kozmetik|\boje\b|nemlendirici|serum|sampuan|allik|kapatici|body mist/, "cosmetics"],
    [PUFFER, "puffer"],
    [/\bmont\b|ceket|yagmurluk|ruzgarlik|blazer|yelek/, "jacket"],
    [/\bbot(u|lar)?\b|cizme|postal|bootie|\bboots?\b|rainboot/, "boots"],
    [/ayakkabi|sneaker|loafer|babet|terlik|sandalet|espadril|makosen|stiletto/, "shoes"],
    [/canta|\bbag\b|\btote\b/, "bag"],
    // «Eşofman Altı/Takımı» و جاگر گرمکن‌اند، نه جین. «Eşofman Üstü» (بالاتنه) بافت است.
    [/esofman(?! ?ustu)|jogger|sweatpant|jog pant/, "sweatpants"],
    [/\bjean|\bkot\b|pantolon|\bchino/, "jeans"],
    [/kazak|hirka|triko|suveter|sweat|\bpolar\b|kapusonlu|hoodie|gomlek|elbise|tulum|tunik|esofman|pijama|etek/, "knit"],
    [/t-shirt|tisort|\btshirt|polo yaka|atlet|\bbody\b|bluz|\bcrop\b|bustiyer|bralet|\bsortu?\b|tayt|mayo|bikini|ic camasir|sutyen|boxer|\bkulot|tanga|\bthong|\btrunk|\btee\b|polo shirt|\bt shirt/, "tshirt"],
    [/aksesuar|\btaki|kolye|kupe|bileklik|yuzuk|\bkemer\b|sapka|\bbere\b|atki|\bsal\b|eldiven|gozluk|cuzdan|kartlik|corap|kravat|\btoka\b|wallet|card ?case|cardholder|\bbelt\b|gloves?\b|beanie|scarf/, "accessory"],
  ];

  /**
   * اول دقیق‌ترین نشانه: آخرین بخش مسیر دسته (با ظاهر کالا، مثل «Siluet: Şişme»)، بعد عنوان، بعد کل مسیر.
   * چون مسیر واقعی هر کاپشنی «Kaban & Mont» دارد و «kaban» نباید همه را پفی کند.
   */
  function guessCategory(path, title, silhouette, brand) {
    // اسم برند (مثل «U.S. Polo») نباید دسته را عوض کند.
    const name = brand && title ? title.split(brand).join(" ") : (title ?? "");
    const all = fold([path.join(" / "), name].join(" "));
    // فقط عنوان و ظاهر کالا؛ مسیر هر کاپشنی «Kaban & Mont» دارد و نباید همه را پفی کند.
    const looks = fold(`${name} ${silhouette ?? ""}`);
    const last = path.length ? `${path[path.length - 1]} ${silhouette ?? ""}` : "";
    for (const source of [last, name, path.join(" / ")]) {
      const t = fold(source).trim();
      if (!t) continue;
      for (const [re, id] of CATEGORY_RULES) {
        if (!re.test(t)) continue;
        const found = typeof id === "function" ? id(t, all) : id;
        // مسیر واقعی هر کاپشنی «Mont» است؛ اگر عنوان یا ظاهر کالا «Şişme» دارد، پفی است.
        if (found === "jacket" && PUFFER.test(looks)) return "puffer";
        return found;
      }
    }
    return undefined;
  }

  /** «850 gr»، «1,2 kg»، «500 g» → کیلو. */
  function weightKg(raw) {
    const m = /(\d+(?:[.,]\d+)?)\s*(kg|kilogram|gr|g|gram)\b/i.exec(raw);
    if (!m) return undefined;
    // نوشتار ترکی: «1.200 gr» یعنی هزار و دویست گرم (نقطه جداکننده‌ی هزارگان است)؛ «1,2 kg» یعنی ۱٫۲ کیلو.
    const grams = !/^k/i.test(m[2]);
    const n = grams && /^\d{1,3}\.\d{3}$/.test(m[1]) ? Number(m[1].replace(".", "")) : Number(m[1].replace(",", "."));
    return /^k/i.test(m[2]) ? n : n / 1000;
  }

  function volumeMl(raw) {
    const m = /(\d+(?:[.,]\d+)?)\s*ml\b/i.exec(raw ?? "");
    return m ? Number(m[1].replace(",", ".")) : undefined;
  }

  /**
   * قیمت‌های «Plus'a Özel» و «Sepette» (سبد) در متن نمایش‌داده‌ی صفحه.
   * برچسب و قیمت در صفحه‌ی واقعی در خط‌های جدا هستند. «Plus ile 50 TL kazan» قیمت نیست.
   */
  function textPrices(text) {
    const plus = [];
    const basket = [];
    const re = /(sepette|plus['’]a özel)[^\d]{0,30}?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*TL\b(?!\s*(?:indirim|kazan))/gi;
    let m;
    while ((m = re.exec(text ?? ""))) {
      const n = toNumber(m[2]);
      if (n) (/plus/i.test(m[1]) ? plus : basket).push(n);
    }
    return { plus, basket };
  }

  /**
   * @param {string} html  HTML کامل صفحه (document.documentElement.outerHTML)
   * @param {string} text  متن نمایش‌داده‌ی صفحه (document.body.innerText)
   */
  function readTrendyol(html, text) {
    const prices = [];
    const originals = [];
    // قیمت فروشنده‌ی برنده دقیق‌ترین است؛ وقتی هست، قیمت‌های دیگر داده (قسط، بسته، کوپن…) کنار می‌روند.
    const winnerPrices = [];
    const winnerOriginals = [];
    const attributes = {};
    let title, brand, flash, facts, lowestDays;
    const images = [];
    const path = [];

    for (const state of pageStates(html)) {
      const product = state.product ?? state;
      title ??= nameOf(product.name) ?? product.name;
      if (!images.length && Array.isArray(product.images)) images.push(...product.images.map(imageUrl).filter(Boolean));
      brand ??= nameOf(product.brand);
      const hierarchy = product.category?.hierarchy;
      if (typeof hierarchy === "string" && path.length === 0) {
        path.push(...hierarchy.split("/").map((s) => s.trim()).filter(Boolean));
      }
      // صفحه‌ی فعلی: قیمت فروشنده‌ی برنده. discountedPrice همان «Sepette» است و sellingPrice قیمت خط‌خورده.
      // قیمت مخصوص Plus (tyPlusCouponApplicablePrice) فقط وقتی کالا مشمول Plus است؛ واسطه با همین می‌خرد.
      const winnerVariant = product.merchantListing?.winnerVariant;
      const winner = winnerVariant?.price;
      if (winner) {
        const now = priceValue(winner.discountedPrice);
        if (now) winnerPrices.push(now);
        if (winnerVariant.isTyPlusEligible) {
          const plus = priceValue(winner.tyPlusCouponApplicablePrice);
          if (plus) winnerPrices.push(plus);
        }
        const was = priceValue(winner.sellingPrice);
        if (was && now && was > now) winnerOriginals.push(was);
      }
      if (winnerVariant?.isFlash === true) flash = true;
      // «Son 10 Günün En Düşük Fiyatı»: برچسب خود Trendyol که تخفیف واقعی است.
      for (const t of Array.isArray(winnerVariant?.tagDetails) ? winnerVariant.tagDetails : []) {
        const days = /^lowest_price_duration_(\d{1,3})$/.exec(t?.tag ?? "")?.[1];
        if (days) lowestDays ??= Number(days);
      }
      if (!facts && state.product) facts = productFacts(state.product);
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
      // صفحه‌ی فعلی «ProductGroup» است؛ قیمت رنگ‌های دیگر داخل hasVariant است و خوانده نمی‌شود.
      if (item["@type"] === "Product" || item["@type"] === "ProductGroup") {
        title ??= item.name;
        if (!images.length) {
          const list = Array.isArray(item.image?.contentUrl) ? item.image.contentUrl : [item.image];
          images.push(...list.map(imageUrl).filter(Boolean));
        }
        brand ??= nameOf(item.brand);
        const offers = Array.isArray(item.offers) ? item.offers[0] : item.offers;
        const v = toNumber(offers?.price);
        if (v) prices.push(v);
        for (const prop of item.additionalProperty ?? []) {
          const value = prop?.unitText ?? prop?.value;
          if (typeof prop?.name === "string" && typeof value === "string") attributes[lower(prop.name)] ??= value;
        }
      }
      const crumbs = item["@type"] === "BreadcrumbList" ? item : item.breadcrumb;
      if (crumbs?.["@type"] === "BreadcrumbList" && path.length === 0) {
        for (const li of crumbs.itemListElement ?? []) {
          const name = nameOf(li.item) ?? li.name;
          if (name && lower(name) !== "trendyol") path.push(name);
        }
      }
    }

    // قیمت سبد و Plus خود کالا در داده‌ی صفحه هست. قیمت‌های متن صفحه بیشتر مال کالاهای پیشنهادی‌اند
    // (صفحه‌ی واقعی ده‌ها «Plus'a Özel Sepette» دارد)، پس فقط وقتی داده‌ی صفحه قیمت ندارد به کار می‌آیند.
    const fromText = textPrices(text);
    const structured = winnerPrices.length ? winnerPrices : prices;
    const all = structured.length ? structured : [...fromText.plus, ...fromText.basket];
    const price = all.length ? Math.min(...all) : undefined;
    const wasPrices = winnerPrices.length ? winnerOriginals : originals;
    const original = wasPrices.length ? Math.max(...wasPrices) : undefined;

    const weightAttr = attributes[lower("Ağırlık")];
    const volumeAttr = attributes[lower("Hacim")] ?? attributes[lower("Hacim (ml)")];
    const kg = weightAttr ? weightKg(weightAttr) : undefined;
    const ml = volumeMl(volumeAttr) ?? volumeMl(title);

    const result = { categoryPath: path };
    if (price !== undefined) result.sourcePrice = priceText(price);
    if (title) result.title = title;
    if (brand) result.brand = brand;
    const categoryId = guessCategory(path, title, attributes[lower("Siluet")], brand);
    if (categoryId) result.categoryId = categoryId;
    if (kg) result.weightKg = asText(kg);
    // حجم فقط برای عطر و ادکلن به کار می‌آید (وزن از روی حجم).
    if (ml && (categoryId === "perfume" || categoryId === "cologne")) result.volumeMl = asText(ml);
    // تیک «تخفیف خورده» را کاربر می‌زند؛ خط‌خوردگی Trendyol اغلب همیشگی است. فقط برای نمایش.
    if (price !== undefined && original !== undefined && original > price) {
      result.originalPrice = priceText(original);
    }
    // قیمت موقت (Flaş) ممکن است تا موقع سفارش عوض شود.
    if (flash) result.flash = true;
    // عکس‌های کالا (برای استوری؛ عکس توی پا معمولاً یکی از بعدی‌هاست).
    if (images.length) result.images = [...new Set(images)].slice(0, 8);
    const f = { ...(facts ?? {}), ...textFacts(text) };
    const bought = reviewSizes(html);
    if (bought) f.reviewSizes = bought;
    if (lowestDays) f.lowestPriceDays = lowestDays;
    const colors = colorOptions(html);
    if (colors) f.colors = colors;
    const cut = attributes[lower("Kalıp")];
    if (cut && !/belirtilmemi/i.test(cut)) f.cut = cut.trim().slice(0, 30);
    if (Object.keys(f).length) result.facts = f;
    return result;
  }

  /** «250+»، «3,2B» (هزار)، «1,1M» (میلیون) → عدد. */
  function socialCount(raw) {
    const m = /^(\d+(?:,\d+)?)\s*(B|M|K)?\+?$/i.exec(String(raw ?? "").trim());
    if (!m) return undefined;
    const n = Number(m[1].replace(",", "."));
    const unit = { b: 1000, k: 1000, m: 1000000 }[(m[2] ?? "").toLowerCase()] ?? 1;
    return Math.round(n * unit);
  }

  /** فروشنده، امتیاز، فروش و موجودی سایزها از داده‌ی صفحه‌ی کالا. */
  function productFacts(product) {
    const f = {};
    const rating = Number(product.ratingScore?.averageRating);
    if (rating > 0) f.rating = Math.round(rating * 10) / 10;
    const reviews = product.ratingScore?.commentCount;
    if (Number.isInteger(reviews)) f.reviews = reviews;
    if (Number.isInteger(product.favoriteCount)) f.favorites = product.favoriteCount;
    const merchant = product.merchantListing?.merchant;
    if (merchant?.name) {
      const seller = { name: String(merchant.name).slice(0, 60), badges: [] };
      const score = Number(merchant.sellerScore?.value);
      if (score > 0) seller.score = score;
      for (const b of merchant.merchantBadges ?? []) {
        const img = String(b?.webImageUrl ?? "");
        if (/hizli-satici/.test(img)) seller.badges.push("fast");
        if (/yetkili/.test(img)) seller.badges.push("authorized");
      }
      f.seller = seller;
    }
    for (const list of Object.values(product.socialProofV2?.data?.socialProofs ?? {})) {
      for (const { key, value } of Array.isArray(list) ? list : []) {
        const n = socialCount(value);
        if (n === undefined) continue;
        if (key === "orderCountL3D") f.sold3d = n;
        if (key === "basketCount") f.inBasket = n;
      }
    }
    for (const byListing of Object.values(product.socialProofV2?.data?.listings ?? {})) {
      for (const l of Object.values(byListing ?? {})) {
        if (l?.sellingOut && Number.isInteger(l.availableQuantity)) f.lastFew = l.availableQuantity;
      }
    }
    const rank = (product.categoryTopRankings ?? []).find((r) => r?.name === "bestSeller")?.order;
    if (Number.isInteger(rank)) f.bestSellerRank = rank;
    const sizes = (product.variants ?? [])
      .filter((v) => typeof v?.value === "string" && v.value.trim())
      .map((v) => ({ size: v.value.trim().slice(0, 12), inStock: v.inStock === true }));
    if (sizes.length > 1) f.sizes = sizes.slice(0, 30);
    return f;
  }

  /** سایز محبوب، راهنمای سایز و ایرادهای پرتکرار، از متن نمایش‌داده‌ی صفحه. */
  function textFacts(text) {
    const t = text ?? "";
    const f = {};
    const popular = /Popüler Beden:\s*([^\s]{1,12})/.exec(t)?.[1];
    if (popular) f.popularSize = popular;
    // راهنمای خود Trendyol («Kullanıcıların çoğu …») مقدم است؛ وگرنه حرف خریدارها در نظرها.
    const advice = /Kullanıcıların çoğu\s+(?:(?:1|bir)\s+beden\s+(büyük|küçük)|(kendi bedeninizi))/i.exec(t);
    const fitText = advice ? advice[0] : t;
    if (/(?:1|bir) beden büyük/i.test(fitText)) f.fit = "large";
    else if (/(?:1|bir) beden küçük/i.test(fitText)) f.fit = "small";
    else if (/kendi bedeninizi/i.test(fitText)) f.fit = "true";
    const complaints = summaryComplaints(t);
    if (complaints.length) f.complaints = complaints;
    return f;
  }

  // ایرادهای پرتکرار؛ ترتیب همین فهرست است.
  const COMPLAINTS = [
    ["thin", /\bince\b|incecik/],
    ["shrinks", /çekme|çekti|küçüldü/],
    ["fades", /solma|soldu|renk at|boya ver/],
    ["pills", /tüylen|top yap|boncuklan/],
    ["seams", /dikiş/],
  ];

  /**
   * فقط از «Değerlendirme Özeti» (خلاصه‌ی نظرها که خود Trendyol می‌سازد)؛
   * یک نظر تنها ممکن است استثنا باشد.
   */
  function summaryComplaints(text) {
    const start = text.indexOf("Değerlendirme Özeti");
    if (start < 0) return [];
    const end = text.indexOf("Bu özeti faydalı", start);
    const summary = lower(text.slice(start, end > 0 ? end : start + 1500));
    return COMPLAINTS.filter(([, re]) => re.test(summary)).map(([k]) => k);
  }

  /** سایزی که هر خریدار در نظرش گفته («Beden L»)، شمرده و از پرتعداد به کم‌تعداد. */
  function reviewSizes(html) {
    const counts = new Map();
    const re = /product-attribute-label">Beden<\/span><span class="product-attribute-value">([^<]{1,12})</g;
    for (const m of html.matchAll(re)) {
      const size = m[1].trim();
      if (size) counts.set(size, (counts.get(size) ?? 0) + 1);
    }
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    // با چند نظر محدود، شمارش معنی ندارد.
    if (total < 5) return undefined;
    return [...counts].map(([size, count]) => ({ size, count })).sort((a, b) => b.count - a.count).slice(0, 15);
  }

  /** عکس کالا روی CDN خود Trendyol؛ آدرس نسبی («/ty1/…») کامل می‌شود. */
  function imageUrl(raw) {
    if (typeof raw !== "string") return undefined;
    const url = raw.startsWith("/") ? `https://cdn.dsmcdn.com${raw}` : raw;
    return /^https:\/\/cdn\.dsmcdn\.com\/[^\s"'<>]+$/.test(url) ? url : undefined;
  }

  /** «Koyu Yeşil» و «koyu-yesil» هر دو → «koyuyesil». */
  const colorKey = (s) =>
    lower(s).replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]/g, "");
  const titleCase = (slug) => slug.split(/[-\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

  /**
   * رنگ‌های کالا: قیمت و لینک هر رنگ از ProductGroup (hasVariant)،
   * اسم درست و برچسب «Popüler» از دکمه‌های انتخاب رنگ صفحه.
   */
  function colorOptions(html) {
    const group = ldJson(html).find((x) => x?.["@type"] === "ProductGroup" && Array.isArray(x.hasVariant));
    if (!group) return undefined;
    const offerOf = (item) => (Array.isArray(item.offers) ? item.offers[0] : item.offers);
    const fromLd = [group, ...group.hasVariant]
      .filter((v) => typeof v?.color === "string" && v.color.trim())
      .map((v, i) => {
        const offer = offerOf(v);
        const c = { key: colorKey(v.color), name: titleCase(v.color.trim()), price: toNumber(offer?.price) };
        const link = typeof offer?.url === "string" && /^https:\/\/www\.trendyol\.com\//.test(offer.url) ? offer.url : undefined;
        if (link) c.link = link;
        if (i === 0) c.current = true;
        return c;
      })
      .filter((c) => c.price);
    const buttons = [];
    for (const m of html.matchAll(/<button\b[^>]*class="image-box-image-box[^"]*"[^>]*>/g)) {
      const title = decode(/\btitle="([^"]+)"/.exec(m[0])?.[1] ?? "").trim();
      const after = html.slice(m.index + m[0].length, m.index + m[0].length + 80);
      if (title) buttons.push({ key: colorKey(title), name: title, popular: /^<div class="trend-badge/.test(after) });
    }
    const out = [];
    const used = new Set();
    for (const b of buttons) {
      const c = fromLd.find((x) => x.key === b.key && !used.has(x));
      if (!c) continue;
      used.add(c);
      out.push({ ...c, name: b.name, ...(b.popular ? { popular: true } : {}) });
    }
    for (const c of fromLd) if (!used.has(c)) out.push(c);
    if (out.length < 2) return undefined;
    return out.slice(0, 20).map(({ key, ...c }) => c);
  }

  const decode = (t) =>
    t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  /** شناسه‌ی کالا در لینک Trendyol: «…-p-1052930950». */
  const productId = (link) => /-p-(\d+)/.exec(link ?? "")?.[1];

  /**
   * کارت‌های کالا در یک صفحه (کالاهای مشابه زیر صفحه‌ی کالا، یا فهرست کالاها).
   * هر کارت یک لینک کالا (برند/اسم-p-شناسه) است و بعدش قیمت‌ها به لیر («3.361,48 TL»).
   * کمترین قیمت کارت قیمت سبد است و بیشترین، قیمت خط‌خورده.
   */
  function readProductCards(html, currentLink) {
    // صفحه‌ی کالا لینک کامل دارد، صفحه‌ی جست‌وجو لینک نسبی («/marka/urun-p-123»).
    const anchor = /<a\b[^>]*href="(?:https:\/\/www\.trendyol\.com)?(\/[a-z0-9-]+\/[^"/?#]+-p-\d+)(?:[?#][^"]*)?"[^>]*>/g;
    const starts = [];
    for (const m of html.matchAll(anchor)) starts.push({ index: m.index, tag: m[0], link: `https://www.trendyol.com${m[1]}` });
    const skip = productId(currentLink);
    const seen = new Set();
    const cards = [];
    starts.forEach((a, i) => {
      const id = productId(a.link);
      if (!id || id === skip || seen.has(id)) return;
      const end = Math.min(starts[i + 1]?.index ?? html.length, a.index + 20000);
      const chunk = html.slice(a.index, end);
      const text = decode(chunk.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
      // کوپن‌ها («1500 TL'ye 300 TL İndirim») قیمت کالا نیستند.
      const withoutCoupons = text
        .replace(/Kod:[^|]*?[İi]ndirim/g, " ")
        .replace(/\d[\d.,]*\s*TL\s*Kupon/gi, " ")
        // پول برگشتی Plus («70,89 TL Kazanç») و «Plus ile 50 TL kazan» قیمت کالا نیستند.
        .replace(/\d[\d.,]*\s*TL\s*Kazan/gi, " ")
        // قیمت هر دانه‌ی بسته‌ی چندتایی («460,32 TL /adet») قیمت خط‌خورده نیست.
        .replace(/\d[\d.,]*\s*TL\s*\/\s*adet/gi, " ").replace(/\d[\d.,]*\s*TL\s*['’]\S*/g, " ");
      const prices = [...withoutCoupons.matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?)\s*TL\b(?!\s*[İi]ndirim)/g)]
        .map((m) => toNumber(m[1]))
        .filter((n) => n !== undefined);
      if (!prices.length) return;
      seen.add(id);
      const price = Math.min(...prices);
      const was = Math.max(...prices);
      const title = decode(/\btitle="([^"]+)"/.exec(a.tag)?.[1] ?? /\balt="([^"]+)"/.exec(chunk)?.[1] ?? "").trim();
      const brandMatch = /class="[^"]*product-brand[^"]*"[^>]*>([^<]+)</.exec(chunk);
      const brand = brandMatch ? decode(brandMatch[1]).trim() : undefined;
      const card = { title, link: a.link, sourcePrice: priceText(price) };
      if (brand) card.brand = brand;
      if (was > price) card.originalPrice = priceText(was);
      const categoryId = guessCategory([], title, undefined, brand);
      if (categoryId) card.categoryId = categoryId;
      const rating = /(?:card-rating-text|average-rating)"[^>]*>([\d.]+)</.exec(chunk)?.[1];
      if (rating) card.rating = rating;
      const reviews = /\((\d+)\)/.exec(text)?.[1];
      if (reviews) card.reviews = Number(reviews);
      const low = /Son \d+ Ürün/.exec(text)?.[0];
      if (low) card.lowStock = low;
      const image = cardImage(chunk);
      if (image) card.image = image;
      cards.push(card);
    });
    return cards;
  }

  /**
   * عکس اول کارت کالا روی CDN خود Trendyol. عکسی که هنوز بار نشده (src خالی) data-src دارد؛
   * برچسب‌ها (stamp)، نشانه‌ها و عکس جای‌خالی کنار می‌روند.
   */
  function cardImage(chunk) {
    for (const m of chunk.matchAll(/<img\b[^>]*>/g)) {
      const tag = m[0];
      if (/stamp|badge|icon|logo|Damga/i.test(tag)) continue;
      for (const attr of ["src", "data-src"]) {
        const raw = decode(new RegExp(`\\s${attr}="([^"]+)"`).exec(tag)?.[1] ?? "");
        const url = imageUrl(raw);
        if (url && !/placeholder/i.test(url)) return url;
      }
    }
    return undefined;
  }

  globalThis.StudioTrendyol = { readTrendyol, readProductCards };
})();
