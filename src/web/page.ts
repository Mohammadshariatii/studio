import type { Category, PricingSettings, RouteRate } from "../core/model.ts";
import type { AppliedMargin, PriceInput, ProductView, RoutePricing, RouteRateStatus } from "../core/studio.ts";
import type { SavedRoutePrice } from "../core/model.ts";

const tomanFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });
const bpToPercent = (bp: number) => decimalFormat.format(bp / 100);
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
  /** اسم کالا برای ذخیره (افزونه از برند و عنوان Trendyol پر می‌کند). */
  title: string;
  /** یادداشت آزاد کالا، مثل رنگ و سایز. */
  note: string;
  /** وقتی یک کالای ذخیره‌شده ویرایش می‌شود. */
  productId: string;
}

/** وضعیت نرخ یک روش برای بخش «نرخ امروز». */
export interface RateStatusView extends RouteRateStatus {
  history: RouteRate[];
}

export interface PageState {
  /** صفحه‌ی اصلی فقط قیمت‌گذاری است؛ تنظیمات صفحه‌ی جداست. */
  page?: "main" | "settings" | "login" | "products";
  /** صفحه‌ی «کالاها». */
  products?: { list: ProductView[]; query: string; categoryId: string; message?: string };
  /** بخش «دسترسی از گوشی» در تنظیمات (فقط روی خود مک). */
  phone?: PhoneAccessView;
  /** صفحه‌ی ورود گوشی. */
  login?: { noPassword: boolean; message?: string };
  categories: Category[];
  settings: PricingSettings;
  settingsMessage?: { ok: boolean; text: string };
  rates: RateStatusView[];
  rateError?: string;
  values: FormValues;
  /** پیام افزونه، مثلاً اینکه از صفحه چه خوانده شد یا چه خوانده نشد. */
  note?: string;
  routes?: RoutePricing[];
  error?: string;
}

export interface PhoneAccessView {
  passwordSet: boolean;
  /** آدرس استودیو روی وای‌فای خانه؛ اگر مک به شبکه‌ای وصل نیست، نیست. */
  url?: string;
  /** QR کد همان آدرس، SVG ساخته‌شده در سرور. */
  qrSvg?: string;
  message?: { ok: boolean; text: string };
}

