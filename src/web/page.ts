import type { Category, PricingSettings, RouteRate } from "../core/model.ts";
import type { PriceInput, RoutePricing, RouteRateStatus } from "../core/studio.ts";

const tomanFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const percentFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
const bpToPercent = (bp: number) => percentFormat.format(bp / 100);
/** مقدار خام فیلد فرم (ارقام انگلیسی)، تا دوباره خوانده شود. */
const bpToInput = (bp: number) => String(bp / 100);
const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** تاریخ YYYY-MM-DD را شمسی نمایش می‌دهد، مثل «۱۴ آذر ۱۴۰۵». */
function formatDate(isoDate: string): string {
  return persianDate.format(new Date(isoDate + "T12:00:00Z"));
}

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

/** وضعیت نرخ یک روش برای بخش «نرخ امروز». */
export interface RateStatusView extends RouteRateStatus {
  history: RouteRate[];
}

export interface PageState {
  categories: Category[];
  settings: PricingSettings;
  settingsMessage?: { ok: boolean; text: string };
  rates: RateStatusView[];
  rateError?: string;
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
<script>document.documentElement.classList.add("js")</script>
<style>
@font-face { font-family: Vazirmatn; src: url(/fonts/Vazirmatn-Regular.woff2) format("woff2"); font-weight: 400; }
@font-face { font-family: Vazirmatn; src: url(/fonts/Vazirmatn-Bold.woff2) format("woff2"); font-weight: 700; }
:root { --bg: #f7f5f2; --card: #fff; --text: #1d1d1f; --muted: #6b6b70; --line: #e4e1dc; --accent: #0b6e4f; --bad: #b42318; --caution: #b54708; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #161616; --card: #202020; --text: #f2f2f2; --muted: #a0a0a5; --line: #333; --accent: #4cc497; --bad: #f97066; --caution: #fdb022; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.7 Vazirmatn, system-ui, sans-serif; }
main { max-width: 560px; margin: 0 auto; padding: 16px; }
@media (min-width: 900px) {
  main { max-width: 1040px; }
  .workspace { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .workspace #results { position: sticky; top: 16px; }
}
.warn a { color: inherit; }
.js #price-submit { display: none; }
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
.hero { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin: 4px 0 2px; }
.hero strong { font-size: 1.6rem; color: var(--accent); }
.sub { color: var(--muted); font-size: .9rem; margin: 0 0 8px; }
.sub b { color: var(--text); }
.inline-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; align-items: end; padding: 0; border: 0; background: none; margin: 8px 0 0; }
.inline-form label { margin: 0 0 4px; }
.inline-form button { margin: 0; width: auto; padding: 10px 18px; }
.radio { display: flex; gap: 16px; margin: 4px 0; color: var(--text); }
.radio label { display: flex; gap: 6px; align-items: center; margin: 0; color: var(--text); font-size: 1rem; }
.radio input { width: auto; }
.ok { color: var(--accent); font-weight: 700; }
.total { font-weight: 700; font-size: 1.15rem; }
.total span:last-child { color: var(--accent); }
.error { color: var(--bad); font-weight: 700; }
.wait { color: var(--bad); }
.warn { color: var(--bad); font-weight: 700; margin: 0 0 8px; }
.warn.orange { color: var(--caution); }
.rate-form { display: flex; gap: 8px; padding: 0; border: 0; margin: 8px 0 0; background: none; }
.rate-form input { flex: 1; }
.rate-form button { width: auto; margin: 0; padding: 10px 18px; }
details { margin-top: 8px; font-size: .9rem; color: var(--muted); }
summary { cursor: pointer; }
</style>
</head>
<body>
<main>
<h1>قیمت‌گذاری کالا</h1>
${renderRateBanner(state)}
<div class="workspace">
<form id="price-form" method="post" action="/">
  <label for="sourcePrice">قیمت مبدأ (لیر)</label>
  <input id="sourcePrice" name="sourcePrice" inputmode="decimal" required autofocus autocomplete="off" value="${escapeHtml(v.sourcePrice)}" placeholder="۱٬۹۸۹٫۰۶">
  <div class="hint">پایین‌ترین قیمت سبد خرید را بنویس، با تخفیف سبد و قیمت Trendyol Plus؛ نه قیمت برچسب.</div>

  <label for="categoryId">دسته</label>
  <select id="categoryId" name="categoryId">${options}</select>

  <label for="weightKg">وزن (کیلو، اختیاری)</label>
  <input id="weightKg" name="weightKg" inputmode="decimal" value="${escapeHtml(v.weightKg)}" placeholder="خالی = وزن پیش‌فرض دسته">

  <details${v.marginPercent || v.marginFixedToman ? " open" : ""}>
    <summary>سود همین کالا (خالی = پیش‌فرض دسته)</summary>
    <label for="marginPercent">درصد سود روی قیمت تمام‌شده</label>
    <input id="marginPercent" name="marginPercent" inputmode="decimal" value="${escapeHtml(v.marginPercent)}" placeholder="مثلاً ۲۵">
    <label for="marginFixedToman">سود ثابت (تومان)</label>
    <input id="marginFixedToman" name="marginFixedToman" inputmode="numeric" value="${escapeHtml(v.marginFixedToman)}" placeholder="مثلاً ۲۰۰٬۰۰۰">
  </details>

  <label for="link">لینک کالا (برای مرجع)</label>
  <input id="link" name="link" type="url" dir="ltr" value="${escapeHtml(v.link)}" placeholder="https://www.trendyol.com/…">

  <button id="price-submit" type="submit">حساب کن</button>
</form>
<div id="results" aria-live="polite">${renderResults(state)}</div>
</div>
<div id="rates">${state.rates.map(renderRateStatus).join("")}</div>
${renderSettings(state)}
</main>
<script>${quickModeScript}</script>
</body>
</html>`;
}

/** نتیجه‌ی قیمت‌گذاری (یا خطا)؛ در حالت سریع جداگانه هم فرستاده می‌شود. */
export function renderResults(state: Pick<PageState, "routes" | "error">): string {
  if (state.error) return `<p class="card error">${escapeHtml(state.error)}</p>`;
  return (state.routes ?? []).map(renderRoute).join("");
}

// حالت سریع: جواب هم‌زمان با تایپ، و یادآوری آخرین دسته روی همین دستگاه.
// بدون JavaScript، فرم با دکمه‌ی «حساب کن» کار می‌کند.
const quickModeScript = `
(() => {
  const form = document.getElementById("price-form");
  const results = document.getElementById("results");
  const price = document.getElementById("sourcePrice");
  const category = document.getElementById("categoryId");
  const KEY = "studio:lastCategory";
  try {
    const saved = localStorage.getItem(KEY);
    if (!price.value && saved && [...category.options].some((o) => o.value === saved)) {
      category.value = saved;
    }
  } catch {}
  let timer, seq = 0;
  async function update() {
    const mine = ++seq;
    if (!price.value.trim()) { results.innerHTML = ""; return; }
    let html;
    try {
      const res = await fetch("/results", { method: "POST", body: new URLSearchParams(new FormData(form)) });
      html = res.ok ? await res.text() : null;
    } catch {
      html = null;
    }
    if (mine !== seq) return; // جواب تازه‌تری در راه است
    results.innerHTML = html ?? '<p class="card error">حساب نشد؛ دوباره امتحان کن. قیمت قبلی معتبر نیست.</p>';
  }
  form.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(update, 150); });
  // تغییر دسته رویداد input فرم را هم می‌فرستد؛ اینجا فقط به خاطر سپرده می‌شود.
  category.addEventListener("change", () => {
    try { localStorage.setItem(KEY, category.value); } catch {}
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); update(); });
})();
`;

/** یادآوری بالای صفحه: خطای ثبت نرخ، یا هشدار نرخ قدیمی با سنش، با پیوند به بخش نرخ‌ها. */
function renderRateBanner(state: PageState): string {
  if (state.rateError) return `<p class="card error"><a href="#rates">${escapeHtml(state.rateError)} ↓</a></p>`;
  const stale = state.rates.filter((r) => r.warning);
  if (!stale.length) return "";
  const lines = stale.map((r) => `${escapeHtml(r.routeName)}: ${escapeHtml(r.warning!.message)}`).join("<br>");
  return `<p class="card warn"><a href="#rates">${lines} ↓</a></p>`;
}

function renderRateStatus(s: RateStatusView): string {
  const current = s.latest
    ? `${tomanFormat.format(s.latest.toman)} تومان، ${formatDate(s.latest.date)}`
    : "هنوز نرخی ثبت نشده";
  const warn = s.warning ? `<p class="warn">${escapeHtml(s.warning.message)}</p>` : "";
  const history = s.history
    .map((r) => `<div class="row"><span>${formatDate(r.date)}</span><span>${tomanFormat.format(r.toman)}</span></div>`)
    .join("");
  return `<section class="card">
  <h2>نرخ امروز: ${escapeHtml(s.routeName)}</h2>
  ${warn}
  <div class="row"><span>آخرین نرخ</span><span>${current}</span></div>
  <form class="rate-form" method="post" action="/rate">
    <input type="hidden" name="routeId" value="${escapeHtml(s.routeId)}">
    <input name="toman" inputmode="numeric" required placeholder="نرخ امروز (تومان برای هر لیر)" aria-label="نرخ امروز">
    <button type="submit">ثبت</button>
  </form>
  ${history ? `<details><summary>تاریخچه‌ی نرخ‌ها</summary>${history}</details>` : ""}
