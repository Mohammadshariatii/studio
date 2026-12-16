// کلیک روی دکمه‌ی افزونه: صفحه‌ی Trendyol خوانده می‌شود و استودیو با مقدارهای پرشده باز می‌شود.
// فقط با activeTab کار می‌کند؛ یعنی افزونه فقط وقتی تو کلیک کنی، همان یک صفحه را می‌خواند.

// اگر استودیو را با PORT دیگری روشن می‌کنی، این آدرس را هم عوض کن.
const STUDIO = "http://localhost:4173/";
const fa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });
// هم‌اندازه‌ی MAX_SIMILAR در استودیو.
const MAX_CARDS = 150;
const isProductPage = (url) => /-p-\d+/.test(new URL(url).pathname);
const productLink = (url) => url.replace(/(-p-\d+)\/yorumlar(?:[?#].*)?$/, "$1");

chrome.action.onClicked.addListener(async (tab) => {
  // صفحه‌ی نظرها («…-p-123/yorumlar») هم خوانده می‌شود؛ ولی لینکی که ذخیره می‌شود لینک خود کالاست.
  const params = new URLSearchParams({ link: productLink(tab.url ?? "") });
  let note;
  if (!/^https:\/\/(www\.)?trendyol\.com\//.test(tab.url ?? "")) {
    note = "این صفحه Trendyol نیست؛ قیمت را دستی وارد کن.";
  } else if (!isProductPage(tab.url)) {
    // صفحه‌ی جست‌وجو، حراج یا فهرست برند: همه‌ی کارت‌ها خوانده و در استودیو مرتب می‌شوند.
    params.delete("link");
    params.set("source", tab.url);
    await chrome.action.setBadgeText({ tabId: tab.id, text: "…" });
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["trendyol-read.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [MAX_CARDS],
        func: readListing,
      });
      const cards = result ?? [];
      params.set("similar", JSON.stringify(cards.map(shorten)));
      note = cards.length
        ? `از Trendyol: ${fa.format(cards.length)} کالا از این صفحه خوانده و حساب شد. قیمت‌ها قیمت کارت‌اند؛ پیش از سفارش در صفحه‌ی خود کالا چک کن.`
        : "در این صفحه کارت کالایی خوانده نشد. صبر کن صفحه کامل بار شود و دوباره دکمه را بزن؛ اگر تکرار شد، صفحه را با Cmd+S ذخیره کن.";
    } catch (e) {
      console.error(e);
      note = "خواندن این صفحه نشد. صبر کن صفحه کامل بار شود و دوباره دکمه را بزن؛ اگر تکرار شد، صفحه را با Cmd+S ذخیره کن.";
    } finally {
      await chrome.action.setBadgeText({ tabId: tab.id, text: "" });
    }
  } else {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["trendyol-read.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        // صفحه چند قدم پایین می‌رود تا عکس کارت‌های «کالاهای مشابه» بار شوند (حداکثر حدود ۲ ثانیه)، بعد برمی‌گردد.
        func: async () => {
          const startY = window.scrollY;
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          for (let i = 0; i < 10 && window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 10; i++) {
            window.scrollBy(0, window.innerHeight);
            await wait(200);
          }
          const html = document.documentElement.outerHTML;
          window.scrollTo(0, startY);
          const read = globalThis.StudioTrendyol.readTrendyol(html, document.body.innerText);
          if (read) read.similar = globalThis.StudioTrendyol.readProductCards(html, location.href);
          return read;
        },
      });
      if (!result) throw new Error("نتیجه‌ای برنگشت");
      for (const k of ["sourcePrice", "categoryId", "weightKg", "volumeMl", "originalPrice"]) {
        if (result[k]) params.set(k, result[k]);
      }
      if (result.flash) params.set("flash", "1");
      // عکس‌ها را مرورگر خودت (که همین الان نشانشان داده) به استودیو می‌دهد؛ اگر نشد، همان آدرس Trendyol.
      if (result.images?.length) params.set("images", (await handOverImages(result.images)).join(" "));
      if (result.brand) params.set("brand", result.brand);
      // فروشنده، تقاضا، سایزها؛ استودیو از روی این‌ها نظر می‌دهد.
      if (result.facts) params.set("facts", JSON.stringify(result.facts));
      // کالاهای مشابه زیر همین صفحه؛ استودیو آن‌ها را حساب و مرتب می‌کند.
      if (result.similar?.length) params.set("similar", JSON.stringify(result.similar.slice(0, MAX_CARDS).map(shorten)));
      const name = [result.brand, result.title].filter(Boolean).join(" ");
      if (name) params.set("title", name);
      note = describe(result);
    } catch (e) {
      console.error(e);
      note = "خواندن این صفحه نشد. قیمت و دسته را دستی وارد کن، و اگر تکرار شد صفحه را با Cmd+S ذخیره کن.";
    }
  }
  params.set("note", note);
  await chrome.tabs.create({ url: `${STUDIO}?${params}`, index: tab.index + 1 });
});