export function renderPage(state: PageState): string {
  const v = state.values;
  const options = state.categories
    .map((c) => {
      const weight = c.defaultWeightGrams
        ? ` (پیش‌فرض ${decimalFormat.format(c.defaultWeightGrams / 1000)} کیلو)`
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
h1 { font-size: 1.3rem; margin: 0; }
.top { display: flex; justify-content: space-between; align-items: center; margin: 8px 0 16px; }
.top a { color: var(--accent); text-decoration: none; font-weight: 700; }
.top nav { display: flex; gap: 16px; }
.save-box { margin-top: 16px; padding-top: 12px; border-top: 1px dashed var(--line); }
#save-product { margin-top: 12px; background: var(--card); color: var(--accent); border: 1px solid var(--accent); }
.product h2 a { color: inherit; }
.meta { color: var(--muted); font-size: .85rem; margin: 0 0 6px; }
.up { color: var(--bad); }
.down { color: var(--accent); }
.actions { display: flex; gap: 8px; margin-top: 8px; }
.actions a, .actions button { flex: 1; text-align: center; margin: 0; padding: 8px; border-radius: 8px; font-size: .9rem; }
.actions a { border: 1px solid var(--accent); color: var(--accent); text-decoration: none; font-weight: 700; }
.actions form { flex: 1; padding: 0; border: 0; margin: 0; background: none; }
.actions button { width: 100%; background: none; color: var(--bad); border: 1px solid var(--line); }
.search { display: grid; grid-template-columns: 2fr 1fr; gap: 8px; }
.search button { grid-column: 1 / -1; margin-top: 4px; }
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
.post-line { margin: 6px 0 0; padding: 6px 10px; border-radius: 8px; border: 1px dashed var(--line); }
.post-line s { opacity: .7; }
.sub { color: var(--muted); font-size: .9rem; margin: 0 0 8px; }
.sub b { color: var(--text); }
.inline-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; align-items: end; padding: 0; border: 0; background: none; margin: 8px 0 0; }
.inline-form label { margin: 0 0 4px; }
.inline-form button { margin: 0; width: auto; padding: 10px 18px; }
.radio { display: flex; gap: 16px; margin: 4px 0; color: var(--text); }
.radio label { display: flex; gap: 6px; align-items: center; margin: 0; color: var(--text); font-size: 1rem; }
.radio input { width: auto; }
.check { display: flex; gap: 8px; align-items: center; margin: 12px 0 0; color: var(--text); font-size: 1rem; }
.check input { width: auto; margin: 0; }
.tiers { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.tiers label { margin: 8px 0 4px; }
.note { color: var(--muted); font-size: .8rem; }
.note-card { font-size: .9rem; }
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
.qr { width: 200px; margin: 12px auto 4px; padding: 10px; background: #fff; border-radius: 8px; }
.qr svg { display: block; width: 100%; height: auto; }
.addr { text-align: center; font-weight: 700; font-size: 1.1rem; margin: 4px 0 12px; }
</style>
</head>
<body>
<main>
${state.page === "login" ? `<header class="top"><h1>استودیو</h1></header>
${renderLogin(state)}` : `<header class="top"><h1>${
    { settings: "تنظیمات", products: "کالاها" }[state.page as string] ?? "قیمت‌گذاری"
  }</h1>${
    state.page === "settings" || state.page === "products"
      ? `<a href="/">← برگشت</a>`
      : `<nav><a href="/products">کالاها</a><a href="/settings">تنظیمات</a></nav>`
  }</header>
${
  state.page === "settings"
    ? renderSettings(state) + renderPhoneAccess(state.phone)
    : state.page === "products"
      ? renderProducts(state)
      : renderMain(state, options)
}`}
</main>
${state.page === "main" || state.page === undefined ? `<script>${quickModeScript}</script>` : ""}
</body>
</html>`;
}

/** صفحه‌ی اصلی: قیمت لیر و دسته، و جواب. بقیه زیر «بیشتر». */
function renderMain(state: PageState, options: string): string {
  const v = state.values;
  const more = Boolean(
    v.weightKg || v.volumeMl || v.discounted || v.marginPercent || v.marginFixedToman || v.originalPrice,
  );
  return `${renderRateBanner(state)}
${state.note ? `<p class="card note-card">${escapeHtml(state.note)}</p>` : ""}
<div class="workspace">
<form id="price-form" method="post" action="/">
  <label for="sourcePrice">قیمت (لیر)</label>
  <input id="sourcePrice" name="sourcePrice" inputmode="decimal" required autofocus autocomplete="off" value="${escapeHtml(v.sourcePrice)}" placeholder="قیمت سبد خرید">

  <label for="categoryId">دسته</label>
  <select id="categoryId" name="categoryId">${v.categoryId ? "" : `<option value="" selected disabled>دسته را انتخاب کن</option>`}${options}</select>

  <details${more ? " open" : ""}>
    <summary>بیشتر (وزن، حجم، تخفیف، سود دلخواه)</summary>
    <label class="check"><input type="checkbox" id="discounted" name="discounted"${v.discounted ? " checked" : ""}> تخفیف خورده (سود بیشتر)</label>
    <label for="originalPrice">قیمت قبل از تخفیف (لیر)</label>
    <input id="originalPrice" name="originalPrice" inputmode="decimal" value="${escapeHtml(v.originalPrice)}" placeholder="قیمت خط‌خورده؛ برای «قیمت قبل» در پست">
    <label for="weightKg">وزن (کیلو)</label>
    <input id="weightKg" name="weightKg" inputmode="decimal" value="${escapeHtml(v.weightKg)}" placeholder="خالی = وزن معمول دسته">
    <label for="volumeMl">حجم عطر (میل)</label>
    <input id="volumeMl" name="volumeMl" inputmode="decimal" value="${escapeHtml(v.volumeMl)}" placeholder="مثلاً ۱۰۰">
    <label for="marginPercent">سود دلخواه (درصد)</label>
    <input id="marginPercent" name="marginPercent" inputmode="decimal" value="${escapeHtml(v.marginPercent)}" placeholder="خالی = خودکار">
    <label for="marginFixedToman">سود دلخواه (تومان)</label>
    <input id="marginFixedToman" name="marginFixedToman" inputmode="numeric" value="${escapeHtml(v.marginFixedToman)}" placeholder="خالی = خودکار">
    <label for="link">لینک کالا</label>
    <input id="link" name="link" type="url" dir="ltr" value="${escapeHtml(v.link)}" placeholder="https://www.trendyol.com/…">
  </details>

  <div class="save-box">
    <label for="title">اسم کالا</label>
    <input id="title" name="title" value="${escapeHtml(v.title)}" placeholder="مثلاً U.S. Polo کفش Belo">
    <label for="note">یادداشت (رنگ، سایز، …)</label>
    <input id="note" name="note" value="${escapeHtml(v.note)}" placeholder="مثلاً مشکی، ۴۱">
    <input type="hidden" name="productId" value="${escapeHtml(v.productId)}">
    <button id="save-product" type="submit" formaction="/products">${v.productId ? "ذخیره‌ی تغییرات" : "ذخیره در کالاها"}</button>
  </div>

  <button id="price-submit" type="submit">حساب کن</button>
</form>
<div id="results" aria-live="polite">${renderResults(state)}</div>
</div>
<div id="rates">${state.rates.map(renderRateStatus).join("")}</div>`;
}

/** نتیجه‌ی قیمت‌گذاری (یا خطا)؛ در حالت سریع جداگانه هم فرستاده می‌شود. */
export function renderResults(state: Pick<PageState, "routes" | "error" | "settings">): string {
  if (state.error) return `<p class="card error">${escapeHtml(state.error)}</p>`;
  return (state.routes ?? []).map((r) => renderRoute(r, state.settings)).join("");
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
    if (!price.value && !new URLSearchParams(location.search).has("link") && saved && [...category.options].some((o) => o.value === saved)) {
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
  form.addEventListener("submit", (e) => {
    if (e.submitter && e.submitter.id === "save-product") return; // ذخیره، فرم واقعی می‌فرستد
    e.preventDefault();
    update();
  });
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
      <div><label>${escapeHtml(c.name)}: درصد</label><input name="percent" inputmode="decimal" value="${c.margin ? bpToInput(c.margin.percentBp) : ""}" placeholder="پله‌ها"></div>
      <div><label>سود ثابت (تومان)</label><input name="fixedToman" inputmode="numeric" value="${c.margin ? c.margin.fixedToman : ""}"></div>
      <button type="submit">ثبت</button>
    </form>`,
    )
    .join("");
  const tierRows = s.marginTiers
    .map((t, i) => {
      const last = t.upToToman === null;
      const from = i === 0 ? "" : tierRange(s.marginTiers[i - 1]!.upToToman!, null);
      const upTo = last
        ? `<input type="hidden" name="tierUpTo" value=""><input disabled value="بی‌سقف" aria-label="سقف پله‌ی آخر">`
        : `<input name="tierUpTo" inputmode="numeric" value="${t.upToToman}" aria-label="سقف پله‌ی ${i + 1}">`;
      return `<div><label>پله‌ی ${i + 1}${from ? ` (${from})` : ""}: سقف قیمت تمام‌شده</label>${upTo}</div>
      <div><label>درصد سود</label><input name="tierPercent" inputmode="decimal" value="${bpToInput(t.percentBp)}" aria-label="درصد سود پله‌ی ${i + 1}"></div>`;
    })
    .join("");
  return `<section class="card" id="settings">
  <h2>تنظیمات قیمت‌گذاری</h2>
  ${state.settingsMessage ? `<p class="${state.settingsMessage.ok ? "ok" : "error"}">${escapeHtml(state.settingsMessage.text)}</p>` : ""}
  <form method="post" action="/settings" style="padding:0;border:0;background:none;margin:0">
    <label>پله‌های سود (درصد روی قیمت تمام‌شده)</label>
    <div class="tiers">${tierRows}</div>
    <div class="hint">کالای ارزان درصد بیشتر، کالای گران درصد کمتر. مرز هر پله جزو همان پله است.</div>
    <label for="minProfitToman">کف سود هر کالا (تومان)</label>
    <input id="minProfitToman" name="minProfitToman" inputmode="numeric" value="${s.minProfitToman}">
    <div class="hint">سود هیچ کالایی کمتر از این نمی‌شود؛ مگر سودی که برای همان کالا دستی نوشتی.</div>
    <label for="discountExtraPercent">سود اضافه‌ی کالای تخفیف‌خورده (واحد درصد)</label>
    <input id="discountExtraPercent" name="discountExtraPercent" inputmode="decimal" value="${bpToInput(s.discountExtraBp)}">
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
    <summary>سود مخصوص هر دسته (خالی = پله‌ها)</summary>
    <p class="note">اگر برای دسته‌ای درصد یا مبلغ بنویسی، آن دسته از پله‌ها پیروی نمی‌کند. کف سود و سود تخفیف روی آن هم هست.</p>
    ${categoryRows}
  </details>
</section>`;
}

const savedAtFormat = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
});

