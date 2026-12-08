import type { Category } from "../core/model.ts";
import type { PriceInput, RoutePricing } from "../core/studio.ts";

const tomanFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** مقدارهای فرم قیمت‌گذاری، همان‌طور که کاربر تایپ کرده. */
export interface FormValues extends Required<PriceInput> {
  link: string;
}

export interface PageState {
  categories: Category[];
  values: FormValues;
  routes?: RoutePricing[];
  error?: string;
}

export function renderPage(state: PageState): string {
  const v = state.values;
  const options = state.categories
    .map((c) => {
      const weight = c.defaultWeightGrams
        ? ` (پیش‌فرض ${tomanFormat.format(c.defaultWeightGrams / 1000)} کیلو)`
        : "";
      const selected = c.id === v.categoryId ? " selected" : "";
      return `<option value="${escapeHtml(c.id)}"${selected}>${escapeHtml(c.name + weight)}</option>`;
    })
    .join("");

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>استودیو</title>
<style>
@font-face { font-family: Vazirmatn; src: url(/fonts/Vazirmatn-Regular.woff2) format("woff2"); font-weight: 400; }
@font-face { font-family: Vazirmatn; src: url(/fonts/Vazirmatn-Bold.woff2) format("woff2"); font-weight: 700; }
:root { --bg: #f7f5f2; --card: #fff; --text: #1d1d1f; --muted: #6b6b70; --line: #e4e1dc; --accent: #0b6e4f; --bad: #b42318; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #161616; --card: #202020; --text: #f2f2f2; --muted: #a0a0a5; --line: #333; --accent: #4cc497; --bad: #f97066; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.7 Vazirmatn, system-ui, sans-serif; }
main { max-width: 560px; margin: 0 auto; padding: 16px; }
h1 { font-size: 1.3rem; margin: 8px 0 16px; }
form, .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin-bottom: 16px; }
label { display: block; font-size: .9rem; color: var(--muted); margin: 12px 0 4px; }
label:first-child { margin-top: 0; }
input, select, button { width: 100%; font: inherit; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--text); }
input[inputmode] { direction: ltr; text-align: right; }
.hint { font-size: .8rem; color: var(--muted); margin-top: 4px; }
button { margin-top: 16px; background: var(--accent); color: #fff; border: 0; font-weight: 700; cursor: pointer; }
.card h2 { font-size: 1rem; margin: 0 0 8px; }
.row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px dashed var(--line); }
.row:last-child { border-bottom: 0; }
.row span:first-child { color: var(--muted); }
.total { font-weight: 700; font-size: 1.15rem; }
.total span:last-child { color: var(--accent); }
.error { color: var(--bad); font-weight: 700; }
.wait { color: var(--bad); }
</style>
</head>
<body>
<main>
<h1>قیمت‌گذاری کالا</h1>
<form method="post" action="/">
  <label for="link">لینک کالا (برای مرجع)</label>
  <input id="link" name="link" type="url" dir="ltr" value="${escapeHtml(v.link)}" placeholder="https://www.trendyol.com/…">

  <label for="sourcePrice">قیمت مبدأ (لیر)</label>
  <input id="sourcePrice" name="sourcePrice" inputmode="decimal" required value="${escapeHtml(v.sourcePrice)}" placeholder="۱٬۹۸۹٫۰۶">
  <div class="hint">پایین‌ترین قیمت سبد خرید را بنویس، با تخفیف سبد و قیمت Trendyol Plus؛ نه قیمت برچسب.</div>

  <label for="categoryId">دسته</label>
  <select id="categoryId" name="categoryId">${options}</select>

  <label for="weightKg">وزن (کیلو، اختیاری)</label>
  <input id="weightKg" name="weightKg" inputmode="decimal" value="${escapeHtml(v.weightKg)}" placeholder="خالی = وزن پیش‌فرض دسته">

  <button type="submit">حساب کن</button>
</form>
${state.error ? `<p class="card error">${escapeHtml(state.error)}</p>` : ""}
${(state.routes ?? []).map(renderRoute).join("")}
</main>
</body>
</html>`;
}

function renderRoute(r: RoutePricing): string {
  const rows: [string, string][] = [
    [
      "نرخ روش",
      `${tomanFormat.format(r.routeRate.toman)} تومان (${persianDate.format(new Date(r.routeRate.date + "T12:00:00Z"))})`,
    ],
    ["مبلغ کالا", `${tomanFormat.format(r.goodsToman)} تومان`],
  ];
  if (r.awaitingShippingQuote) {
    rows.push(["کرایه", `<span class="wait">منتظر استعلام کرایه</span>`]);
  } else {
    rows.push(["کرایه", `${tomanFormat.format(r.shippingFee!)} تومان`]);
  }
  const total = r.routePrice === null ? "—" : `${tomanFormat.format(r.routePrice)} تومان`;
  return `<section class="card">
  <h2>${escapeHtml(r.routeName)}</h2>
  ${rows.map(([k, val]) => `<div class="row"><span>${k}</span><span>${val}</span></div>`).join("")}
  <div class="row total"><span>قیمت روش</span><span>${total}</span></div>
</section>`;
}