/**
 * در خود صفحه اجرا می‌شود: صفحه را پایین می‌برد تا Trendyol کالاهای بیشتری بار کند
 * (حداکثر حدود ۱۰ ثانیه، یا وقتی دو بار پشت هم کارت تازه‌ای نیامد)، بعد به بالای صفحه برمی‌گردد.
 * کارت‌ها در هر مرحله جمع می‌شوند، چون ممکن است Trendyol کارت‌های بالا را از صفحه بردارد.
 */
async function readListing(max) {
  const read = () => globalThis.StudioTrendyol.readProductCards(document.documentElement.outerHTML, "");
  const all = new Map();
  const collect = () => {
    for (const c of read()) if (!all.has(c.link)) all.set(c.link, c);
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const startY = window.scrollY;
  const start = Date.now();
  collect();
  let still = 0;
  while (Date.now() - start < 10000 && still < 2 && all.size < max) {
    const before = all.size;
    window.scrollTo(0, document.documentElement.scrollHeight);
    await wait(900);
    collect();
    still = all.size > before ? 0 : still + 1;
  }
  window.scrollTo(0, startY);
  return [...all.values()].slice(0, max);
}

/** کارت کوتاه‌تر برای آدرس: لینک بدون دامنه و عنوان کوتاه. */
function shorten(card) {
  const c = { ...card, link: card.link.replace(/^https:\/\/www\.trendyol\.com/, "") };
  if (c.image) c.image = c.image.replace(/^https:\/\/cdn\.dsmcdn\.com/, "");
  if (c.title && c.title.length > 90) c.title = c.title.slice(0, 90);
  return c;
}

function describe(r) {
  const parts = [];
  const name = [r.brand, r.title].filter(Boolean).join(" · ");
  if (name) parts.push(name);
  parts.push(r.sourcePrice ? `قیمت ${fa.format(Number(r.sourcePrice))} لیر` : "قیمت خوانده نشد؛ دستی وارد کن");
  if (r.originalPrice) {
    parts.push(`قیمت قبل از تخفیف ${fa.format(Number(r.originalPrice))} لیر (اگر واقعاً آف است، تیک «تخفیف خورده» را بزن)`);
  }
  if (r.flash) parts.push("قیمت موقت (Flaş) است؛ پیش از سفارش دوباره چک کن");
  if (r.volumeMl) parts.push(`حجم ${fa.format(Number(r.volumeMl))} میل`);
  if (r.weightKg) parts.push(`وزن ${fa.format(Number(r.weightKg))} کیلو`);
  if (r.categoryPath.length) parts.push(`مسیر دسته: ${r.categoryPath.join(" / ")}`);
  if (!r.categoryId) parts.push("دسته حدس زده نشد؛ خودت انتخاب کن");
  if (r.similar?.length) parts.push(`${fa.format(r.similar.length)} کالای مشابه پایین صفحه هم حساب شد`);
  return `از Trendyol: ${parts.join("، ")}. قیمت را با قیمت سبد صفحه چک کن.`;
}

/**
 * هر عکس کالا (حداکثر ۸ تا) از حافظه‌ی مرورگر خوانده و به استودیو داده می‌شود تا استوری بدون
 * محدودیت سرور عکس ساخته و دانلود شود. هر عکسی که نشد، آدرس اصلی‌اش می‌ماند.
 */
async function handOverImages(urls) {
  const one = async (url) => {
    try {
      const got = await fetch(url, { cache: "force-cache" });
      if (!got.ok) return url;
      const blob = await got.blob();
      const res = await fetch(STUDIO + "images", { method: "POST", body: blob, headers: { "content-type": blob.type || "application/octet-stream" } });
      if (!res.ok) return url;
      const { url: local } = await res.json();
      return typeof local === "string" && local.startsWith("/img/") ? local : url;
    } catch {
      return url;
    }
  };
  return Promise.all(urls.slice(0, 8).map(one));
}