/** صفحه‌ی «کالاها»: جست‌وجو، فیلتر دسته و فهرست، جدیدترین اول. */
function renderProducts(state: PageState): string {
  const p = state.products ?? { list: [], query: "", categoryId: "" };
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  const options = state.categories
    .map((c) => `<option value="${escapeHtml(c.id)}"${c.id === p.categoryId ? " selected" : ""}>${escapeHtml(c.name)}</option>`)
    .join("");
  const money = (n: number | null) => (n === null ? "منتظر استعلام" : `${tomanFormat.format(n)} تومان`);
  const line = (saved: SavedRoutePrice, today: SavedRoutePrice | undefined, many: boolean) => {
    const diff = today && today.salePrice !== null && saved.salePrice !== null ? today.salePrice - saved.salePrice : 0;
    const now = !today
      ? `<span class="up">امروز حساب نشد</span>`
      : diff === 0
        ? `امروز همان`
        : `امروز <b class="${diff > 0 ? "up" : "down"}">${money(today.salePrice)}</b>`;
    return `<div class="row"><span>${many ? escapeHtml(saved.routeName) + ": " : ""}قیمت ذخیره‌شده <b>${money(saved.salePrice)}</b></span><span>${now}</span></div>`;
  };
  const cards = p.list
    .map((item) => {
      const title = item.title || "بی‌نام";
      const many = item.saved.length > 1;
      return `<section class="card product">
  <h2>${item.link ? `<a href="${escapeHtml(item.link)}" target="_blank" rel="noreferrer">${escapeHtml(title)}</a>` : escapeHtml(title)}</h2>
  <p class="meta">${escapeHtml(names.get(item.categoryId) ?? item.categoryId)} · ${savedAtFormat.format(new Date(item.savedAt))}${item.note ? ` · ${escapeHtml(item.note)}` : ""}</p>
  ${item.saved.map((s) => line(s, item.today.find((t) => t.routeId === s.routeId), many)).join("")}
  <div class="actions">
    <a href="/?edit=${item.id}">باز کردن</a>
    <form method="post" action="/products/delete" onsubmit="return confirm('این کالا حذف شود؟')">
      <input type="hidden" name="id" value="${item.id}">
      <button type="submit">حذف</button>
    </form>
  </div>
</section>`;
    })
    .join("");
  const filtered = Boolean(p.query || p.categoryId);
  return `${p.message ? `<p class="card ok">${escapeHtml(p.message)}</p>` : ""}
<form class="search" method="get" action="/products">
  <input name="q" value="${escapeHtml(p.query)}" placeholder="جست‌وجو در اسم و یادداشت" aria-label="جست‌وجو">
  <select name="category" aria-label="دسته"><option value="">همه‌ی دسته‌ها</option>${options}</select>
  <button type="submit">جست‌وجو</button>
</form>
${cards || `<p class="card note-card">${filtered ? "کالایی با این جست‌وجو نیست." : "هنوز کالایی ذخیره نشده. در صفحه‌ی قیمت‌گذاری، پایین فرم «ذخیره در کالاها» را بزن."}</p>`}`;
}