</section>`;
}

function renderSettings(state: PageState): string {
  const s = state.settings;
  const checked = (v: string) => (s.saleRounding === v ? " checked" : "");
  const categoryRows = state.categories
    .map(
      (c) => `<form class="inline-form" method="post" action="/category-margin">
      <input type="hidden" name="categoryId" value="${escapeHtml(c.id)}">
      <div><label>${escapeHtml(c.name)}: درصد</label><input name="percent" inputmode="decimal" value="${bpToInput(c.margin.percentBp)}"></div>
      <div><label>سود ثابت (تومان)</label><input name="fixedToman" inputmode="numeric" value="${c.margin.fixedToman}"></div>
      <button type="submit">ثبت</button>
    </form>`,
    )
    .join("");
  return `<section class="card" id="settings">
  <h2>تنظیمات قیمت‌گذاری</h2>
  ${state.settingsMessage ? `<p class="${state.settingsMessage.ok ? "ok" : "error"}">${escapeHtml(state.settingsMessage.text)}</p>` : ""}
  <form method="post" action="/settings" style="padding:0;border:0;background:none;margin:0">
    <label for="fixedSideCostToman">هزینه‌ی ثابت جانبی هر کالا (تومان)</label>
    <input id="fixedSideCostToman" name="fixedSideCostToman" inputmode="numeric" value="${s.fixedSideCostToman}">
    <div class="hint">مثل بسته‌بندی. به قیمت تمام‌شده اضافه می‌شود.</div>
    <label for="riskReservePercent">ذخیره‌ی ریسک (درصد از قیمت روش)</label>
    <input id="riskReservePercent" name="riskReservePercent" inputmode="decimal" value="${bpToInput(s.riskReserveBp)}">
    <div class="hint">برای خرابی، مرجوعی‌نشدنی و اشتباه سایز.</div>
    <label>رُند کردن قیمت فروش (رو به بالا)</label>
    <div class="radio">
      <label><input type="radio" name="saleRounding" value="490-990"${checked("490-990")}> x,490,000 یا x,990,000</label>
      <label><input type="radio" name="saleRounding" value="990"${checked("990")}> فقط x,990,000</label>
    </div>
    <button type="submit">ثبت تنظیمات</button>
  </form>
  <details>
    <summary>سود پیش‌فرض هر دسته (درصد روی قیمت تمام‌شده + مبلغ ثابت)</summary>
    ${categoryRows}
  </details>
