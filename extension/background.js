// کلیک روی دکمه‌ی افزونه: صفحه‌ی Trendyol خوانده می‌شود و استودیو با مقدارهای پرشده باز می‌شود.
// فقط با activeTab کار می‌کند؛ یعنی افزونه فقط وقتی تو کلیک کنی، همان یک صفحه را می‌خواند.

// اگر استودیو را با PORT دیگری روشن می‌کنی، این آدرس را هم عوض کن.
const STUDIO = "http://localhost:4173/";
const fa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });

chrome.action.onClicked.addListener(async (tab) => {
  const params = new URLSearchParams({ link: tab.url ?? "" });
  let note;
  if (!/^https:\/\/(www\.)?trendyol\.com\//.test(tab.url ?? "")) {
    note = "این صفحه Trendyol نیست؛ قیمت را دستی وارد کن.";
  } else {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["trendyol-read.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const html = document.documentElement.outerHTML;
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
      // کالاهای مشابه زیر همین صفحه؛ استودیو آن‌ها را حساب و مرتب می‌کند.
      if (result.similar?.length) params.set("similar", JSON.stringify(result.similar.slice(0, 30)));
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