/** دسترسی از گوشی: رمز، آدرس و QR کد. */
function renderPhoneAccess(p: PhoneAccessView | undefined): string {
  if (!p) return "";
  const where = !p.passwordSet
    ? `<p>برای باز کردن استودیو روی گوشی، اول یک رمز بگذار. روی خود مک رمز لازم نیست.</p>`
    : p.url
      ? `<p>گوشی باید به همین وای‌فای وصل باشد. QR را با دوربین گوشی بگیر یا آدرس را در مرورگر گوشی بزن:</p>
  <div class="qr">${p.qrSvg ?? ""}</div>
  <p class="addr" dir="ltr">${escapeHtml(p.url)}</p>`
      : `<p class="error">مک الان به وای‌فایی وصل نیست؛ آدرس گوشی پیدا نشد.</p>`;
  return `<section class="card" id="phone">
  <h2>دسترسی از گوشی</h2>
  ${p.message ? `<p class="${p.message.ok ? "ok" : "error"}">${escapeHtml(p.message.text)}</p>` : ""}
  ${where}
  <form method="post" action="/password" style="padding:0;border:0;background:none;margin:0">
    <label for="password">${p.passwordSet ? "رمز تازه" : "رمز گوشی"}</label>
    <input id="password" name="password" type="password" autocomplete="new-password" minlength="6" required>
    <div class="hint">دست‌کم ۶ حرف.${p.passwordSet ? " عوض کردن رمز، همه‌ی گوشی‌های واردشده را بیرون می‌کند." : ""}</div>
    <button type="submit">${p.passwordSet ? "عوض کردن رمز" : "ثبت رمز"}</button>
  </form>
</section>`;
}