</section>`;
}

function renderMargin(r: RoutePricing): string {
  const parts = [`${bpToPercent(r.margin.percentBp)}٪`];
  if (r.margin.fixedToman) parts.push(`${tomanFormat.format(r.margin.fixedToman)} تومان`);
  return `${parts.join(" + ")} ${r.margin.isCategoryDefault ? "(پیش‌فرض دسته)" : "(مخصوص همین کالا)"}`;
}

function renderRoute(r: RoutePricing): string {
  const rows: [string, string][] = [
    [
      "نرخ روش",
      `${tomanFormat.format(r.routeRate.toman)} تومان (${formatDate(r.routeRate.date)})`,
    ],
    ["مبلغ کالا", `${tomanFormat.format(r.goodsToman)} تومان`],
  ];
  if (r.awaitingShippingQuote) {
    rows.push(["کرایه", `<span class="wait">منتظر استعلام کرایه</span>`]);
  } else {
    rows.push(["کرایه", `${tomanFormat.format(r.shippingFee!)} تومان`]);
  }
  const money = (n: number) => `${tomanFormat.format(n)} تومان`;
  if (r.routePrice !== null) rows.push(["قیمت روش", money(r.routePrice)]);
  const sale = r.sale;
  if (sale) {
    rows.push(["هزینه‌ی ثابت جانبی", money(sale.sideCosts.fixed)]);
    rows.push(["ذخیره‌ی ریسک", money(sale.sideCosts.riskReserve)]);
    rows.push(["قیمت تمام‌شده", money(sale.landedCost)]);
  }
  rows.push(["سود", renderMargin(r)]);
  if (sale?.roundingGain) rows.push(["رُند کردن", `+${money(sale.roundingGain)}`]);

  const hero = !sale
    ? `<div class="hero"><span>قیمت فروش</span><span class="wait">منتظر استعلام کرایه</span></div>`
    : `<div class="hero"><span>قیمت فروش</span><strong>${money(sale.salePrice)}</strong></div>
  <p class="sub">قیمت تمام‌شده <b>${money(sale.landedCost)}</b> · سود <b>${money(sale.profit)}</b> · حاشیه‌ی سود واقعی <b>${percentFormat.format(Math.round(sale.realMarginPercent * 10) / 10)}٪</b></p>`;
  return `<section class="card">
  <h2>${escapeHtml(r.routeName)}</h2>
  ${r.warnings.map((w) => `<p class="warn ${w.severity}">${escapeHtml(w.message)}</p>`).join("")}
  ${hero}
  <details><summary>ریز قیمت</summary>
  ${rows.map(([k, val]) => `<div class="row"><span>${k}</span><span>${val}</span></div>`).join("")}
  </details>
</section>`;
}