/** صفحه‌ی ورود گوشی. */
function renderLogin(state: PageState): string {
  const l = state.login ?? { noPassword: false };
  return `<section class="card">
  <h2>ورود</h2>
  ${l.message ? `<p class="error">${escapeHtml(l.message)}</p>` : ""}
  ${l.noPassword
    ? `<p>هنوز رمزی گذاشته نشده. روی مک، در «تنظیمات»، بخش «دسترسی از گوشی» یک رمز بگذار.</p>`
    : `<form method="post" action="/login" style="padding:0;border:0;background:none;margin:0">
    <label for="password">رمز</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    <button type="submit">ورود</button>
  </form>`}
</section>`;
}

const millions = (toman: number) => `${decimalFormat.format(toman / 1_000_000)} میلیون`;

/** نام بازه‌ی یک پله، مثل «تا ۳ میلیون» یا «بالای ۸ میلیون». */
function tierRange(fromToman: number, upToToman: number | null): string {
  if (upToToman !== null) return `تا ${millions(upToToman)}`;
  return fromToman ? `بالای ${millions(fromToman)}` : "همه‌ی قیمت‌ها";
}

/** سودی که به کار رفت و از کجا آمد، مثل «۱۷٪ (پله‌ی بالای ۸ میلیون) + ۱۵٪ تخفیف». */
function renderMargin(m: AppliedMargin, settings: PricingSettings): string {
  const parts = [`${bpToPercent(m.percentBp)}٪`];
  if (m.fixedToman) parts.push(`${tomanFormat.format(m.fixedToman)} تومان`);
  if (m.discountExtraBp) parts.push(`${bpToPercent(m.discountExtraBp)}٪ تخفیف`);
  let source = "سود همین کالا";
  if (m.source === "category") source = "سود دسته";
  if (m.source === "tier" && m.tier) source = `پله‌ی ${tierRange(m.tier.fromToman, m.tier.upToToman)}`;
  const text = `${parts.join(" + ")} (${source})`;
  return m.floorApplied
    ? `<s>${text}</s> کف سود ${tomanFormat.format(settings.minProfitToman)} تومان`
    : text;
}

function renderRoute(r: RoutePricing, settings: PricingSettings): string {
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
    rows.push([
      r.shippingEstimated ? "کرایه (تخمینی)" : "کرایه",
      `${tomanFormat.format(r.shippingFee!)} تومان`,
    ]);
  }
  const money = (n: number) => `${tomanFormat.format(n)} تومان`;
  if (r.routePrice !== null) rows.push(["قیمت روش", money(r.routePrice)]);
  const sale = r.sale;
  if (sale) {
    rows.push(["هزینه‌ی ثابت جانبی", money(sale.sideCosts.fixed)]);
    rows.push(["ذخیره‌ی ریسک", money(sale.sideCosts.riskReserve)]);
    rows.push(["قیمت تمام‌شده", money(sale.landedCost)]);
    rows.push(["سود", renderMargin(sale.margin, settings)]);
  }
  if (sale?.roundingGain) rows.push(["رُند کردن", `+${money(sale.roundingGain)}`]);

  const hero = !sale
    ? `<div class="hero"><span>قیمت فروش</span><span class="wait">منتظر استعلام کرایه</span></div>`
    : `<div class="hero"><span>قیمت فروش${r.shippingEstimated ? " (تخمینی)" : ""}</span><strong>${money(sale.salePrice)}</strong></div>
  <p class="sub">برایت تمام می‌شود <b>${money(sale.landedCost)}</b> · سود <b>${money(sale.profit)}</b></p>
  ${r.beforeDiscount ? `<p class="post-line">برای پست: <s>${money(r.beforeDiscount.price)}</s> ← <b>${money(sale.salePrice)}</b> · <b>${tomanFormat.format(r.beforeDiscount.percentOff)}٪ آف</b></p>` : ""}`;
  return `<section class="card">
  <h2>${escapeHtml(r.routeName)}</h2>
  ${r.warnings.map((w) => `<p class="warn ${w.severity}">${escapeHtml(w.message)}</p>`).join("")}
  ${hero}
  <details><summary>ریز قیمت</summary>
  ${rows.map(([k, val]) => `<div class="row"><span>${k}</span><span>${val}</span></div>`).join("")}
  </details>
</section>`;
}
