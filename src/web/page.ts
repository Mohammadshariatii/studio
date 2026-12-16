import type { ShopProfile, Story } from "../core/story.ts";
import type { Category, PricingSettings, RouteRate } from "../core/model.ts";
import { IRAN_SOURCE_NAMES, iranQuery, summarize, type IranOffer } from "../core/iran-market.ts";
import type { AppliedMargin, CustomerView, MarketPrice, PriceInput, ProductView, QuoteView, RoutePricing, RouteRateStatus, SimilarOffer, WeightSuggestion } from "../core/studio.ts";
import type { Order, SavedRoutePrice, StoredProduct } from "../core/model.ts";
import type { Insight } from "../core/insights.ts";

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
  /** کالاهای مشابه همان صفحه (JSON افزونه)؛ در فرم می‌ماند تا با «حساب کن» گم نشود. */
  similar: string;
  /** صفحه‌ی جست‌وجو یا حراج Trendyol که افزونه کارت‌هایش را فرستاده (نه صفحه‌ی کالا). */
  source: string;
  /** نشانه‌های صفحه‌ی کالا (فروشنده، تقاضا، سایز؛ JSON افزونه). */
  facts: string;
  /** برند کالا، برای مقایسه با فروشنده و برندهای مشابه. */
  brand: string;
  /** سایز پرفروش (از صفحه‌ی Trendyol پر می‌شود، قابل ویرایش). */
  bestSizes: string;
  /** عکس‌های کالا روی CDN خود Trendyol، با فاصله جدا (برای استوری). */
  images: string;
}

/** وضعیت نرخ یک روش برای بخش «نرخ امروز». */
export interface RateStatusView extends RouteRateStatus {
  history: RouteRate[];
}

export interface PageState {
  /** صفحه‌ی اصلی فقط قیمت‌گذاری است؛ تنظیمات صفحه‌ی جداست. */
  page?: "main" | "settings" | "login" | "products" | "story" | "orders";
  /** صفحه‌ی «سفارش‌ها». */
  orders?: OrdersView;
  /** صفحه‌ی ساخت استوری. */
  story?: Story;
  /** بخش «استوری» بدون کالا: کالاهای ذخیره‌شده برای انتخاب. */
  storyPick?: StoredProduct[];
  /** مشخصات صفحه‌ی فروش، در تنظیمات. */
  shop?: ShopProfile;
  /** وضعیت پشتیبان روزانه (ticket ۱۲). */
  backup?: { dir: string; lastAt?: string; stale: boolean; error?: string; restoredFrom?: string };
  /** صفحه‌ی «کالاها». */
  products?: { list: ProductView[]; query: string; categoryId: string; message?: string; error?: string; quotes?: QuoteView[] };
  /** پیشنهاد وزن دسته‌ها از وزن‌های واقعی، در تنظیمات. */
  weightSuggestions?: WeightSuggestion[];
  /** بخش «دسترسی از گوشی» در تنظیمات (فقط روی خود مک). */
  phone?: PhoneAccessView;
  /** صفحه‌ی ورود گوشی. */
  login?: { noPassword: boolean; message?: string };
  categories: Category[];
  settings: PricingSettings;
  settingsMessage?: { ok: boolean; text: string };
  rates: RateStatusView[];
  rateError?: string;
  /** آخرین تلاش برای گرفتن نرخ بازار (tgju) نشد. */
  marketError?: string;
  /** نسخه‌ی نمایشی روی اینترنت، با داده‌ی نمونه (بی‌پشتیبان و بی‌دسترسی گوشی). */
  demo?: boolean;
  values: FormValues;
  /** پیام افزونه، مثلاً اینکه از صفحه چه خوانده شد یا چه خوانده نشد. */
  note?: string;
  routes?: RoutePricing[];
  error?: string;
  /** کالاهای مشابه همان صفحه‌ی Trendyol، مرتب از بهترین. */
  similar?: SimilarOffer[];
  /** نظر استودیو درباره‌ی خود کالا. */
  insights?: Insight[];
  /** کارت‌ها از صفحه‌ی جست‌وجو آمده‌اند؛ متن جست‌وجو و دسته‌ی حدس‌زده برای پیش‌فرض فیلترها. */
  listing?: { query?: string; categoryId?: string; brand?: string; minOff?: number };
  /** فرم «پیدا کردن حراج» وقتی خطا داشت (مثلاً برند خالی). */
  find?: { brand: string; categoryId: string; gender: string; minOff?: number; error?: string };
}

/** فرم ثبت سفارش، همان‌طور که تایپ شده؛ قیمت تمام‌شده‌ی لحظه‌ی قیمت‌گذاری پنهان همراهش می‌آید. */
export interface OrderForm {
  title: string;
  link: string;
  categoryId: string;
  customer: string;
  contact: string;
  size: string;
  color: string;
  quantity: string;
  salePrice: string;
  landedCost: number;
  deposit: string;
  note: string;
}

/** صفحه‌ی «سفارش‌ها». */
export interface OrdersView {
  list: (Order & { remaining: number; customerKey: string; message: string })[];
  /** «سفارش‌ها» یا «مشتری‌ها». */
  view: "orders" | "customers";
  customers?: CustomerView[];
  /** فقط سفارش‌های یک مشتری. */
  customer?: { key: string; name: string };
  /** اسم مشتری‌های قبلی، برای پیشنهاد در فرم. */
  names: string[];
  month: { month: string; orders: number; sales: number; profit: number; received: number; remaining: number };
  /** پیام آماده برای واسطه (سفارش‌های «ثبت شد»). */
  message: { text: string; ids: number[] };
  /** فرم سفارش تازه، وقتی از کالا یا قیمت‌گذاری آمده یا خطا داشته. */
  form?: OrderForm;
  error?: string;
  notice?: string;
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

  const page = state.page ?? "main";
  const title = { settings: "تنظیمات", products: "کالاها", login: "ورود", story: "استوری و پست", orders: "سفارش‌ها" }[page as string] ?? "قیمت‌گذاری";
  const navItem = (href: string, key: string, icon: string, label: string) =>
    `<a href="${href}"${page === key ? ` aria-current="page"` : ""}>${svgIcon(icon)}<span>${label}</span></a>`;
  const body =
    page === "settings"
      ? renderShop(state.shop) + renderSettings(state) + (state.demo ? "" : renderBackup(state.backup) + renderPhoneAccess(state.phone))
      : page === "story"
        ? state.story
          ? renderStory(state.story)
          : renderStoryPick(state)
        : page === "products"
        ? renderProducts(state)
        : page === "orders"
        ? renderOrders(state)
        : page === "login"
          ? renderLogin(state)
          : renderMain(state, options);

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | استودیو</title>
<script>document.documentElement.classList.add("js")</script>
<style>${styles}</style>
</head>
<body class="page-${page}">
<div class="app">
${page === "login" ? "" : `<aside class="rail">
  <a class="brand" href="/">${brandMark}<span><b>استودیو</b><small>خرید از ترکیه</small></span></a>
  <nav aria-label="بخش‌ها">
    ${navItem("/", "main", "tag", "قیمت‌گذاری")}
    ${navItem("/story", "story", "spark", "استوری")}
    ${navItem("/products", "products", "box", "کالاها")}
    ${navItem("/orders", "orders", "receipt", "سفارش‌ها")}
    ${navItem("/settings", "settings", "sliders", "تنظیمات")}
  </nav>
</aside>`}
<main>
<header class="page-head">${page === "login" ? brandMark : ""}<h1>${title}</h1></header>
${state.demo ? `<p class="card demo-strip">نسخه‌ی نمایشی: همه‌ی داده‌ها نمونه‌اند و هر بار که استودیو دوباره روشن شود به حالت اول برمی‌گردند. افزونه‌ی Chrome اینجا نیست؛ قیمت لیر کالا را دستی بنویسید.</p>` : ""}
${body}
</main>
</div>
${page === "story" ? `<script>${storyScript}</script>` : ""}
${page === "orders" ? `<script>${ordersScript}</script>` : ""}
${page === "main" ? `<script>${quickModeScript}</script><script>${similarFilterScript}</script><script>${sideTabsScript}</script><script>${iranScript}</script>` : ""}
</body>
</html>`;
}

/** نشانه‌ی استودیو: یک اتیکت قیمت. */
const brandMark = `<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 20 16 8h18v24H16z" fill="var(--saffron)"/><circle cx="15" cy="20" r="3" fill="var(--ink)"/><path d="M21 16h9M21 20h9M21 24h6" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/></svg>`;

const ICONS: Record<string, string> = {
  tag: "M3 12V4h8l10 10-8 8zM7.5 7.5h.01",
  box: "M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9",
  spark: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 8l1.2 2.6L16 12l-2.8 1.4L12 16l-1.2-2.6L8 12l2.8-1.4z",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  shirt: "M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-1 2-2.4 3-4 3S9 5 8 3z",
  coat: "M9 3h6l5 4-2 4-2-1v11H8V10l-2 1-2-4zM12 6v15M14.5 14h.01",
  shoe: "M3 17h18v-1.5c0-1.6-1.2-2.6-3.2-3.1L13 11l-2-4H5l-2 5zM3 13.5h4",
  bag: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2",
  bottle: "M10 3h4v3h-4zM9 6h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 12h10",
  watch: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 6l1-3h4l1 3M9 18l1 3h4l1-3M12 9v3l2 1.5",
  lipstick: "M9 21h6v-9H9zM10 12V7l4-3v8",
  glasses: "M2 14a4 4 0 1 0 8 0 4 4 0 1 0-8 0M14 14a4 4 0 1 0 8 0 4 4 0 1 0-8 0M10 14h4",
  item: "M4 4h16v16H4z",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
};

function svgIcon(name: string): string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] ?? ICONS.item}"/></svg>`;
}

/** هر گروه دسته یک رنگ و یک نشانه دارد تا کالاها در فهرست از هم جدا باشند. */
const CATEGORY_LOOK: Record<string, { icon: string; hue: string }> = {
  tshirt: { icon: "shirt", hue: "--c-cloth" },
  knit: { icon: "shirt", hue: "--c-cloth" },
  jeans: { icon: "shirt", hue: "--c-cloth" },
  sweatpants: { icon: "shirt", hue: "--c-cloth" },
  jacket: { icon: "coat", hue: "--c-coat" },
  puffer: { icon: "coat", hue: "--c-coat" },
  shoes: { icon: "shoe", hue: "--c-shoe" },
  boots: { icon: "shoe", hue: "--c-shoe" },
  bag: { icon: "bag", hue: "--c-bag" },
  perfume: { icon: "bottle", hue: "--c-scent" },
  cologne: { icon: "bottle", hue: "--c-scent" },
  watch: { icon: "watch", hue: "--c-watch" },
  cosmetics: { icon: "lipstick", hue: "--c-beauty" },
  accessory: { icon: "glasses", hue: "--c-acc" },
};

/** نشانه‌ی دسته؛ با عکس، عکس روی نشانه می‌آید و اگر بار نشد نشانه می‌ماند. */
function categoryBadge(categoryId: string, image?: string): string {
  const look = CATEGORY_LOOK[categoryId] ?? { icon: "item", hue: "--muted" };
  const img = image ? `<img src="${escapeHtml(image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  return `<span class="cat-badge${image ? " with-photo" : ""}" style="--hue: var(${look.hue})">${svgIcon(look.icon)}${img}</span>`;
}

const styles = `
@font-face { font-family: Vazirmatn; src: url(/fonts/Vazirmatn-Variable.woff2) format("woff2"); font-weight: 100 900; font-display: swap; }
:root {
  --ink: #14213d; --ink-2: #22335a; --canvas: #eef1f5; --surface: #ffffff; --text: #18203a; --muted: #5d6680;
  --line: #dde2ea; --accent: #0f7f81; --accent-soft: #e0f1f1; --saffron: #f2b134; --saffron-deep: #7a4b00;
  --bad: #c0392b; --caution: #b45d09;
  --c-cloth: #3d5aa8; --c-coat: #0f7f81; --c-shoe: #b0602a; --c-bag: #5f7a1f; --c-scent: #b83b72;
  --c-watch: #56627a; --c-beauty: #8456c9; --c-acc: #a17a00;
  --bg: var(--canvas); --card: var(--surface);
}
@media (prefers-color-scheme: dark) {
  :root {
    --ink: #0a1022; --ink-2: #1b2645; --canvas: #10172a; --surface: #182138; --text: #e9edf5; --muted: #9aa4bd;
    --line: #2a3554; --accent: #3cc4c1; --accent-soft: #163a44; --saffron: #f5bd4f; --saffron-deep: #4a2e00;
    --bad: #ff7a6b; --caution: #ffb547;
    --c-cloth: #7f9cf0; --c-coat: #3cc4c1; --c-shoe: #e39a62; --c-bag: #a8c35a; --c-scent: #f07aac;
    --c-watch: #a3afc7; --c-beauty: #b994f5; --c-acc: #e2bd45;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--canvas); color: var(--text); font: 16px/1.75 Vazirmatn, system-ui, sans-serif; font-feature-settings: "ss01"; }
a { color: var(--accent); }
:focus-visible { outline: 3px solid var(--saffron); outline-offset: 2px; }

/* قاب برنامه: منوی کناری سرمه‌ای، روی گوشی نوار پایین. */
.app { min-height: 100vh; }
.rail { background: var(--ink); color: #fff; }
.brand { display: flex; align-items: center; gap: 10px; color: #fff; text-decoration: none; }
.brand b { display: block; font-size: 1.25rem; font-weight: 800; line-height: 1.2; }
.brand small { display: block; font-size: .8rem; color: #aab4cf; }
.mark { width: 40px; height: 40px; flex: none; }
.rail nav a { display: flex; align-items: center; gap: 10px; color: #c9d1e6; text-decoration: none; font-weight: 600; border-radius: 10px; }
.rail nav a[aria-current="page"] { color: var(--ink); background: var(--saffron); }
.icon { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: none; }
main { padding: 20px 16px 104px; max-width: 1120px; }
.page-head { display: flex; align-items: center; gap: 12px; margin: 4px 0 18px; }
h1 { font-size: 1.75rem; font-weight: 800; margin: 0; letter-spacing: -.01em; }

@media (max-width: 799px) {
  .rail { position: fixed; inset: auto 0 0 0; z-index: 10; padding: 6px 8px calc(6px + env(safe-area-inset-bottom)); }
  .rail .brand { display: none; }
  .rail nav { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .rail nav a { flex-direction: column; gap: 2px; padding: 6px 4px; font-size: .78rem; }
}
@media (min-width: 800px) {
  .app { display: grid; grid-template-columns: 232px 1fr; }
  .rail { position: sticky; top: 0; height: 100vh; padding: 24px 16px; display: flex; flex-direction: column; gap: 32px; }
  .rail nav { display: flex; flex-direction: column; gap: 4px; }
  .rail nav a { padding: 10px 12px; }
  .rail nav a:hover:not([aria-current]) { background: var(--ink-2); color: #fff; }
  main { padding: 32px 40px 48px; }
}
@media (min-width: 1100px) {
  .workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 20px; align-items: start; }
  .workspace .side { grid-column: 1 / -1; }
}
/* صفحه‌ی باریک‌تر: ترتیب فرم، قیمت، زبانه‌ها، بعد نرخ امروز. */
@media (max-width: 1279px) {
  .workspace .col-input { display: contents; }
  .workspace .side { order: 3; }
  .workspace #rates { order: 4; grid-column: 1 / -1; }
}
@media (max-width: 1099px) {
  .workspace { display: flex; flex-direction: column; }
}
/* صفحه‌ی پهن: فرم راست، قیمت وسط، ستون زبانه‌دار چپ؛ هر ستون هم‌قد صفحه و بی‌نیاز از اسکرول کل صفحه. */
@media (min-width: 1280px) {
  .app { grid-template-columns: 200px 1fr; }
  main { padding: 20px 24px 24px; }
  .page-main main { max-width: none; }
  .page-main .page-head { margin: 0 0 12px; }
  .page-main h1 { font-size: 1.4rem; }
  .workspace { grid-template-columns: minmax(290px, .85fr) minmax(330px, 1fr) minmax(360px, 1.15fr); gap: 16px; }
  /* کل صفحه هم‌قد پنجره است؛ اگر ستونی بلندتر شد، فقط خودش اسکرول می‌خورد. */
  .page-main main { height: 100vh; display: flex; flex-direction: column; }
  .page-main .workspace { flex: 1; min-height: 0; align-items: stretch; }
  .workspace .side { grid-column: auto; min-height: 0; margin: 0; }
  .workspace .col-input, .workspace #results { min-height: 0; overflow-y: auto; scrollbar-width: thin; }
  .workspace .col-input > :last-child, .workspace #results > :last-child { margin-bottom: 0; }
  /* هنوز قیمتی حساب نشده (مثلاً صفحه‌ی جست‌وجو): ستون قیمت جا نمی‌گیرد و فهرست پهن‌تر می‌شود. */
  .workspace:has(> #results:empty) { grid-template-columns: minmax(290px, .85fr) minmax(0, 2.15fr); }
  .workspace > #results:empty { display: none; }
  #price-form { padding: 16px; }
  #price-form label { margin: 10px 0 4px; }
  #price-form label:first-child { margin-top: 0; }
  #price-form input, #price-form select { padding: 8px 12px; }
  #price-form #sourcePrice { font-size: 1.4rem; padding: 6px 12px; }
  #price-form .save-box { margin-top: 14px; padding-top: 12px; }
  #price-form .save-actions button { margin: 0; padding: 10px; }
  .route { padding: 16px; }
  .route .step { padding: 8px 12px; }
  .route .verdict { padding: 10px 12px; }
  .page-main main > .card { padding: 8px 14px; margin-bottom: 10px; font-size: .85rem; }
  .page-main main > .card p, .page-main main > p.card { margin: 0; }
}
.page-login .app { display: block; }
.page-login main { max-width: 420px; margin: 0 auto; padding-top: 12vh; }
.page-login .mark { width: 48px; height: 48px; }

/* سطح‌ها */
form, .card { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 20px; margin-bottom: 16px; }
.card h2 { font-size: 1.05rem; font-weight: 700; margin: 0 0 10px; }
label { display: block; font-size: .9rem; font-weight: 600; color: var(--muted); margin: 14px 0 6px; }
label:first-child { margin-top: 0; }
input, select, button { width: 100%; font: inherit; padding: 11px 14px; border: 1.5px solid var(--line); border-radius: 10px; background: var(--canvas); color: var(--text); }
input:focus, select:focus { border-color: var(--accent); outline: none; background: var(--surface); }
input[inputmode] { direction: ltr; text-align: right; }
#sourcePrice { font-size: 1.6rem; font-weight: 800; padding: 10px 14px; }
button { margin-top: 16px; background: var(--accent); color: #fff; border: 0; font-weight: 700; cursor: pointer; }
button:hover { filter: brightness(1.08); }
.js #price-submit { display: none; }
.hint, .note { font-size: .82rem; color: var(--muted); }
.note-card { font-size: .92rem; }
details { margin-top: 12px; font-size: .92rem; color: var(--muted); }
summary { cursor: pointer; font-weight: 600; }
.save-box { margin-top: 20px; padding-top: 16px; border-top: 1.5px dashed var(--line); }
.save-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
.save-actions button, .save-actions #save-product { margin: 0; }
.save-actions .to-order { grid-column: 1 / -1; }
#make-story { background: var(--saffron); color: #2a1d00; }
#save-product { margin-top: 14px; background: transparent; color: var(--accent); border: 1.5px solid var(--accent); }

.row { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-bottom: 1px dashed var(--line); }
.row:last-child { border-bottom: 0; }
.row span:first-child { color: var(--muted); }
.total { font-weight: 700; font-size: 1.15rem; }
.total span:last-child { color: var(--accent); }
.ok { color: var(--accent); font-weight: 700; }
.error { color: var(--bad); font-weight: 700; }
.wait { color: var(--bad); }
.warn { color: var(--bad); font-weight: 700; margin: 0 0 8px; }
.warn.orange { color: var(--caution); }
.warn a { color: inherit; }
.up { color: var(--bad); }
.down { color: var(--accent); }

/* نتیجه: قیمت فروش روی اتیکت زعفرانی */
.route-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.route-head h2 { margin: 0; }
.ladder-note { margin: -6px 0 12px; font-size: .78rem; color: var(--muted); }
.ladder { margin: 12px 0; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
.step { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 0; padding: 10px 14px; border-bottom: 1px solid var(--line); }
.step:last-child { border-bottom: 0; }
.step dt { color: var(--muted); font-size: .92rem; }
.step dd { margin: 0; font-weight: 700; white-space: nowrap; }
.step em { font-style: normal; font-size: .75rem; font-weight: 700; margin-right: 6px; padding: 1px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); }
.step.was dd { color: var(--muted); font-weight: 400; }
.step.was s { text-decoration-thickness: 1.5px; }
/* قیمت فروش: نوار زعفرانی با لبه‌ی اتیکت، نه یک قاب بزرگ. */
.step.sale { position: relative; background: var(--saffron); padding-left: 30px; clip-path: polygon(0 50%, 16px 0, 100% 0, 100% 100%, 16px 100%); }
.step.sale::before { content: ""; position: absolute; left: 12px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: var(--surface); }
.step.sale dt { color: #3b2700; font-weight: 700; }
.step.sale dd { color: #1f1400; font-size: 1.35rem; font-weight: 900; }
.step.sale.waiting { background: var(--line); }
.step.sale.waiting dd { font-size: 1rem; color: var(--bad); }
.stats { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 6px; }
.stat { flex: 1 1 140px; padding: 8px 12px; border-radius: 10px; background: var(--canvas); }
.stat span { display: block; font-size: .8rem; color: var(--muted); }
.stat b { font-size: 1.05rem; }
.stat.profit { background: var(--accent-soft); }
.stat.profit b { color: var(--accent); }
/* «ارزش سفارش دارد؟»: رنگ لبه و عنوان، نظر را در یک نگاه می‌گوید. */
.verdict { margin: 14px 0 0; padding: 12px 14px; border-radius: 12px; border-inline-start: 5px solid var(--v); background: color-mix(in srgb, var(--v) 9%, var(--surface)); }
.verdict-good { --v: var(--accent); }
.verdict-ok { --v: var(--saffron); }
.verdict-bad { --v: var(--bad); }
.verdict-check { --v: var(--c-cloth); }
.verdict-q { margin: 0; font-size: .78rem; color: var(--muted); font-weight: 600; }
.verdict-title { margin: 0 0 6px; font-size: 1.1rem; font-weight: 800; color: color-mix(in srgb, var(--v) 70%, var(--text)); }
.verdict ul { margin: 0; padding-inline-start: 18px; font-size: .88rem; }
.verdict li { margin: 2px 0; }
.similar { margin-top: 20px; }
.market-line { color: var(--muted); font-size: .85rem; }
.iran-form { display: flex; gap: 8px; padding: 0; border: 0; margin: 8px 0; background: none; }
.iran-form input { flex: 1; min-width: 0; }
.iran-form button { width: auto; margin: 0; padding: 10px 14px; white-space: nowrap; }
.iran-sum { padding: 10px 12px; border-radius: 10px; background: var(--accent-soft); margin: 6px 0 10px; }
.iran-sum p { margin: 3px 0; }
.iran-sum .up { color: var(--bad); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.iran-list { list-style: none; margin: 0; padding: 0; }
.iran-list li { display: grid; grid-template-columns: auto 48px 1fr auto; gap: 10px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
.iran-list img, .iran-noimg { width: 48px; height: 48px; object-fit: cover; border-radius: 8px; background: var(--canvas); display: block; }
.iran-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.iran-main a { color: var(--text); font-size: .88rem; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.iran-shop { color: var(--muted); font-size: .8rem; }
.iran-shop em { font-style: normal; color: var(--accent); font-weight: 700; }
.iran-price { font-variant-numeric: tabular-nums; white-space: nowrap; }
.iran-rest { margin-top: 10px; }
.iran-where { color: var(--muted); font-size: .8rem; margin: 0 0 6px; }
.iran-where .up { color: var(--bad); }
.iran-shop small { font-size: .75rem; }
.iran-rest summary { cursor: pointer; color: var(--muted); font-size: .88rem; padding: 6px 0; }
.iran-pick input { width: 18px; height: 18px; }
.similar-market { color: var(--muted); font-size: .8rem; }
.similar .muted { color: var(--muted); font-size: .9rem; }
.similar-list { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 10px; }
.similar-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line); border-inline-start: 5px solid var(--v); background: var(--card); }
.similar-main { min-width: 0; }
.similar-name { font-weight: 600; color: var(--text); text-decoration: none; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.similar-name:hover, .similar-name:focus-visible { text-decoration: underline; }
.similar-facts { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: .82rem; color: var(--muted); }
.similar-why { margin: 4px 0 0; font-size: .85rem; }
.similar-nums { display: grid; justify-items: end; gap: 3px; text-align: end; }
.similar-chip { font-size: .78rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; color: var(--v); background: color-mix(in srgb, var(--v) 12%, var(--surface)); }
.similar-sale { font-weight: 700; }
.similar-profit { font-size: .85rem; color: var(--muted); }
.similar-open { font-size: .85rem; }
.similar-row[hidden] { display: none; }
.insight-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.insight { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; align-items: start; padding: 10px 12px; border-radius: 12px; background: var(--canvas); border-inline-start: 4px solid var(--line); }
.insight-good { border-inline-start-color: var(--accent); }
.insight-warn { border-inline-start-color: var(--caution); }
.insight-icon { font-size: 1.15rem; line-height: 1.4; }
.insight-title { margin: 0; font-weight: 700; color: var(--text); }
.insight-detail { margin: 3px 0 0; font-size: .88rem; color: var(--muted); }
.insight a { font-size: .85rem; }
.similar-actions { display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: end; font-size: .85rem; }
.similar-actions form, .find-form { background: none; border: 0; border-radius: 0; padding: 0; margin: 0; }
.link-button { width: auto; margin: 0; padding: 0; background: none; border: 0; color: var(--accent); font-weight: 400; text-decoration: underline; }
.similar-filters { display: none; }
.js .similar-filters { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: end; margin: 14px 0 4px; padding: 12px; border-radius: 12px; background: var(--canvas); }
.similar-filters label { margin: 0; flex: 1 1 130px; }
.similar-filters label.check { flex: 0 1 auto; align-self: center; font-size: .9rem; }
.similar-filters select { margin-top: 4px; padding: 8px 10px; }
.similar-count { flex-basis: 100%; font-size: .88rem; font-weight: 700; color: var(--text); }
.find-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px 14px; align-items: end; }
.find-form label { margin: 0; }
.find-form input, .find-form select { margin-top: 6px; }
.find-form button { margin: 0; }
@media (max-width: 640px) {
  .similar-row { grid-template-columns: auto minmax(0, 1fr); }
  .similar-nums { grid-column: 1 / -1; justify-items: start; text-align: start; grid-template-columns: repeat(2, auto); justify-content: space-between; }
  .similar-actions { grid-column: 1 / -1; justify-content: start; }
}
/* ستون چپ: زبانه‌ها */
.side { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; margin-bottom: 16px; display: flex; flex-direction: column; overflow: hidden; }
.side-tabs { display: none; }
.js .side-tabs { display: flex; gap: 4px; padding: 6px; border-bottom: 1px solid var(--line); background: var(--canvas); }
.side-tabs button { flex: 1 1 0; width: auto; margin: 0; padding: 8px 6px; border-radius: 10px; background: none; color: var(--muted); font-size: .88rem; font-weight: 700; white-space: nowrap; }
.side-tabs button[aria-selected="true"] { background: var(--surface); color: var(--text); box-shadow: inset 0 -3px 0 var(--accent); }
.side-tabs button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.side-body { overflow-y: auto; padding: 12px 14px; }
.side .card { background: none; border: 0; border-radius: 0; padding: 0; margin: 0 0 16px; }
.side .card:last-child { margin-bottom: 0; }
.js .side .side-panel > .card:first-child > h2 { display: none; }
.side-body { container-type: inline-size; }
/* ستون باریک: عددها زیر اسم کالا می‌آیند؛ وقتی ستون پهن است (صفحه‌ی جست‌وجو)، کنار آن. */
@container (max-width: 599px) {
  .side .similar-row { grid-template-columns: auto minmax(0, 1fr); padding: 10px 12px; gap: 10px; }
  .side .similar-nums { grid-column: 1 / -1; justify-items: start; text-align: start; grid-template-columns: repeat(2, auto); justify-content: space-between; }
  .side .similar-actions { grid-column: 1 / -1; justify-content: start; }
}
.side .insight { padding: 8px 10px; }
.side .similar-name { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.side .insight-detail { font-size: .85rem; }
/* بخش استوری: انتخاب کالا */
.pick-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.pick { display: grid; grid-template-columns: 64px minmax(0, 1fr); grid-template-rows: auto auto; gap: 6px 12px; align-items: center; padding: 12px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--text); text-decoration: none; }
.pick:hover, .pick:focus-visible { border-color: var(--accent); }
.pick-img { grid-row: 1 / span 2; width: 64px; height: 84px; border-radius: 10px; overflow: hidden; background: var(--canvas); display: grid; place-items: center; color: var(--muted); }
.pick-img img { width: 100%; height: 100%; object-fit: cover; }
.pick-text { display: grid; min-width: 0; }
.pick-text b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pick-text small { color: var(--muted); }
.pick-go { justify-self: start; font-size: .85rem; font-weight: 700; color: var(--accent); }
.story-cta { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 0 12px; padding: 12px; background: var(--saffron); color: #2a1d00; font-size: 1rem; }
.story-cta .icon { width: 22px; height: 22px; }
.actions a.to-story-link { border-color: var(--saffron); color: #7a4b00; }
/* ساخت استوری: هم‌قد صفحه؛ پیش‌نمایش راست، تنظیم و کپشن چپ. */
.story-page { display: grid; gap: 20px; }
.story-preview { display: flex; justify-content: center; }
#story-canvas { width: min(100%, 420px); height: auto; aspect-ratio: 9 / 16; border-radius: 18px; box-shadow: 0 10px 40px rgba(53, 58, 107, .15); background: #eef0fb; }
.story-side .card { padding: 16px; margin-bottom: 12px; }
.control-label { margin: 0 0 4px; font-size: .85rem; font-weight: 700; color: var(--muted); }
.story-formats { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px; border-radius: 12px; background: var(--canvas); margin-bottom: 10px; }
.story-formats button { margin: 0; padding: 7px 4px; background: none; color: var(--muted); font-size: .85rem; }
.story-formats button[aria-checked="true"] { background: var(--surface); color: var(--text); box-shadow: inset 0 -3px 0 var(--accent); }
.story-layouts, .story-themes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 4px; border-radius: 12px; background: var(--canvas); margin-bottom: 10px; }
.story-layouts button, .story-themes button { margin: 0; padding: 7px 4px; background: none; color: var(--muted); font-size: .82rem; line-height: 1.4; }
.story-side .story-themes { grid-template-columns: repeat(5, 1fr); }
.story-themes button { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.swatch { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--line); }
.story-layouts button[aria-checked="true"], .story-themes button[aria-checked="true"] { background: var(--surface); color: var(--text); box-shadow: inset 0 -3px 0 var(--accent); }
.colors-check { margin: 0 0 10px; font-size: .9rem; }
.bg-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; margin: 0 0 10px; }
.bg-row label { margin: 0; }
.bg-row input[type="color"] { width: 44px; height: 32px; padding: 2px; border-radius: 8px; }
.photo-strip { border: 0; padding: 0; margin: 0 0 10px; }
.photo-strip[hidden] { display: none; }
.photo-strip legend { font-size: .85rem; font-weight: 700; color: var(--muted); margin-bottom: 4px; }
.thumbs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
.thumb { flex: none; width: 52px; height: 72px; margin: 0; padding: 0; border-radius: 8px; border: 2px solid transparent; background: var(--canvas); overflow: hidden; }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb[aria-pressed="true"] { border-color: var(--accent); }
.story-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.story-actions button { margin: 0; }
.story-actions .download-all { grid-column: 1 / -1; background: var(--ink-2); }
.slide-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; }
.slide-tabs[hidden] { display: none; }
.slide-tabs button { width: auto; margin: 0; padding: 5px 12px; border-radius: 999px; background: var(--canvas); color: var(--muted); font-size: .85rem; }
.slide-tabs button[aria-selected="true"] { background: var(--accent); color: #fff; }
.file-button { display: flex; align-items: center; justify-content: center; margin: 0; padding: 11px 14px; border-radius: 10px; border: 1.5px solid var(--accent); color: var(--accent); font-weight: 700; cursor: pointer; }
.file-button input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.file-button:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.demo-strip { border-inline-start: 4px solid var(--saffron); font-size: .9rem; }
#story-status { margin: 6px 0 0; font-size: .88rem; }
.copy-box { margin-top: 12px; }
.caption-variants { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 4px; margin: 8px 0 6px; border-radius: 12px; background: var(--canvas); }
.caption-variants button { margin: 0; padding: 6px; background: none; color: var(--muted); font-size: .88rem; }
.caption-variants button[aria-checked="true"] { background: var(--surface); color: var(--text); box-shadow: inset 0 -3px 0 var(--accent); }
#caption-insta { width: 100%; font: inherit; font-size: .88rem; line-height: 1.75; padding: 8px 12px; border: 1.5px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--text); resize: vertical; }
#caption-hint { margin: 4px 0 0; }
.copy-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.copy-head label { margin: 0; }
.copy { width: auto; margin: 0; padding: 5px 14px; font-size: .85rem; }
.copy-box textarea { width: 100%; margin-top: 6px; font: inherit; font-size: .88rem; line-height: 1.75; padding: 8px 12px; border: 1.5px solid var(--line); border-radius: 10px; background: var(--canvas); color: var(--text); resize: vertical; }
@media (min-width: 1000px) {
  .page-story main { height: 100vh; overflow-y: auto; display: flex; flex-direction: column; max-width: none; padding-top: 20px; padding-bottom: 20px; }
  .page-story .page-head { margin: 0 0 12px; }
  .page-story h1 { font-size: 1.4rem; }
  /* ستون پیش‌نمایش دقیقاً ۹:۱۶ِ ارتفاع موجود؛ بقیه برای انتخاب عکس و کپشن. */
  .story-page { flex: 1; min-height: 0; grid-template-columns: min(calc((100vh - 100px) * 9 / 16), 45%) minmax(320px, 1fr); align-items: stretch; }
  .story-preview { min-height: 0; align-items: flex-start; }
  #story-canvas { width: 100%; height: auto; max-height: 100%; }
  .story-side { min-height: 0; overflow-y: auto; scrollbar-width: thin; }
}
.shop-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px 14px; align-items: end; background: none; border: 0; padding: 0; margin: 0; }
.shop-form label { margin: 0; }
.shop-form input { margin-top: 6px; }
.shop-form button { margin: 0; }
.margin-note { margin: 10px 0 0; padding: 8px 12px; border-radius: 10px; background: var(--accent-soft); font-size: .85rem; }
.post-line { margin: 10px 0 0; padding: 8px 12px; border-radius: 10px; border: 1.5px dashed var(--saffron); }
.post-line s { opacity: .7; }
.post-line.muted { color: var(--muted); border-color: var(--line); font-size: .85rem; }
.sub { color: var(--muted); font-size: .9rem; margin: 0 0 8px; }
.sub b { color: var(--text); }

/* کالاها */
.search { display: grid; grid-template-columns: 2fr 1fr auto; gap: 8px; align-items: center; }
.search button { margin: 0; width: auto; padding: 11px 20px; }
.product { display: grid; grid-template-columns: auto 1fr; gap: 16px; border-inline-start: 5px solid var(--hue, var(--line)); }
.cat-badge { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 14px; color: var(--hue); background: color-mix(in srgb, var(--hue) 14%, transparent); }
.cat-badge .icon { width: 26px; height: 26px; }
.cat-badge.with-photo { position: relative; width: 56px; height: 76px; overflow: hidden; }
.cat-badge.with-photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: var(--surface); }
.product h2 { margin: 0 0 6px; font-size: 1.1rem; }
/* اسم‌های مخلوط فارسی و انگلیسی به همان ترتیبی که تایپ شده‌اند دیده شوند. */
.product h2, .chips li, #title, #note { unicode-bidi: plaintext; text-align: right; }
.product h2 a { color: inherit; text-decoration: none; }
.product h2 a:hover { text-decoration: underline; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; padding: 0; list-style: none; }
.chips li { font-size: .8rem; padding: 2px 10px; border-radius: 999px; background: var(--canvas); color: var(--muted); }
.chips li.cat { color: var(--hue); background: color-mix(in srgb, var(--hue) 12%, transparent); font-weight: 700; }
.actions { display: flex; gap: 8px; margin-top: 10px; }
.actions a, .actions button { flex: 1; text-align: center; margin: 0; padding: 8px; border-radius: 10px; font-size: .9rem; }
.actions a { border: 1.5px solid var(--accent); color: var(--accent); text-decoration: none; font-weight: 700; }
.actions form { flex: 1; padding: 0; border: 0; margin: 0; background: none; }
.actions button { width: 100%; background: none; color: var(--bad); border: 1.5px solid var(--line); }
.order { border-inline-start: 5px solid var(--st, var(--line)); }
.order h2 { margin: 0 0 6px; font-size: 1.05rem; unicode-bidi: plaintext; text-align: right; }
.order h2 a { color: inherit; }
.order .who { margin: 0 0 8px; font-weight: 700; }
.order .who small { color: var(--muted); font-weight: 400; margin-inline-start: 8px; }
.order-status { display: flex; gap: 8px; align-items: center; margin-top: 10px; padding: 0; border: 0; background: none; }
.order-status select { flex: 1; }
.order-status button { width: auto; margin: 0; padding: 9px 14px; }
.js .order-status button { display: none; }
.quote-box summary { cursor: pointer; color: var(--accent); font-size: .9rem; margin-top: 8px; }
.quote-form { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 0; padding: 0; border: 0; background: none; }
.quote-form input { flex: 1 1 160px; }
.quote-form button { width: auto; margin: 0; padding: 9px 16px; }
.quote-line { font-size: .9rem; flex-wrap: wrap; }
.quote-line > span:last-child { display: flex; align-items: center; gap: 6px; }
.quote-del { display: inline; padding: 0; margin: 0; border: 0; background: none; }
.quote-del button { width: auto; margin: 0; padding: 0 6px; background: none; color: var(--muted); border: 0; font-size: 1.1rem; }
.quotes-all summary { cursor: pointer; font-weight: 700; }
.weight-suggest { margin-top: 16px; padding-top: 12px; border-top: 1.5px dashed var(--line); }
.weight-suggest h3 { margin: 0 0 4px; font-size: 1rem; }
.muted { color: var(--muted); }
.order-tabs { display: flex; gap: 8px; margin: 0 0 16px; }
.order-tabs a { flex: 1; text-align: center; padding: 10px; border-radius: 10px; border: 1.5px solid var(--line); color: var(--text); text-decoration: none; font-weight: 700; background: var(--surface); }
.order-tabs a[aria-current="page"] { background: var(--ink, #1b2540); color: #fff; border-color: transparent; }
.order .who a, .customer h2 a { color: inherit; }
.customer h2 { margin: 0 0 6px; font-size: 1.05rem; }
.customer h2 small { color: var(--muted); font-weight: 400; font-size: .85rem; }
.customer-msg summary { cursor: pointer; color: var(--accent); font-size: .9rem; margin-top: 8px; }
.customer-msg textarea { width: 100%; min-height: 150px; margin-top: 8px; font: inherit; padding: 10px; border: 1.5px solid var(--line); border-radius: 10px; background: var(--canvas); color: var(--text); }
.customer-msg .copy { margin-top: 8px; }
.order-pay { display: flex; gap: 8px; margin: 8px 0 0; padding: 0; border: 0; background: none; }
.order-pay input { flex: 1; }
.order-pay button { width: auto; margin: 0; padding: 9px 14px; }
.due { color: var(--bad); }
.order-form .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }
.order-form .landed { color: var(--muted); font-size: .9rem; }
.to-order { background: transparent; color: var(--ink, var(--text)); border: 1.5px solid var(--line); }
#to-agent textarea { width: 100%; min-height: 140px; font: inherit; padding: 10px; border: 1.5px solid var(--line); border-radius: 10px; background: var(--canvas); color: var(--text); white-space: pre-wrap; }
#to-agent .row-actions { display: flex; gap: 8px; margin-top: 10px; align-items: stretch; }
#to-agent button { margin: 0; min-height: 48px; }
#to-agent .row-actions > form { display: flex; }
#to-agent .row-actions > * { flex: 1; }
#to-agent form { padding: 0; border: 0; margin: 0; background: none; }
.empty { text-align: center; padding: 40px 20px; color: var(--muted); }
.empty .icon { width: 40px; height: 40px; color: var(--saffron); }

/* تنظیمات */
.inline-form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; align-items: end; padding: 0; border: 0; background: none; margin: 8px 0 0; }
.inline-form label { margin: 0 0 4px; }
.inline-form button { margin: 0; width: auto; padding: 11px 18px; }
.radio { display: flex; gap: 16px; margin: 4px 0; color: var(--text); }
.radio label { display: flex; gap: 6px; align-items: center; margin: 0; color: var(--text); font-size: 1rem; font-weight: 400; }
.radio input { width: auto; }
.check { display: flex; gap: 8px; align-items: center; margin: 12px 0 0; color: var(--text); font-size: 1rem; font-weight: 400; }
.check input { width: auto; margin: 0; }
.tiers { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.tiers label { margin: 8px 0 4px; }
.rate-form { display: flex; gap: 8px; padding: 0; border: 0; margin: 8px 0 0; background: none; }
.rate-form input { flex: 1; }
.rate-form button { width: auto; margin: 0; padding: 11px 18px; }
.rate-compare { width: 100%; margin: 10px 0 0; border-collapse: collapse; background: var(--accent-soft); border-radius: 10px; overflow: hidden; caption-side: bottom; font-variant-numeric: tabular-nums; }
.rate-compare th, .rate-compare td { padding: 5px 10px; text-align: start; font-size: .9rem; }
.rate-compare td { font-weight: 700; }
.rate-compare tbody th { font-weight: 400; color: var(--muted); }
.rate-compare thead th { font-size: .82rem; vertical-align: bottom; }
.rate-compare small { display: block; color: var(--muted); font-weight: 400; font-size: .75rem; }
.rate-compare tr.sale td { color: var(--accent); }
.rate-compare caption { text-align: start; color: var(--muted); font-size: .8rem; padding-top: 6px; }
.market-form { padding: 0; border: 0; margin: 4px 0 0; background: none; }
.market-form button { width: auto; margin: 0; padding: 6px 12px; font-size: .85rem; background: none; color: var(--accent); border: 1px solid var(--line); }
#rates .muted { color: var(--muted); font-size: .85rem; margin: 4px 0; }
.qr { width: 200px; margin: 12px auto 4px; padding: 10px; background: #fff; border-radius: 10px; }
.qr svg { display: block; width: 100%; height: auto; }
.addr { text-align: center; font-weight: 700; font-size: 1.1rem; margin: 4px 0 12px; }
@media (max-width: 520px) {
  .search { grid-template-columns: 1fr 1fr; }
  .search input { grid-column: 1 / -1; }
  .product { grid-template-columns: 1fr; gap: 10px; }
}
`;

/** صفحه‌ی اصلی: قیمت لیر و دسته، و جواب. بقیه زیر «بیشتر». */
function renderMain(state: PageState, options: string): string {
  const v = state.values;
  const more = Boolean(
    v.weightKg || v.volumeMl || v.marginPercent || v.marginFixedToman || v.shippingFeeToman,
  );
  return `${renderBackupBanner(state.backup)}${renderRateBanner(state)}
${state.note ? `<p class="card note-card">${escapeHtml(state.note)}</p>` : ""}
<div class="workspace">
<div class="col-input">
<form id="price-form" method="post" action="/">
  <label for="sourcePrice">قیمت (لیر)</label>
  <input id="sourcePrice" name="sourcePrice" inputmode="decimal" required${state.listing ? "" : " autofocus"} autocomplete="off" value="${escapeHtml(v.sourcePrice)}" placeholder="قیمت سبد خرید">

  <label for="categoryId">دسته</label>
  <select id="categoryId" name="categoryId">${v.categoryId ? "" : `<option value="" selected disabled>دسته را انتخاب کن</option>`}${options}</select>

  <label class="check"><input type="checkbox" id="discounted" name="discounted"${v.discounted ? " checked" : ""}> تخفیف خورده (سود بیشتر)</label>

  <details${more ? " open" : ""}>
    <summary>بیشتر: وزن، کرایه، قبل از تخفیف، سود دلخواه</summary>
    <label for="originalPrice">قیمت قبل از تخفیف (لیر)</label>
    <input id="originalPrice" name="originalPrice" inputmode="decimal" value="${escapeHtml(v.originalPrice)}" placeholder="قیمت خط‌خورده؛ برای «قیمت قبل» در پست">
    <label for="weightKg">وزن (کیلو)</label>
    <input id="weightKg" name="weightKg" inputmode="decimal" value="${escapeHtml(v.weightKg)}" placeholder="خالی = وزن معمول دسته">
    <label for="shippingFeeToman">کرایه‌ای که واسطه گفته (تومان)</label>
    <input id="shippingFeeToman" name="shippingFeeToman" inputmode="numeric" value="${escapeHtml(v.shippingFeeToman)}" placeholder="خالی = طبق تعرفه‌ی دسته">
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
    <label for="bestSizes">سایز پرفروش</label>
    <input id="bestSizes" name="bestSizes" value="${escapeHtml(v.bestSizes)}" placeholder="مثلاً L، XL">
    <input type="hidden" name="productId" value="${escapeHtml(v.productId)}">
    ${v.flash ? `<input type="hidden" name="flash" value="1">` : ""}
    ${v.similar ? `<input type="hidden" name="similar" value="${escapeHtml(v.similar)}">` : ""}
    ${v.source ? `<input type="hidden" name="source" value="${escapeHtml(v.source)}">` : ""}
    ${v.facts ? `<input type="hidden" name="facts" value="${escapeHtml(v.facts)}">` : ""}
    ${v.brand ? `<input type="hidden" name="brand" value="${escapeHtml(v.brand)}">` : ""}
    ${v.images ? `<input type="hidden" name="images" value="${escapeHtml(v.images)}">` : ""}
    <div class="save-actions">
      <button id="save-product" type="submit" formaction="/products">${v.productId ? "ذخیره‌ی تغییرات" : "ذخیره در کالاها"}</button>
      <button id="make-story" class="to-story" type="submit" formaction="/story" formtarget="_blank">ساخت استوری</button>
      <button id="make-order" class="to-order" type="submit" formaction="/orders/new">ثبت سفارش</button>
    </div>
  </div>

  <button id="price-submit" type="submit">حساب کن</button>
</form>
<div id="rates">${state.rates.map((r) => renderRateStatus(r, state.marketError)).join("")}</div>
</div>
<div id="results" aria-live="polite">${renderResults(state)}</div>
${renderSide(state)}
</div>`;
}

/**
 * ستون چپ: «درباره‌ی این کالا»، «کالای مشابه» و «حراج» در سه زبانه، تا بخش قیمت شلوغ نشود.
 * بدون JavaScript زبانه‌ها پنهان‌اند و همه‌ی بخش‌ها زیر هم دیده می‌شوند.
 */
function renderSide(state: PageState): string {
  const tabs: { id: string; label: string; body: string }[] = [];
  if (state.insights?.length) tabs.push({ id: "insights", label: "درباره‌ی این کالا", body: renderInsights(state.insights) });
  if (!state.listing && state.similar) {
    tabs.push({ id: "similar", label: `کالای مشابه${state.similar.length ? ` (${tomanFormat.format(state.similar.length)})` : ""}`, body: renderSimilar(state) });
  }
  if (!state.listing) tabs.push({ id: "iran", label: "قیمت در ایران", body: renderIranSearch(state) });
  const sale = state.listing ? `${renderSimilar(state)}${renderFind(state)}` : renderFind(state);
  tabs.push({ id: "sale", label: `حراج${state.listing && state.similar?.length ? ` (${tomanFormat.format(state.similar.length)})` : ""}`, body: sale });
  const first = state.listing ? "sale" : tabs[0]!.id;
  return `<aside class="side" aria-label="درباره‌ی کالا، کالای مشابه و حراج">
<div class="side-tabs" role="tablist">${tabs
    .map((t) => `<button type="button" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${t.id === first}">${t.label}</button>`)
    .join("")}</div>
<div class="side-body">${tabs
    .map((t) => `<div class="side-panel" role="tabpanel" id="panel-${t.id}" aria-labelledby="tab-${t.id}">${t.body}</div>`)
    .join("")}</div>
</aside>`;
}

/** زبانه‌ی «قیمت در ایران»: جست‌وجوی همین کالا در ترب. */
function renderIranSearch(state: PageState): string {
  const v = state.values;
  const categoryName = state.categories.find((c) => c.id === v.categoryId)?.name ?? "";
  const q = v.title || v.brand ? iranQuery({ brand: v.brand, title: v.title, categoryName }) : "";
  return `<section class="card iran" aria-labelledby="iran-h">
<h2 id="iran-h">همین کالا در فروشگاه‌های ایران</h2>
<p class="muted">از ترب و ایمالز (صدها فروشگاه، با دیجی‌کالا)، شیک‌پوش و ترکیه‌کالا. فقط کالاهای همین برند حساب می‌شوند؛ کالای ایرانی و بی‌برند جدا و بی‌تیک است. تیک هر کدام را خودت می‌توانی عوض کنی.</p>
<form class="iran-form" method="get" action="/iran" target="_blank">
  <input type="hidden" name="brand" value="${escapeHtml(v.brand)}">
  <input type="hidden" name="link" value="${escapeHtml(v.link)}">
  <input name="q" required maxlength="120" value="${escapeHtml(q)}" placeholder="برند و مدل، مثلاً U.S. Polo Assn. BELO 5PR" aria-label="چه چیزی جست‌وجو شود">
  <button type="submit">جست‌وجو</button>
</form>
<div id="iran-summary" aria-live="polite"></div>
<div id="iran-results"></div>
</section>`;
}

/**
 * فهرست نتیجه‌های ترب (بدون JavaScript هم در برگه‌ی تازه دیده می‌شود).
 * کالاهای همین برند بالا؛ بقیه (برند دیگر یا ایرانی بی‌برند) در جعبه‌ی بسته، بی‌تیک.
 * تیک پیش‌فرض: همین مدل؛ اگر همین مدل نیست، کالاهای همین برند و همین نوع (مثلاً سویشرت).
 */
export function renderIranOffers(offers: IranOffer[], error?: string, failed: string[] = [], blocked: string[] = [], pending: string[] = []): string {
  if (error) return `<p class="error" role="alert">${escapeHtml(error)}</p>`;
  const done = IRAN_SOURCE_NAMES.filter((x) => !failed.includes(x) && !blocked.includes(x) && !pending.includes(x));
  const where = `<p class="iran-where">جست‌وجو در ${done.join("، ") || "هیچ سایتی"}${
    pending.length ? `<span class="muted">؛ در حال جست‌وجو در ${escapeHtml(pending.join("، "))}…</span>` : ""
  }${
    failed.length ? `<span class="up">؛ ${escapeHtml(failed.join("، "))} جواب نداد</span>` : ""
  }${
    blocked.length ? `<span class="up">؛ ${escapeHtml(blocked.join("، "))} جلوی جست‌وجوی پشت‌سرهم را گرفته، نیم ساعت دیگر دوباره امتحان می‌شود</span>` : ""
  }.</p>`;
  if (!offers.length && pending.length) return where;
  if (!offers.length) return `${where}<p class="muted">چیزی پیدا نشد. کلمه‌ها را کم‌تر یا ساده‌تر کن، مثلاً فقط برند و کد مدل.</p>`;
  const anyModel = offers.some((o) => o.sameModel);
  const item = (o: IranOffer, checked: boolean) => `<li>
  <label class="iran-pick"><input type="checkbox" data-price="${o.price}"${checked ? " checked" : ""}> <span class="sr-only">همین کالاست</span></label>
  ${o.image ? `<img src="${escapeHtml(o.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="iran-noimg"></span>`}
  <div class="iran-main">
    <a href="${escapeHtml(o.link)}" target="_blank" rel="noopener noreferrer" dir="auto">${escapeHtml(o.name)}</a>
    <span class="iran-shop">${escapeHtml(o.shop)}${o.shop !== o.source ? ` <small>(از ${escapeHtml(o.source)})</small>` : ""}${o.exact ? ` <em>همین کالا</em>` : o.sameModel ? ` <em>همین مدل</em>` : ""}</span>
  </div>
  <b class="iran-price">${tomanFormat.format(o.price)}</b>
</li>`;
  const mine = offers
    .filter((o) => o.sameBrand || o.sameModel)
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        Number(b.sameModel) - Number(a.sameModel) ||
        Number(b.sameKind) - Number(a.sameKind) ||
        a.price - b.price,
    );
  const rest = offers.filter((o) => !o.sameBrand && !o.sameModel);
  const top = mine.length
    ? `<ul class="iran-list">${mine.map((o) => item(o, anyModel ? o.sameModel : o.sameKind)).join("")}</ul>`
    : `<p class="muted">از همین برند چیزی پیدا نشد. اسم برند را فارسی یا لاتین امتحان کن، یا کد مدل را بنویس.</p>`;
  const others = rest.length
    ? `<details class="iran-rest"><summary>${tomanFormat.format(rest.length)} کالای دیگر (برند دیگر یا بی‌برند)</summary><ul class="iran-list">${rest.map((o) => item(o, false)).join("")}</ul></details>`
    : "";
  return where + top + others;
}


const iranScript = `
(() => {
  const form = document.querySelector(".iran-form");
  if (!form) return;
  const list = document.getElementById("iran-results");
  const summary = document.getElementById("iran-summary");
  const fa = new Intl.NumberFormat("fa-IR");
  const SOURCES = ${JSON.stringify(IRAN_SOURCE_NAMES)};
  const money = (n) => fa.format(n) + " تومان";
  // همان حساب تست‌شده‌ی هسته (iran-market.ts)، نه یک نسخه‌ی دوم.
  const summarize = ${summarize.toString()};
  const gain = (p) => p < 0 ? '<b class="up">ضرر ' + money(-p) + '</b>' : 'سودت <b>' + money(p) + '</b>';
  function mine() {
    const r = document.querySelector("#results .route[data-landed]:not([data-landed=''])");
    return r ? { landed: Number(r.dataset.landed), sale: Number(r.dataset.sale) } : null;
  }
  function update() {
    const prices = [...list.querySelectorAll("input[data-price]:checked")].map((c) => Number(c.dataset.price));
    if (!list.querySelector("input[data-price]")) { summary.innerHTML = ""; return; }
    if (!prices.length) { summary.innerHTML = '<p class="muted">همین مدل یا همین نوع کالا از این برند پیدا نشد. از فهرست پایین، کالاهایی را که شبیه‌اند تیک بزن.</p>'; return; }
    const m = mine();
    const sum = summarize(prices, m ? m.landed : 0);
    const low = sum.lowest, mid = sum.median;
    let you = "";
    if (m) {
      const d = low - m.sale;
      you = '<p>قیمت فروش تو <b>' + money(m.sale) + '</b>؛ ' + (d > 0 ? fa.format(d) + ' تومان ارزان‌تر از ارزان‌ترین.' : d < 0 ? '<b class="up">' + fa.format(-d) + ' تومان گران‌تر از ارزان‌ترین.</b>' : 'هم‌قیمت ارزان‌ترین.') + '</p>' +
        '<p>اگر به قیمت ارزان‌ترین بفروشی، ' + gain(sum.profitAtLowest) + (mid !== low ? '؛ به قیمت وسط، ' + gain(sum.profitAtMedian) : '') + '.</p>';
    } else {
      you = '<p class="muted">اول قیمت کالا را حساب کن تا سودت با این قیمت‌ها را بگویم.</p>';
    }
    summary.innerHTML = '<div class="iran-sum"><p>' + fa.format(prices.length) + ' کالای تیک‌خورده: ارزان‌ترین <b>' + money(low) + '</b>' + (prices.length > 1 ? '، وسط <b>' + money(mid) + '</b>' : '') + '</p>' + you + '</div>';
  }
  let seq = 0;
  async function search() {
    const q = form.q.value.trim();
    if (!q) return;
    const n = ++seq;
    summary.innerHTML = '<p class="muted">در حال جست‌وجو…</p>';
    list.innerHTML = "";
    const base = "/iran?part=1&q=" + encodeURIComponent(q) + "&brand=" + encodeURIComponent(form.brand ? form.brand.value : "") + "&link=" + encodeURIComponent(form.link ? form.link.value : "");
    // هر سایت جدا؛ هر جوابی که کامل‌تر از قبلی است (سایت‌های در راه کمتر) جایش را می‌گیرد.
    let shown = Infinity, errors = 0;
    await Promise.all(SOURCES.map(async (src) => {
      try {
        const res = await fetch(base + "&source=" + encodeURIComponent(src));
        const html = await res.text();
        const pending = Number(res.headers.get("x-iran-pending") ?? 0);
        if (n !== seq || pending >= shown) return;
        shown = pending;
        list.innerHTML = html;
        update();
      } catch {
        if (n === seq && ++errors === SOURCES.length) { list.innerHTML = '<p class="error">به استودیو وصل نشد.</p>'; summary.innerHTML = ""; }
      }
    }));
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); search(); });
  list.addEventListener("change", update);
  new MutationObserver(update).observe(document.getElementById("results"), { childList: true });
  // جست‌وجو همان موقع باز شدن صفحه شروع می‌شود تا وقتی زبانه را باز می‌کنی جواب‌ها آماده باشند.
  if (form.q.value.trim()) search();
})();
`;

const VERDICT_CHIP: Record<SimilarOffer["verdict"]["level"], string> = {
  good: "ارزش سفارش دارد",
  ok: "قابل فروش",
  check: "اول چک کن",
  bad: "نمی‌صرفد",
};

/** «پیدا کردن حراج»: جست‌وجوی برند و دسته در Trendyol، در برگه‌ی تازه. */
function renderFind(state: Pick<PageState, "find" | "categories">): string {
  const f = state.find ?? { brand: "", categoryId: "", gender: "", minOff: 0 };
  const cats = state.categories
    .map((c) => `<option value="${escapeHtml(c.id)}"${c.id === f.categoryId ? " selected" : ""}>${escapeHtml(c.name)}</option>`)
    .join("");
  const genders = [["", "فرقی ندارد"], ["kadin", "زنانه"], ["erkek", "مردانه"]]
    .map(([id, name]) => `<option value="${id}"${id === f.gender ? " selected" : ""}>${name}</option>`)
    .join("");
  return `<section class="card find" id="find" aria-labelledby="find-h">
<h2 id="find-h">پیدا کردن حراج</h2>
<p class="muted">برند، دسته و حداقل آف را انتخاب کن (مثلاً U.S. Polo، کفش، ۷۰٪). جست‌وجوی Trendyol در برگه‌ی تازه باز می‌شود؛ آنجا دکمه‌ی افزونه را بزن تا فقط همین‌ها، با قیمت فروش و سود تو، این‌جا بیایند.</p>
${f.error ? `<p class="error" role="alert">${escapeHtml(f.error)}</p>` : ""}
<form class="find-form" method="get" action="/find"${state.find ? "" : ` target="_blank"`}>
  <label>برند<input name="brand" required maxlength="60" value="${escapeHtml(f.brand)}" placeholder="مثلاً Calvin Klein"></label>
  <label>دسته<select name="categoryId"><option value="">همه</option>${cats}</select></label>
  <label>برای<select name="gender">${genders}</select></label>
  <label>حداقل آف<select name="minOff">${MIN_OFF_CHOICES.map((n) => `<option value="${n}"${n === (f.minOff ?? 0) ? " selected" : ""}>${n ? `${tomanFormat.format(n)}٪` : "همه"}</option>`).join("")}</select></label>
  <button type="submit">جست‌وجو در Trendyol</button>
</form>
</section>`;
}

const INSIGHT_ICON: Record<Insight["topic"], string> = {
  discount: "🏷️",
  seller: "🏪",
  demand: "🔥",
  age: "🕒",
  size: "📏",
  color: "🎨",
  complaints: "⚠️",
  stock: "⏳",
  cheaper: "💡",
};

/** «درباره‌ی این کالا»: فروشنده، تقاضا، تازگی، سایز، موجودی و برند مشابه ارزان‌تر. */
function renderInsights(list: Insight[] | undefined): string {
  if (!list?.length) return "";
  const items = list
    .map(
      (x) => `<li class="insight insight-${x.tone}">
  <span class="insight-icon" aria-hidden="true">${INSIGHT_ICON[x.topic]}</span>
  <div><p class="insight-title">${escapeHtml(x.title)}</p>${x.detail ? `<p class="insight-detail">${escapeHtml(x.detail)}</p>` : ""}${
    x.link ? `<a href="${escapeHtml(x.link)}" target="_blank" rel="noopener noreferrer">دیدن در Trendyol</a>` : ""
  }</div>
</li>`,
    )
    .join("");
  return `<section class="card insights" aria-labelledby="insights-h">
<h2 id="insights-h">درباره‌ی این کالا</h2>
<ul class="insight-list">${items}</ul>
</section>`;
}

const MIN_OFF_CHOICES = [0, 20, 30, 40, 50, 60, 70];

/** برند و عنوان؛ عنوان کارت‌های جست‌وجو خودش با برند شروع می‌شود و نباید دو بار بیاید. */
function productName(brand: string | undefined, title: string): string {
  const b = (brand ?? "").trim();
  if (!b || title.toLocaleLowerCase("tr").startsWith(b.toLocaleLowerCase("tr"))) return title.trim();
  return `${b} ${title}`.trim();
}

/**
 * کالاهای یک صفحه‌ی Trendyol (کالاهای مشابه زیر صفحه‌ی کالا، یا نتیجه‌ی جست‌وجو و حراج)،
 * با قیمت فروش و سود تو، مرتب از بهترین. فیلترها در خود صفحه کار می‌کنند؛ بدون JavaScript همه دیده می‌شوند.
 */
function renderSimilar(state: Pick<PageState, "similar" | "categories" | "listing">): string {
  const list = state.similar;
  if (!list) return "";
  const heading = state.listing ? "بهترین حراج‌های این صفحه" : "کالاهای مشابه همین صفحه";
  if (list.length === 0) {
    const hint = state.listing
      ? "کالایی که بشود حسابش کرد در این صفحه خوانده نشد. اگر صفحه هنوز بار نشده بود، کمی صبر کن و دوباره دکمه‌ی افزونه را بزن."
      : "کالای مشابهی که بشود حسابش کرد در این صفحه نبود. صفحه را تا پایین اسکرول کن تا Trendyol پیشنهادها را بار کند، بعد دوباره دکمه‌ی افزونه را بزن.";
    return `<section class="card similar" aria-labelledby="similar-h"><h2 id="similar-h">${heading}</h2>
<p class="muted">${hint}</p></section>`;
  }
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  const worth = list.filter((x) => x.verdict.level === "good").length;
  const brandKey = (b: string | undefined) => (b ?? "").trim().toLocaleLowerCase("tr");
  const rows = list
    .map((x) => {
      const name = productName(x.brand, x.title);
      const fields: Record<string, string> = { link: x.link, sourcePrice: x.sourcePrice, categoryId: x.categoryId, title: name };
      if (x.originalPrice) fields.originalPrice = x.originalPrice;
      if (x.discounted) fields.discounted = "on";
      const full = new URLSearchParams(fields);
      const hidden = Object.entries(fields)
        .map(([k, val]) => `<input type="hidden" name="${k}" value="${escapeHtml(val)}">`)
        .join("");
      const facts = [
        `${decimalFormat.format(Number(x.sourcePrice))} لیر`,
        names.get(x.categoryId) ?? x.categoryId,
        x.rating ? `امتیاز ${decimalFormat.format(Number(x.rating))}${x.reviews ? ` از ${tomanFormat.format(x.reviews)} نظر` : ""}` : "",
        x.lowStock ? "موجودی کم" : "",
      ].filter(Boolean);
      return `<li class="similar-row verdict-${x.verdict.level}" data-brand="${escapeHtml(brandKey(x.brand))}" data-cat="${escapeHtml(x.categoryId)}" data-off="${x.percentOff}" data-level="${x.verdict.level}">
  ${x.image ? categoryBadge(x.categoryId, x.image) : categoryBadge(x.categoryId)}
  <div class="similar-main">
    <a class="similar-name" href="${escapeHtml(x.link)}" target="_blank" rel="noopener noreferrer" dir="auto">${escapeHtml(name || "کالای Trendyol")}</a>
    <p class="similar-facts">${facts.map((f) => `<span>${escapeHtml(f)}</span>`).join("")}</p>
    <p class="similar-why">${escapeHtml(x.verdict.reasons[0] ?? x.verdict.title)}</p>
  </div>
  <div class="similar-nums">
    <span class="similar-chip">${VERDICT_CHIP[x.verdict.level]}${x.percentOff >= 5 ? `، ${tomanFormat.format(x.percentOff)}٪ آف` : ""}</span>
    <span class="similar-sale">${x.salePrice === null ? "منتظر استعلام کرایه" : `فروش ${tomanFormat.format(x.salePrice)}`}</span>
    ${x.profit === null ? "" : `<span class="similar-profit">سود تو ${tomanFormat.format(x.profit)}</span>`}
    ${x.market?.salePrice != null ? `<span class="similar-market">لیر بازار: فروش ${tomanFormat.format(x.market.salePrice)}، سود ${tomanFormat.format(x.market.profit!)}</span>` : ""}
    <span class="similar-actions">
      <a class="similar-open" href="/?${escapeHtml(full.toString())}" target="_blank" rel="noopener">قیمت‌گذاری کامل</a>
      <form method="post" action="/products" target="_blank">${hidden}<button class="link-button" type="submit">ذخیره در کالاها</button></form>
    </span>
  </div>
</li>`;
    })
    .join("");
  return `<section class="card similar" aria-labelledby="similar-h">
<h2 id="similar-h">${heading}</h2>
<p class="muted">${tomanFormat.format(list.length)} کالا ${state.listing ? "از همین صفحه‌ی Trendyol" : "از پیشنهادهای Trendyol"}، با قیمت فروش و سود تو حساب شد${worth ? `؛ ${tomanFormat.format(worth)} تا ارزش سفارش و پست حراج دارند` : ""}. بهترین‌ها اول آمده‌اند. تخفیف ۲۰٪ به بالا خودش «تخفیف خورده» حساب شده.</p>
${list.length > 1 ? renderSimilarFilters(list, names, state.listing) : ""}
<ol class="similar-list">${rows}</ol>
<p class="similar-empty muted" hidden>هیچ کالایی با این شرط‌ها نیست. یکی از شرط‌ها را بردار.</p>
</section>`;
}

/** نوار فیلتر فهرست؛ پیش‌فرض برند و دسته از متن جست‌وجوی همان صفحه. */
function renderSimilarFilters(
  list: SimilarOffer[],
  names: Map<string, string>,
  listing: PageState["listing"],
): string {
  const query = (listing?.query ?? "").toLocaleLowerCase("tr");
  const count = <T,>(keys: T[]) => {
    const m = new Map<T, number>();
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const brands = count(list.filter((x) => x.brand).map((x) => x.brand!.trim()));
  const brandLabels = new Map<string, string>();
  for (const [b] of brands) {
    const key = b.toLocaleLowerCase("tr");
    if (!brandLabels.has(key)) brandLabels.set(key, b);
  }
  // برندی که در متن جست‌وجو آمده؛ آگهی و کالای برندهای دیگر با آن کنار می‌روند.
  // برندی که در فرم «پیدا کردن حراج» نوشتی، وگرنه برندی که در متن جست‌وجو آمده؛ آگهی و کالای برندهای دیگر کنار می‌روند.
  const wanted = (listing?.brand ?? "").toLocaleLowerCase("tr");
  const pickedBrand =
    (wanted && [...brandLabels.keys()].find((k) => k === wanted || k.replace(/[^\p{L}\p{N}]/gu, "") === wanted.replace(/[^\p{L}\p{N}]/gu, ""))) ||
    ([...brandLabels.keys()].filter((k) => query.includes(k)).sort((a, b) => b.length - a.length)[0] ?? "");
  const pickedOff = String(MIN_OFF_CHOICES.includes(listing?.minOff ?? 0) ? (listing?.minOff ?? 0) : 0);
  const cats = count(list.map((x) => x.categoryId));
  const pickedCat = cats.some(([c]) => c === listing?.categoryId) ? listing!.categoryId! : "";
  const option = (value: string, label: string, picked: string) =>
    `<option value="${escapeHtml(value)}"${value === picked ? " selected" : ""}>${escapeHtml(label)}</option>`;
  return `<div class="similar-filters" role="group" aria-label="فیلتر فهرست">
  <label>برند<select data-filter="brand">${option("", "همه", pickedBrand)}${[...brandLabels].map(([k, label]) => option(k, label, pickedBrand)).join("")}</select></label>
  <label>دسته<select data-filter="cat">${option("", "همه", pickedCat)}${cats.map(([c]) => option(c, names.get(c) ?? c, pickedCat)).join("")}</select></label>
  <label>حداقل آف<select data-filter="off">${MIN_OFF_CHOICES.map((n) => option(String(n), n ? `${tomanFormat.format(n)}٪` : "همه", pickedOff)).join("")}</select></label>
  <label class="check"><input type="checkbox" data-filter="hide-bad" checked> پنهان کردن «نمی‌صرفد»</label>
  <output class="similar-count" aria-live="polite"></output>
</div>`;
}

// فیلتر فهرست کالاها، در خود صفحه. بدون JavaScript نوار پنهان است و همه‌ی ردیف‌ها دیده می‌شوند.
const similarFilterScript = `
(() => {
  const box = document.querySelector(".similar-filters");
  if (!box) return;
  const rows = [...document.querySelectorAll(".similar-row")];
  const out = box.querySelector(".similar-count");
  const empty = document.querySelector(".similar-empty");
  const fa = new Intl.NumberFormat("fa-IR");
  const get = (name) => box.querySelector('[data-filter="' + name + '"]');
  function apply() {
    const brand = get("brand").value, cat = get("cat").value, off = Number(get("off").value), hideBad = get("hide-bad").checked;
    let shown = 0;
    for (const r of rows) {
      const ok = (!brand || r.dataset.brand === brand) && (!cat || r.dataset.cat === cat)
        && Number(r.dataset.off) >= off && !(hideBad && r.dataset.level === "bad");
      r.hidden = !ok;
      if (ok) shown++;
    }
    out.textContent = fa.format(shown) + " کالا از " + fa.format(rows.length) + " با شرط‌های تو";
    empty.hidden = shown > 0;
  }
  box.addEventListener("change", apply);
  apply();
})();
`;

/** نتیجه‌ی قیمت‌گذاری (یا خطا)؛ در حالت سریع جداگانه هم فرستاده می‌شود. */
export function renderResults(state: Pick<PageState, "routes" | "error" | "settings">): string {
  if (state.error) return `<p class="card error">${escapeHtml(state.error)}</p>`;
  const routes = state.routes ?? [];
  // دکمه‌ی پررنگ ساخت استوری همین زیر قیمت؛ بیرون از فرم است و با form="price-form" همان مقدارها را می‌فرستد.
  const cta = routes.some((r) => r.sale)
    ? `<button type="submit" form="price-form" formaction="/story" formtarget="_blank" class="to-story story-cta">${svgIcon("spark")}<span>ساخت استوری، پست و کپشن این کالا</span></button>`
    : "";
  return cta + routes.map((r) => renderRoute(r, state.settings)).join("");
}

// حالت سریع: جواب هم‌زمان با تایپ، و یادآوری آخرین دسته روی همین دستگاه.
// بدون JavaScript، فرم با دکمه‌ی «حساب کن» کار می‌کند.
// زبانه‌های ستون چپ؛ کلید چپ و راست هم کار می‌کند (صفحه راست‌به‌چپ است).
const sideTabsScript = `
(() => {
  const tabs = [...document.querySelectorAll(".side [role=tab]")];
  if (!tabs.length) return;
  const show = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = tabs[(i + d + tabs.length) % tabs.length];
      show(next);
      next.focus();
    });
  });
  show(tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0]);
})();
`;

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
    if (e.submitter && (e.submitter.id === "save-product" || e.submitter.classList.contains("to-story"))) return; // ذخیره و استوری، فرم واقعی می‌فرستد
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

/** ساعت گرفتن نرخ بازار به وقت تهران؛ اگر امروز نیست، تاریخ هم. */
function marketTime(iso: string): string {
  const d = new Date(iso);
  const opts = { timeZone: "Asia/Tehran" } as const;
  const day = d.toLocaleDateString("fa-IR", opts);
  const time = d.toLocaleTimeString("fa-IR", { ...opts, hour: "2-digit", minute: "2-digit" });
  return day === new Date().toLocaleDateString("fa-IR", opts) ? `ساعت ${time}` : `${day} ساعت ${time}`;
}

function renderRateStatus(s: RateStatusView, marketError?: string): string {
  const current = s.latest
    ? `${tomanFormat.format(s.latest.toman)} تومان، ${formatDate(s.latest.date)}`
    : "هنوز نرخی ثبت نشده";
  const m = s.market;
  const gap = m && s.latest
    ? m.gapPercent === 0
      ? "هم‌اندازه‌ی بازار"
      : `${tomanFormat.format(Math.abs(m.gapPercent))}٪ ${m.gapPercent > 0 ? "بالاتر" : "پایین‌تر"} از بازار`
    : "";
  const market = `<div class="row"><span>لیر بازار (tgju)</span><span>${
    m ? `${tomanFormat.format(m.toman)} تومان، ${marketTime(m.fetchedAt)}` : "هنوز گرفته نشده"
  }</span></div>
  ${gap ? `<div class="row"><span>نرخ واسطه</span><span>${gap}</span></div>` : ""}
  ${marketError ? `<p class="muted">آخرین بار نشد: ${escapeHtml(marketError)}</p>` : ""}
  <form class="market-form" method="post" action="/market-rate"><button type="submit">به‌روز کردن نرخ بازار</button></form>`;
  const warn = s.warning ? `<p class="warn">${escapeHtml(s.warning.message)}</p>` : "";
  const history = s.history
    .map((r) => `<div class="row"><span>${formatDate(r.date)}</span><span>${tomanFormat.format(r.toman)}</span></div>`)
    .join("");
  return `<section class="card">
  <h2>نرخ لیر: ${escapeHtml(s.routeName)}</h2>
  ${warn}
  <div class="row"><span>آخرین نرخ واسطه</span><span>${current}</span></div>
  ${market}
  <form class="rate-form" method="post" action="/rate">
    <input type="hidden" name="routeId" value="${escapeHtml(s.routeId)}">
    <input name="toman" inputmode="numeric" required placeholder="نرخ تازه‌ی واسطه (تومان)" aria-label="نرخ تازه‌ی واسطه">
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
  ${renderWeightSuggestions(state.weightSuggestions)}
</section>`;
}

/** پیشنهاد وزن پیش‌فرض دسته‌ها از میانگین وزن‌های واقعی؛ فقط با تأیید کاربر جایگزین می‌شود. */
function renderWeightSuggestions(list: WeightSuggestion[] | undefined): string {
  if (!list?.length) return "";
  const kg = (g: number) => `${decimalFormat.format(g / 1000)} کیلو`;
  return `<div class="weight-suggest">
    <h3>پیشنهاد وزن دسته‌ها</h3>
    <p class="note">از روی وزن‌هایی که خودت برای کالاها نوشته‌ای. تا تأیید نکنی، چیزی عوض نمی‌شود.</p>
    ${list
      .map(
        (s) => `<form class="inline-form" method="post" action="/category-weight">
      <input type="hidden" name="categoryId" value="${escapeHtml(s.categoryId)}">
      <span><b>${escapeHtml(s.categoryName)}</b>: الان ${s.currentGrams === null ? "وزن ندارد" : kg(s.currentGrams)}، میانگین ${tomanFormat.format(s.samples)} کالا ${kg(s.averageGrams)}</span>
      <button type="submit">بگذار ${kg(s.averageGrams)}</button>
    </form>`,
      )
      .join("")}
  </div>`;
}

const QUOTE_DATE = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long" });

/** یک استعلام با نتیجه: ✓ یا «انحراف از فرمول» با مقدار و جهت. */
function renderQuoteLine(q: QuoteView, withTitle: boolean): string {
  const money = (n: number) => `${tomanFormat.format(n)} تومان`;
  const result =
    q.status === "ok"
      ? `<b class="ok">✓ با فرمول جور است</b>`
      : q.status === "off"
        ? `<b class="due">انحراف از فرمول: ${money(Math.abs(q.gap!))} ${q.gap! > 0 ? "بیشتر" : "کمتر"} از حساب استودیو (${money(q.expected!)})</b>`
        : `<span class="muted">با فرمول حساب نشد</span>`;
  return `<div class="row quote-line"><span>${withTitle ? `<b>${escapeHtml(q.productTitle)}</b>، ` : ""}${QUOTE_DATE.format(new Date(q.day + "T12:00:00Z"))}: واسطه گفت ${money(q.amount)}${q.shippingFee !== null ? ` (کرایه ${money(q.shippingFee)})` : ""}</span><span>${result}
    <form class="quote-del" method="post" action="/quotes/delete" onsubmit="return confirm('این استعلام حذف شود؟')"><input type="hidden" name="id" value="${q.id}"><button type="submit" aria-label="حذف استعلام">×</button></form></span></div>`;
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
  const marketLine = (m: MarketPrice | undefined) =>
    m && m.salePrice !== null
      ? `<div class="row market-line"><span>با لیر بازار (${tomanFormat.format(m.rate)})</span><span>فروش ${money(m.salePrice)}، سود ${money(m.profit)}</span></div>`
      : "";
  const cards = p.list
    .map((item) => {
      const title = item.title || "بی‌نام";
      const many = item.saved.length > 1;
      const hue = CATEGORY_LOOK[item.categoryId]?.hue ?? "--muted";
      return `<section class="card product" id="p-${item.id}" style="--hue: var(${hue})">
  ${categoryBadge(item.categoryId)}
  <div>
  <h2>${/^https?:\/\//i.test(item.link) ? `<a href="${escapeHtml(item.link)}" target="_blank" rel="noreferrer">${escapeHtml(title)}</a>` : escapeHtml(title)}</h2>
  <ul class="chips">
    <li class="cat">${escapeHtml(names.get(item.categoryId) ?? item.categoryId)}</li>
    <li>${savedAtFormat.format(new Date(item.savedAt))}</li>
    ${item.note ? `<li>${escapeHtml(item.note)}</li>` : ""}
    ${item.bestSizes ? `<li>سایز پرفروش: ${escapeHtml(item.bestSizes)}</li>` : ""}
  </ul>
  ${item.saved.map((s) => line(s, item.today.find((t) => t.routeId === s.routeId), many) + marketLine(item.todayMarket.find((t) => t.routeId === s.routeId))).join("")}
  ${(p.quotes ?? []).filter((q) => q.productId === item.id).map((q) => renderQuoteLine(q, false)).join("")}
  <details class="quote-box">
    <summary>ثبت قیمتی که واسطه گفت</summary>
    <form class="quote-form" method="post" action="/quotes">
      <input type="hidden" name="productId" value="${item.id}">
      <input name="amount" inputmode="numeric" required aria-label="مبلغ واسطه" placeholder="مبلغ نهایی واسطه (تومان)">
      <input name="shippingFee" inputmode="numeric" aria-label="کرایه" placeholder="کرایه‌ی علی‌الحساب (اگر گفت)">
      <button type="submit">ثبت</button>
    </form>
  </details>
  <div class="actions">
    <a href="/?edit=${item.id}">باز کردن</a>
    <a class="to-story-link" href="/story?id=${item.id}" target="_blank">استوری</a>
    <a href="/orders/new?product=${item.id}">ثبت سفارش</a>
    <form method="post" action="/products/delete" onsubmit="return confirm('این کالا حذف شود؟')">
      <input type="hidden" name="id" value="${item.id}">
      <button type="submit">حذف</button>
    </form>
  </div>
  </div>
</section>`;
    })
    .join("");
  const filtered = Boolean(p.query || p.categoryId);
  // «امروز» با نرخ آخر حساب می‌شود؛ اگر نرخ قدیمی است، همین‌جا هم گفته شود (نه فقط در قیمت‌گذاری).
  const stale = state.rates.filter((r) => r.warning);
  const staleBanner = stale.length
    ? `<p class="card warn"><a href="/#rates">${stale.map((r) => `${escapeHtml(r.routeName)}: ${escapeHtml(r.warning!.message)}`).join("<br>")} قیمت‌های «امروز» با همین نرخ قدیمی‌اند.</a></p>`
    : "";
  const quotes = p.quotes ?? [];
  const off = quotes.filter((q) => q.status === "off").length;
  const quoteList = quotes.length
    ? `<details class="card quotes-all"${off ? " open" : ""}><summary>استعلام‌های واسطه: ${tomanFormat.format(quotes.length)} تا${off ? `، <b class="due">${tomanFormat.format(off)} انحراف از فرمول</b>` : "، همه ✓"}</summary>
  ${quotes.map((q) => renderQuoteLine(q, true)).join("")}
  ${off ? `<p class="ladder-note">انحراف یعنی واسطه احتمالاً نرخ، کرایه یا رُند کردنش را عوض کرده. از خودش بپرس یا نرخ و کرایه را در استودیو درست کن.</p>` : ""}
</details>`
    : "";
  return `${p.message ? `<p class="card ok">${escapeHtml(p.message)}</p>` : ""}${p.error ? `<p class="card error">${escapeHtml(p.error)}</p>` : ""}${staleBanner}${quoteList}
<form class="search" method="get" action="/products">
  <input name="q" value="${escapeHtml(p.query)}" placeholder="جست‌وجو در اسم و یادداشت" aria-label="جست‌وجو">
  <select name="category" aria-label="دسته"><option value="">همه‌ی دسته‌ها</option>${options}</select>
  <button type="submit">جست‌وجو</button>
</form>
<p class="ladder-note"><a href="/products.csv">دانلود فهرست برای Excel</a></p>
<p class="ladder-note">«امروز» یعنی همین کالا با نرخ و تنظیمات امروز. اگر کف سود یا درصدها را عوض کنی، «امروز» هم عوض می‌شود.</p>
${cards || `<div class="card empty">${svgIcon("box")}<p>${filtered ? "کالایی با این جست‌وجو نیست." : "هنوز کالایی ذخیره نشده. در «قیمت‌گذاری»، پایین فرم «ذخیره در کالاها» را بزن."}</p></div>`}`;
}


const ORDER_STATUS_LABEL: Record<Order["status"], string> = {
  new: "ثبت شد",
  ordered: "سفارش به واسطه",
  shipping: "در راه",
  arrived: "رسید",
  delivered: "تحویل شد",
  cancelled: "لغو",
};
const ORDER_STATUS_HUE: Record<Order["status"], string> = {
  new: "var(--saffron)",
  ordered: "var(--accent)",
  shipping: "var(--accent)",
  arrived: "var(--accent)",
  delivered: "var(--line)",
  cancelled: "var(--bad)",
};

/** صفحه‌ی «سفارش‌ها»: فرم سفارش تازه، جمع ماه، پیام واسطه و فهرست. */
function renderOrders(state: PageState): string {
  const o = state.orders;
  if (!o) return "";
  const money = (n: number) => `${tomanFormat.format(n)} تومان`;
  const m = o.month;
  const month = `<section class="card"><h2>${escapeHtml(m.month)}</h2>
  <div class="stats">
    <div class="stat"><span>سفارش</span><b>${tomanFormat.format(m.orders)}</b></div>
    <div class="stat"><span>فروش</span><b>${money(m.sales)}</b></div>
    <div class="stat profit"><span>سود</span><b>${money(m.profit)}</b></div>
    <div class="stat"><span>پول گرفته‌شده</span><b>${money(m.received)}</b></div>
    <div class="stat"><span>مانده‌ی دریافت‌نشده</span><b${m.remaining > 0 ? ' class="due"' : ""}>${money(m.remaining)}</b></div>
  </div>
  <p class="ladder-note">سفارش‌های لغونشده‌ی همین ماه شمسی. سود = (قیمت فروش − قیمت تمام‌شده) × تعداد.</p>
</section>`;
  const agent = o.message.ids.length
    ? `<section class="card copy-box" id="to-agent"><h2>پیام برای واسطه (${tomanFormat.format(o.message.ids.length)} سفارش تازه)</h2>
  <textarea readonly aria-label="متن پیام">${escapeHtml(o.message.text)}</textarea>
  <div class="row-actions">
    <button type="button" class="copy">کپی متن</button>
    <form method="post" action="/orders/sent" onsubmit="return confirm('این سفارش‌ها برای واسطه فرستاده شدند؟')">
      ${o.message.ids.map((id) => `<input type="hidden" name="id" value="${id}">`).join("")}
      <button type="submit" class="to-order">فرستادم</button>
    </form>
  </div>
</section>`
    : "";
  const statusOptions = (cur: Order["status"]) =>
    (Object.keys(ORDER_STATUS_LABEL) as Order["status"][])
      .map((k) => `<option value="${k}"${k === cur ? " selected" : ""}>${ORDER_STATUS_LABEL[k]}</option>`)
      .join("");
  const cards = o.list
    .map((x) => {
      const title = x.title || "کالا";
      const chips = [
        x.size && `سایز ${escapeHtml(x.size)}`,
        x.color && escapeHtml(x.color),
        `${tomanFormat.format(x.quantity)} عدد`,
        savedAtFormat.format(new Date(x.createdAt)),
      ].filter(Boolean);
      return `<section class="card order" style="--st: ${ORDER_STATUS_HUE[x.status]}">
  <h2>${/^https?:\/\//i.test(x.link) ? `<a href="${escapeHtml(x.link)}" target="_blank" rel="noreferrer">${escapeHtml(title)}</a>` : escapeHtml(title)}</h2>
  <p class="who"><a href="/orders?customer=${encodeURIComponent(x.customerKey)}">${escapeHtml(x.customer)}</a>${x.contact ? `<small><bdi>${escapeHtml(x.contact)}</bdi></small>` : ""}</p>
  <ul class="chips">${chips.map((c) => `<li>${c}</li>`).join("")}</ul>
  <div class="row"><span>قیمت فروش</span><b>${money(x.salePrice * x.quantity)}</b></div>
  <div class="row"><span>پیش‌پرداخت</span><span>${money(x.deposit)}</span></div>
  ${x.paid ? `<div class="row"><span>بعداً داده</span><span>${money(x.paid)}</span></div>` : ""}
  <div class="row"><span>مانده</span><b${x.remaining > 0 ? ' class="due"' : ""}>${x.remaining > 0 ? money(x.remaining) : "تسویه ✓"}</b></div>
  ${x.remaining > 0 && x.status !== "cancelled" ? `<form class="order-pay" method="post" action="/orders/pay">
    <input type="hidden" name="id" value="${x.id}">
    <input name="amount" inputmode="numeric" aria-label="مبلغ" placeholder="خالی = همه‌ی مانده">
    <button type="submit">پول داد</button>
  </form>` : ""}
  <div class="row"><span>سود</span><span>${money((x.salePrice - x.landedCost) * x.quantity)}</span></div>
  ${x.note ? `<p class="ladder-note">${escapeHtml(x.note)}</p>` : ""}
  <details class="copy-box customer-msg">
    <summary>پیام برای مشتری (${ORDER_STATUS_LABEL[x.status]})</summary>
    <textarea readonly aria-label="متن پیام مشتری">${escapeHtml(x.message)}</textarea>
    <button type="button" class="copy">کپی متن</button>
  </details>
  <form class="order-status" method="post" action="/orders/status">
    <input type="hidden" name="id" value="${x.id}">
    <select name="status" aria-label="وضعیت" onchange="this.form.submit()">${statusOptions(x.status)}</select>
    <button type="submit">ثبت</button>
  </form>
  <div class="actions">
    <form method="post" action="/orders/delete" onsubmit="return confirm('این سفارش حذف شود؟')">
      <input type="hidden" name="id" value="${x.id}">
      <button type="submit">حذف</button>
    </form>
  </div>
</section>`;
    })
    .join("");
  const tabs = `<nav class="order-tabs" aria-label="سفارش‌ها یا مشتری‌ها">
  <a href="/orders"${o.view === "orders" && !o.customer ? ' aria-current="page"' : ""}>سفارش‌ها</a>
  <a href="/orders?view=customers"${o.view === "customers" ? ' aria-current="page"' : ""}>مشتری‌ها</a>
</nav>`;
  const top = `${o.notice ? `<p class="card ok">${escapeHtml(o.notice)}</p>` : ""}${o.form ? renderOrderForm(o.form, o.names, o.error) : o.error ? `<p class="card error">${escapeHtml(o.error)}</p>` : ""}`;
  if (o.view === "customers") return top + tabs + renderCustomers(o.customers ?? []);
  if (o.customer) {
    return `${top}${tabs}<p class="card"><b>سفارش‌های ${escapeHtml(o.customer.name)}</b> · <a href="/orders?view=customers">همه‌ی مشتری‌ها</a></p>${cards}`;
  }
  return `${top}${tabs}
${month}${agent}
${cards || `<div class="card empty">${svgIcon("receipt")}<p>هنوز سفارشی ثبت نشده. در «کالاها» یا «قیمت‌گذاری»، دکمه‌ی «ثبت سفارش» را بزن.</p></div>`}`;
}

function renderCustomers(list: CustomerView[]): string {
  if (!list.length) return `<div class="card empty">${svgIcon("receipt")}<p>هنوز مشتری‌ای نیست. با اولین سفارش اینجا می‌آید.</p></div>`;
  const money = (n: number) => `${tomanFormat.format(n)} تومان`;
  return list
    .map(
      (c) => `<section class="card customer">
  <h2><a href="/orders?customer=${encodeURIComponent(c.key)}">${escapeHtml(c.name)}</a>${c.contact ? ` <small><bdi>${escapeHtml(c.contact)}</bdi></small>` : ""}</h2>
  <ul class="chips"><li>${tomanFormat.format(c.orders)} سفارش</li><li>آخرین: ${savedAtFormat.format(new Date(c.lastAt))}</li>${c.sizes.map((z) => `<li>سایز ${escapeHtml(z)}</li>`).join("")}</ul>
  <div class="row"><span>جمع خرید</span><b>${money(c.spent)}</b></div>
  ${c.remaining > 0 ? `<div class="row"><span>مانده</span><b class="due">${money(c.remaining)}</b></div>` : ""}
</section>`,
    )
    .join("");
}

function renderOrderForm(f: OrderForm, names: string[], error?: string): string {
  const field = (name: keyof OrderForm, label: string, extra = "") =>
    `<div><label for="o-${name}">${label}</label><input id="o-${name}" name="${name}" value="${escapeHtml(String(f[name]))}"${extra}></div>`;
  return `<form class="card order-form" method="post" action="/orders">
  <h2>سفارش تازه</h2>
  ${error ? `<p class="error">${escapeHtml(error)}</p>` : ""}
  ${field("title", "کالا")}
  <input type="hidden" name="link" value="${escapeHtml(f.link)}">
  <input type="hidden" name="categoryId" value="${escapeHtml(f.categoryId)}">
  <input type="hidden" name="landedCost" value="${f.landedCost}">
  <div class="grid2">
    ${field("customer", "اسم مشتری", ' required autofocus list="customer-names" autocomplete="off"')}
    <datalist id="customer-names">${names.map((n) => `<option value="${escapeHtml(n)}">`).join("")}</datalist>
    ${field("contact", "آیدی یا شماره")}
    ${field("size", "سایز")}
    ${field("color", "رنگ")}
    ${field("quantity", "تعداد", ' inputmode="numeric"')}
    ${field("salePrice", "قیمت فروش هر عدد (تومان)", ' inputmode="numeric" required')}
    ${field("deposit", "پیش‌پرداخت (تومان)", ' inputmode="numeric" placeholder="۰"')}
    ${field("note", "یادداشت")}
  </div>
  <p class="landed">قیمت تمام‌شده‌ی همین لحظه: ${tomanFormat.format(f.landedCost)} تومان (با سفارش ذخیره می‌شود و با عوض شدن نرخ عوض نمی‌شود).</p>
  <button type="submit">ثبت سفارش</button>
</form>`;
}

/** دکمه‌ی «کپی متن» پیام واسطه؛ روی گوشی (بدون https) با انتخاب متن. */
const ordersScript = `
(() => {
  for (const box of document.querySelectorAll(".copy-box")) {
    const text = box.querySelector("textarea");
    const btn = box.querySelector(".copy");
    if (!text || !btn) continue;
    btn.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(text.value); }
      catch { text.focus(); text.select(); document.execCommand("copy"); }
      btn.textContent = "✓ کپی شد";
      setTimeout(() => (btn.textContent = "کپی متن"), 2000);
    });
  }
})();
`;

const backupTimeFormat = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

/** هشدار پشتیبان در صفحه‌ی اصلی: فقط وقتی کاری لازم است. */
function renderBackupBanner(b: PageState["backup"]): string {
  if (!b) return "";
  if (b.restoredFrom) {
    return `<p class="card warn orange">اطلاعات استودیو پیدا نشد و از پشتیبان ${backupTimeFormat.format(new Date(b.restoredFrom))} برگردانده شد. نرخ و کالاهای بعد از آن را چک کن.</p>`;
  }
  if (b.error) return `<p class="card warn"><a href="/settings#backup">پشتیبان آخر نشد: ${escapeHtml(b.error)} ↓</a></p>`;
  if (b.stale) return `<p class="card warn orange"><a href="/settings#backup">بیش از دو روز است پشتیبان گرفته نشده.</a></p>`;
  return "";
}

/** بخش پشتیبان در تنظیمات: آخرین پشتیبان، محل، دکمه‌ی «همین الان»، خروجی Excel. */
function renderBackup(b: PageState["backup"]): string {
  if (!b) return "";
  return `<section class="card" id="backup">
  <h2>پشتیبان</h2>
  <div class="row"><span>آخرین پشتیبان</span><span${b.stale ? ` class="up"` : ""}>${b.lastAt ? backupTimeFormat.format(new Date(b.lastAt)) : "هنوز نیست"}</span></div>
  ${b.error ? `<p class="warn">پشتیبان آخر نشد: ${escapeHtml(b.error)}</p>` : ""}
  <p class="hint">هر روز خودکار یک نسخه در iCloud Drive (پوشه‌ی «Studio Backups») ذخیره می‌شود و ۳۰ نسخه‌ی آخر می‌ماند. اگر اطلاعات استودیو پاک شود، خودش از آخرین نسخه برمی‌گرداند.</p>
  <form class="rate-form" method="post" action="/backup"><button type="submit">همین الان پشتیبان بگیر</button></form>
  <p class="hint"><a href="/products.csv">دانلود فهرست کالاها برای Excel</a></p>
</section>`;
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

/**
 * وقتی کاربر سود دلخواه نوشته: قیمت فروش به پله‌ی ۴۹۰/۹۹۰ هزار گرد می‌شود، پس چند درصد پشت سر هم
 * یک قیمت می‌دهند. این‌جا گفته می‌شود سود واقعی چقدر شد و از چند درصد قیمت بالا می‌رود.
 */
function renderMarginNote(sale: NonNullable<RoutePricing["sale"]>, settings: PricingSettings): string {
  const m = sale.margin;
  if (m.source !== "product") return "";
  const asked = [m.percentBp ? `${bpToPercent(m.percentBp)}٪` : "", m.fixedToman ? `${tomanFormat.format(m.fixedToman)} تومان` : ""]
    .filter(Boolean)
    .join(" + ");
  const real = Math.round((sale.profit / sale.landedCost) * 100);
  const step = settings.saleRounding === "990" ? "۹۹۰ هزار" : "۴۹۰ یا ۹۹۰ هزار";
  if (!m.percentBp) {
    return `<p class="margin-note">سود دلخواه تو: ${asked}. قیمت به ${step} گرد شد و سود واقعی ${tomanFormat.format(sale.profit)} تومان (${tomanFormat.format(real)}٪) است؛ تا همین مبلغ قیمت عوض نمی‌شود. برای قیمت بالاتر، بیشتر بنویس.</p>`;
  }
  // تا این درصد (یک رقم اعشار، رو به پایین)، قیمت فروش همین است.
  const keep = decimalFormat.format(Math.floor(((sale.salePrice - sale.landedCost - m.fixedToman) / sale.landedCost) * 1000) / 10);
  return `<p class="margin-note">سود دلخواه تو: ${asked}. قیمت به ${step} گرد شد؛ هر درصدی تا ${keep}٪ همین قیمت را می‌دهد. برای قیمت بالاتر، بیش از ${keep}٪ بنویس.</p>`;
}

/** همه‌ی عددهای اصلی با دو نرخ: نرخ واسطه و لیر بازار (tgju). */
function renderRateCompare(r: RoutePricing): string {
  const m = r.atMarket;
  if (!m) return "";
  const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : tomanFormat.format(n));
  const rows: [string, number | null | undefined, number | null | undefined][] = [
    ["مبلغ کالا", r.goodsToman, m.goodsToman],
    ["کالا + کرایه", r.routePrice, m.routePrice],
    ["تمام‌شده", r.sale?.landedCost, m.sale?.landedCost],
    ["قیمت فروش", r.sale?.salePrice, m.sale?.salePrice],
    ["سود", r.sale?.profit, m.sale?.profit],
  ];
  const diff = m.hiddenMarkup;
  return `<table class="rate-compare">
    <thead><tr><th></th><th>نرخ واسطه<small>${tomanFormat.format(r.routeRate.toman)}</small></th><th>لیر بازار<small>${tomanFormat.format(m.rate)}، ${formatDate(m.day)}</small></th></tr></thead>
    <tbody>${rows
      .filter(([, a]) => a !== undefined)
      .map(([label, a, b]) => `<tr${label === "قیمت فروش" ? ' class="sale"' : ""}><th>${label}</th><td>${money(a)}</td><td>${money(b)}</td></tr>`)
      .join("")}</tbody>
    <caption>تومان. ${diff > 0 ? `واسطه روی نرخ لیر ${tomanFormat.format(diff)} تومان می‌گیرد.` : diff < 0 ? `نرخ واسطه ${tomanFormat.format(-diff)} تومان ارزان‌تر از بازار است.` : "هر دو یکی است."}</caption>
  </table>`;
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
  if (sale?.cappedAtOriginal) rows.push(["سقف قیمت", "تا مبلغ کالا بدون تخفیف پایین آمد"]);

  // چینش از بالا به پایین: قیمت کالا بی‌تخفیف، با تخفیف، قیمت فروش، بعد تمام‌شده و سود.
  const goodsOff =
    r.originalGoodsToman !== null ? Math.floor((1 - r.goodsToman / r.originalGoodsToman) * 100) : 0;
  const ladder = `<dl class="ladder">
    ${r.originalGoodsToman !== null ? `<div class="step was"><dt>مبلغ کالا بدون تخفیف</dt><dd><s>${money(r.originalGoodsToman)}</s></dd></div>` : ""}
    <div class="step"><dt>${r.originalGoodsToman !== null ? "مبلغ کالا با تخفیف" : "مبلغ کالا"}${goodsOff > 0 ? ` <em>${tomanFormat.format(goodsOff)}٪ تخفیف</em>` : ""}</dt><dd>${money(r.goodsToman)}</dd></div>
    ${
      sale
        ? `<div class="step sale"><dt>قیمت فروش تو${r.shippingEstimated ? " (تخمینی)" : ""}</dt><dd>${money(sale.salePrice)}</dd></div>`
        : `<div class="step sale waiting"><dt>قیمت فروش تو</dt><dd>منتظر استعلام کرایه</dd></div>`
    }
  </dl>
  <p class="ladder-note">مبلغ کالا یعنی قیمت لیر × نرخ واسطه، بدون کرایه و سود.</p>
  ${renderRateCompare(r)}`;
  const stats = sale
    ? `<div class="stats">
    <p class="stat"><span>برایت تمام می‌شود</span><b>${money(sale.landedCost)}</b></p>
    <p class="stat profit"><span>سود تو</span><b>${money(sale.profit)}</b></p>
  </div>
  ${r.beforeDiscount ? `<p class="post-line">برای پست: <s>${money(r.beforeDiscount.price)}</s> ← <b>${money(sale.salePrice)}</b>، <b>${tomanFormat.format(r.beforeDiscount.percentOff)}٪ آف</b></p>` : r.originalGoodsToman !== null ? `<p class="post-line muted">برای پست: آف واقعی کمتر از ۵٪ است؛ ارزش گفتن به‌عنوان حراج ندارد.</p>` : ""}`
    : "";
  const marginNote = sale ? renderMarginNote(sale, settings) : "";
  const v = r.verdict;
  const verdict = `<section class="verdict verdict-${v.level}" aria-label="ارزش سفارش دارد؟">
    <p class="verdict-q">ارزش سفارش دارد؟</p>
    <p class="verdict-title">${escapeHtml(v.title)}</p>
    <ul>${v.reasons.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
  </section>`;
  const hero = ladder + stats + marginNote + verdict;
  return `<section class="card route" data-landed="${sale?.landedCost ?? ""}" data-sale="${sale?.salePrice ?? ""}">
  <h2>${escapeHtml(r.routeName)}</h2>
  ${r.warnings.map((w) => `<p class="warn ${w.severity}">${escapeHtml(w.message)}</p>`).join("")}
  ${hero}
  <details><summary>ریز قیمت</summary>
  ${rows.map(([k, val]) => `<div class="row"><span>${k}</span><span>${val}</span></div>`).join("")}
  </details>
</section>`;
}

/** بخش «استوری» بدون کالا: انتخاب از کالاهای ذخیره‌شده. */
function renderStoryPick(state: PageState): string {
  const list = state.storyPick ?? [];
  const names = new Map(state.categories.map((c) => [c.id, c.name]));
  const intro = `<section class="card story-intro">
  <h2>از کدام کالا استوری یا پست بسازم؟</h2>
  <p class="muted">یکی از کالاهای ذخیره‌شده را انتخاب کن. برای کالای تازه، در «قیمت‌گذاری» دکمه‌ی افزونه را روی صفحه‌ی Trendyol بزن و زیر قیمت، «ساخت استوری» را بزن.</p>
</section>`;
  if (!list.length) {
    return `${intro}<div class="card empty">${svgIcon("spark")}<p>هنوز کالایی ذخیره نشده. در «قیمت‌گذاری» کالا را حساب کن و «ساخت استوری» یا «ذخیره در کالاها» را بزن.</p><p><a href="/">رفتن به قیمت‌گذاری</a></p></div>`;
  }
  const cards = list
    .map((p) => {
      const img = (p.extra.images ?? "").split(/\s+/).find((u) => /^(https:\/\/cdn\.dsmcdn\.com\/|\/img\/[0-9a-f]{64}\.)/.test(u));
      return `<a class="pick" href="/story?id=${p.id}">
  <span class="pick-img">${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy">` : svgIcon(CATEGORY_LOOK[p.categoryId]?.icon ?? "item")}</span>
  <span class="pick-text"><b dir="auto">${escapeHtml(p.title || "بی‌نام")}</b><small>${escapeHtml(names.get(p.categoryId) ?? p.categoryId)} · ${savedAtFormat.format(new Date(p.savedAt))}</small></span>
  <span class="pick-go">ساخت استوری</span>
</a>`;
    })
    .join("");
  return `${intro}<div class="pick-grid">${cards}</div>`;
}

/** «صفحه‌ی من» در تنظیمات: پایین استوری و کپشن. */
function renderShop(shop: ShopProfile | undefined): string {
  const v = shop ?? { pageName: "", instagram: "", contact: "", city: "" };
  const field = (name: keyof ShopProfile, label: string, ph: string) =>
    `<label>${label}<input name="${name}" maxlength="60" value="${escapeHtml(v[name])}" placeholder="${ph}"></label>`;
  return `<section class="card shop" id="shop" aria-labelledby="shop-h">
<h2 id="shop-h">صفحه‌ی من</h2>
<p class="muted">پایین استوری و کپشن‌ها می‌آید. هر خانه خالی بماند، نمی‌آید.</p>
<form class="shop-form" method="post" action="/shop">
  ${field("pageName", "اسم صفحه", "مثلاً ناز شاپ")}
  ${field("instagram", "آیدی اینستاگرام", "@naz.shop")}
  ${field("contact", "راه سفارش", "مثلاً تلگرام @naz_order")}
  ${field("city", "شهر تحویل", "مثلاً مشهد")}
  <button type="submit">ثبت</button>
</form>
</section>`;
}

/** صفحه‌ی ساخت استوری: پیش‌نمایش ۹:۱۶، انتخاب قالب و عکس، دانلود، و کپشن‌ها برای کپی. */
function renderStory(s: Story): string {
  const data = JSON.stringify(s).replace(/</g, "\\u003c");
  const copyBox = (id: string, label: string, text: string) => `<div class="copy-box">
  <div class="copy-head"><label for="${id}">${label}</label><button type="button" class="copy" data-for="${id}">کپی</button></div>
  <textarea id="${id}" rows="6" dir="rtl">${escapeHtml(text)}</textarea>
</div>`;
  const strip = (slot: number, label: string) => `<fieldset class="photo-strip" data-slot="${slot}"${slot === 2 ? " hidden" : ""}>
  <legend>${label}</legend>
  <div class="thumbs">${s.images
    .map((src, i) => `<button type="button" class="thumb" data-src="${escapeHtml(src)}" aria-pressed="${i === slot - 1 ? "true" : "false"}" aria-label="عکس ${i + 1}"><img src="${escapeHtml(src)}" alt="" loading="lazy"></button>`)
    .join("")}</div>
</fieldset>`;
  return `<div class="story-page">
<div class="story-preview">
  <canvas id="story-canvas" width="1080" height="1920" aria-label="پیش‌نمایش استوری یا پست"></canvas>
</div>
<div class="story-side">
  <section class="card">
    <p class="control-label" id="format-l">اندازه</p>
    <div class="story-formats" role="radiogroup" aria-labelledby="format-l">
      <button type="button" role="radio" aria-checked="true" data-format="story">استوری ۹:۱۶</button>
      <button type="button" role="radio" aria-checked="false" data-format="post">پست ۴:۵</button>
    </div>
    <p class="control-label" id="theme-l">تم</p>
    <div class="story-themes" role="radiogroup" aria-labelledby="theme-l">
      ${[
        ["soft", "نرم", "linear-gradient(#EEF0FB,#FBEFF4)"],
        ["navy", "سرمه‌ای", "linear-gradient(#1F2547,#2B3264)"],
        ["dark", "تیره و طلایی", "#17171A"],
        ["minimal", "مینیمال انگلیسی", "#FFFFFF"],
        ["minimal-dark", "مینیمال مشکی", "#0F0F10"],
      ]
        .map(([id, label, bg]) => `<button type="button" role="radio" aria-checked="${id === "minimal"}" data-theme="${id}"><span class="swatch" style="background:${bg}"></span>${label}</button>`)
        .join("")}
    </div>
    <p class="control-label" id="layout-l">چیدمان</p>
    <div class="story-layouts" role="radiogroup" aria-labelledby="layout-l">
      <button type="button" role="radio" aria-checked="true" data-layout="one">یک عکس</button>
      <button type="button" role="radio" aria-checked="false" data-layout="two">دو عکس</button>
      <button type="button" role="radio" aria-checked="false" data-layout="full">تمام‌قد</button>
      <button type="button" role="radio" aria-checked="false" data-layout="overlay">متن روی عکس</button>
    </div>
    ${s.colors.length ? `<label class="check colors-check"><input type="checkbox" id="story-colors" checked> رنگ‌های کالا روی عکس (${s.colors.length})</label>` : ""}
    <div class="bg-row">
      <label for="story-bg">رنگ پس‌زمینه</label>
      <input type="color" id="story-bg" value="#FFFFFF">
      <label for="story-accent">رنگ تأکید</label>
      <input type="color" id="story-accent" value="#111111">
      <button type="button" id="story-bg-reset" class="link-button">رنگ‌های خود تم</button>
    </div>
    ${s.images.length ? strip(1, "عکس اصلی") + strip(2, "عکس دوم") : ""}
    <fieldset class="photo-strip slide-strip">
      <legend>اسلایدهای بعدی، فقط عکس (برای پست چنداسلایدی)</legend>
      <div class="thumbs">${s.images
        .map((src, i) => `<button type="button" class="thumb slide-thumb" data-src="${escapeHtml(src)}" aria-pressed="false" aria-label="اسلاید فقط‌عکس از عکس ${i + 1}"><img src="${escapeHtml(src)}" alt="" loading="lazy"></button>`)
        .join("")}</div>
    </fieldset>
    <div class="slide-tabs" role="tablist" aria-label="اسلایدها" hidden></div>
    <p class="muted" id="story-status">در حال ساختن…</p>
    <div class="story-actions">
      <button type="button" id="story-download">دانلود عکس</button>
      <label class="file-button">عکس خودم<input type="file" id="story-photo" accept="image/*"></label>
      <button type="button" id="story-download-all" class="download-all" hidden>دانلود همه‌ی اسلایدها</button>
    </div>
  </section>
  <section class="card">
    <div class="copy-head"><label for="caption-insta">کپشن اینستاگرام</label><button type="button" class="copy" data-for="caption-insta">کپی</button></div>
    <div class="caption-variants" role="radiogroup" aria-label="نمونه‌ی کپشن">${s.captions
      .map((c, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-i="${i}">${escapeHtml(c.label)}</button>`)
      .join("")}</div>
    <textarea id="caption-insta" rows="8" dir="rtl" aria-describedby="caption-hint">${escapeHtml(s.captions[0]?.text ?? "")}</textarea>
    <p class="hint" id="caption-hint">متن را هر جور خواستی عوض کن؛ «کپی» همان متنِ عوض‌شده را برمی‌دارد.</p>
    ${copyBox("caption-telegram", "متن کانال تلگرام", s.telegram)}
  </section>
</div>
</div>
<script id="story-data" type="application/json">${data}</script>`;
}

// کشیدن استوری روی canvas در خود مرورگر (بدون سرویس بیرونی). رنگ‌ها: سرمه‌ای و زعفرانی استودیو، نرم‌تر.
const storyScript = `
(() => {
  const S = JSON.parse(document.getElementById("story-data").textContent);
  const canvas = document.getElementById("story-canvas");
  const ctx = canvas.getContext("2d");
  const status = document.getElementById("story-status");
  // استوری ۹:۱۶ (۱۰۸۰×۱۹۲۰) یا پست ۴:۵ (۱۰۸۰×۱۳۵۰).
  const W = 1080;
  let H = 1920, format = "story";
  const FA = (w, px) => w + " " + px + "px Vazirmatn, system-ui, sans-serif";
  // متن فارسی وسط تم انگلیسی (اسم صفحه، «تلگرام») با Vazirmatn کشیده می‌شود.
  const SANS = (w, px) => w + " " + px + "px 'Avenir Next', 'Helvetica Neue', Helvetica, Arial, sans-serif";
  const SERIF = (w, px) => w + " " + px + "px Didot, 'Bodoni 72', 'Playfair Display', Georgia, serif";
  // متن فارسی وسط تم انگلیسی (اسم صفحه، «تلگرام»): فونت فارسی و بدون فاصله‌ی حروف، وگرنه حروف از هم جدا می‌شوند.
  const PERSIAN = /[\u0600-\u06FF]/;
  const enFont = (str, font, w, px) => (PERSIAN.test(str) ? FA(w, px) : font(w, px));
  const enTrack = (str, track) => (PERSIAN.test(str) ? 0 : track);
  const LATIN = (w, px) => w + " " + px + "px system-ui, -apple-system, sans-serif";
  // تم‌ها: رنگ، شکل قاب و شکل قیمت. «مینیمال» کلاً انگلیسی است.
  const THEMES = {
    soft: { bg: ["#EEF0FB", "#FBEFF4"], blobs: true, ink: "#353A6B", muted: "#8E90B2", accent: "#F7CB7E", card: "#FFFFFF", chip: "rgba(255,255,255,.85)", chipLine: "#E3E4F3", badge: "#EE93AC", badgeInk: "#FFFFFF", radius: 48, shadow: "rgba(53,58,107,.16)", price: "card", lang: "fa" },
    navy: { bg: ["#1F2547", "#2E3568"], ink: "#FFFFFF", muted: "#B9BEDF", accent: "#F7C46C", card: "#2A3060", chip: "rgba(255,255,255,.08)", chipLine: "rgba(255,255,255,.28)", badge: "#F7C46C", badgeInk: "#1F2547", radius: 40, shadow: "rgba(0,0,0,.35)", price: "pill", lang: "fa" },
    dark: { bg: ["#16161A", "#1E1E23"], ink: "#F3F3F5", muted: "#9C9CA6", accent: "#C9A86A", card: "#26262C", chip: "rgba(255,255,255,0)", chipLine: "#4A4A52", badge: "#C9A86A", badgeInk: "#16161A", radius: 22, shadow: "rgba(0,0,0,.5)", price: "line", lang: "fa" },
    minimal: { bg: ["#FFFFFF", "#FFFFFF"], ink: "#111111", muted: "#8C8C8C", accent: "#111111", card: "#F3F3F3", chip: "rgba(0,0,0,0)", chipLine: "#111111", badge: "#111111", badgeInk: "#FFFFFF", radius: 0, shadow: null, price: "plain", lang: "en" },
    "minimal-dark": { bg: ["#0F0F10", "#0F0F10"], ink: "#F5F5F5", muted: "#9A9A9E", accent: "#F5F5F5", card: "#1C1C1E", chip: "rgba(0,0,0,0)", chipLine: "#F5F5F5", badge: "#F5F5F5", badgeInk: "#0F0F10", radius: 0, shadow: null, price: "plain", lang: "en" },
  };
  // اسلایدها: ۰ = اسلاید اصلی با متن؛ بقیه عکس‌هایی که برای اسلاید فقط‌عکس انتخاب شده‌اند.
  let slide = 0;
  const extra = [];
  let themeId = "minimal", layout = "one", customBg = null, customAccent = null, showColors = S.colors.length > 1;
  const chosen = [S.images[0] || null, S.images[1] || S.images[0] || null];
  const cache = new Map();
  const photos = [null, null];

  const theme = () => {
    const t = { ...THEMES[themeId] };
    if (customBg) { t.bg = [customBg, customBg]; t.blobs = false; }
    if (customAccent) {
      // جایی که نشان تخفیف هم‌رنگ تأکید بوده (سرمه‌ای، تیره)، آن هم عوض می‌شود.
      if (t.badge === THEMES[themeId].accent) { t.badge = customAccent; t.badgeInk = isDark(customAccent) ? "#FFFFFF" : "#1F2547"; }
      t.accent = customAccent;
    }
    if (layout === "overlay") {
      // روی پس‌زمینه‌ی تیره‌ی زیر عکس، رنگ تأکید تیره (مثل مشکی مینیمال) سفید می‌شود تا دیده شود.
      Object.assign(t, { ink: "#FFFFFF", muted: "rgba(255,255,255,.82)", chip: "rgba(255,255,255,.14)", chipLine: "rgba(255,255,255,.45)" });
      if (isDark(t.accent)) t.accent = "#FFFFFF";
    }
    return t;
  };
  const round = (x, y, w, h, r) => { ctx.beginPath(); if (r) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  const spacing = (px) => { if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px"; };
  const text = (t, x, y, font, color, dir, track) => {
    ctx.font = font; ctx.fillStyle = color; ctx.direction = dir || "rtl"; ctx.textAlign = "center"; spacing(track || 0);
    ctx.fillText(t, x, y); spacing(0);
  };
  const width = (t, font, track) => { ctx.font = font; spacing(track || 0); const w = ctx.measureText(t).width; spacing(0); return w; };
  const fit = (t, font, px, maxW, track) => { let s = px; while (s > 18 && width(t, font(s), track) > maxW) s -= 2; return font(s); };
  const isolate = (t) => t.replace(/[@A-Za-z0-9._+&·-]+(?: [@A-Za-z0-9._+&·-]+)*/g, (m) => "\\u2066" + m + "\\u2069");
  const isDark = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 140; };
  const aspectOf = (ph) => (ph ? ph.sw / ph.sh : 2 / 3);

  // عکس به اندازه‌ی خودش در جعبه، وسط‌چین؛ جای واقعی را برمی‌گرداند.
  function photoCard(ph, bx, by, bw, bh, t) {
    const a = aspectOf(ph);
    const w = Math.min(bw, bh * a), h = w / a, x = bx + (bw - w) / 2, y = by;
    if (t.shadow) { ctx.save(); ctx.shadowColor = t.shadow; ctx.shadowBlur = 44; ctx.shadowOffsetY = 16; round(x, y, w, h, t.radius); ctx.fillStyle = t.card; ctx.fill(); ctx.restore(); }
    // try/finally: اگر کشیدن عکس خطا داد، برش (clip) نماند که بقیه‌ی استوری را نامرئی کند.
    ctx.save(); try { round(x, y, w, h, t.radius); ctx.clip(); paint(ph, x, y, w, h, t); } finally { ctx.restore(); }
    return { x, y, w, h };
  }
  // پر کردن یک مستطیل با عکس (برش از وسط)، برای چیدمان تمام‌قد و متن روی عکس.
  function cover(ph, x, y, w, h, t) {
    ctx.save(); try { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); paint(ph, x, y, w, h, t, true); } finally { ctx.restore(); }
  }
  function paint(ph, x, y, w, h, t, crop) {
    if (!ph) { ctx.fillStyle = t.card; ctx.fillRect(x, y, w, h); text(t.lang === "en" ? "PHOTO" : "عکس کالا", x + w / 2, y + h / 2, t.lang === "en" ? SANS(500, 34) : FA(600, 40), t.muted, "rtl", t.lang === "en" ? 6 : 0); return; }
    let { sx, sy, sw, sh } = ph;
    if (crop) {
      const want = w / h;
      if (sw / sh > want) { const nw = sh * want; sx += (sw - nw) / 2; sw = nw; } else { const nh = sw / want; sy += (sh - nh) / 2; sh = nh; }
    }
    ctx.drawImage(ph.img, sx, sy, sw, sh, x, y, w, h);
  }

  function badge(x, y, t) {
    if (!S.before || t.lang === "en") return;
    ctx.fillStyle = t.badge; ctx.beginPath(); ctx.arc(x, y, 96, 0, 7); ctx.fill();
    text(S.before.percentOff + "٪", x, y + 10, FA(900, 62), t.badgeInk);
    text("تخفیف", x, y + 52, FA(700, 28), t.badgeInk);
  }

  // برچسب‌های کوچک، وسط‌چین، در صورت نیاز چند خط. dry فقط ارتفاع را می‌دهد.
  function chips(items, y, t, dry) {
    if (!items.length) return y;
    const en = t.lang === "en";
    const h = en ? 58 : 64, gap = 14, maxW = 960, font = en ? SANS(600, 24) : FA(600, 32), track = en ? 3 : 0;
    const sized = items.map((label) => ({ label, w: width(label, font, track) + (en ? 48 : 52) }));
    const rows = [[]]; let rowW = 0;
    for (const c of sized) {
      if (rows[rows.length - 1].length && rowW + gap + c.w > maxW) { rows.push([]); rowW = 0; }
      rows[rows.length - 1].push(c); rowW += (rowW ? gap : 0) + c.w;
    }
    if (dry) return y + rows.length * (h + 14);
    for (const row of rows) {
      const total = row.reduce((a, c) => a + c.w, 0) + gap * (row.length - 1);
      let x = W / 2 + (en ? -total / 2 : total / 2);
      for (const c of row) {
        if (!en) x -= c.w;
        round(x, y, c.w, h, en ? 0 : h / 2); ctx.fillStyle = t.chip; ctx.fill(); ctx.strokeStyle = t.chipLine; ctx.lineWidth = en ? 1.5 : 2; ctx.stroke();
        text(c.label, x + c.w / 2, y + (en ? 38 : 43), font, t.ink, en ? "ltr" : "rtl", track);
        x += en ? c.w + gap : -gap;
      }
      y += h + 14;
    }
    return y;
  }

  // ردیف دایره‌های رنگ کالا با اسم زیرشان؛ بیش از ۸ رنگ: ۷ تا و «+N». dry فقط ارتفاع را می‌دهد.
  function colorRow(y, t, dry) {
    if (!showColors || S.colors.length < 2) return y;
    const en = t.lang === "en";
    let list = S.colors.map((c) => ({ label: en ? c.en.toUpperCase() : c.fa, hex: c.hex, hex2: c.hex2 }));
    if (list.length > 8) { const more = list.length - 7; list = list.slice(0, 7); list.push({ label: "+" + more, hex: null, more: true }); }
    const font = en ? SANS(600, 20) : FA(600, 24), track = en ? 2 : 0, r = 24, gap = 22, rowH = 2 * r + 46;
    const items = list.map((c) => ({ ...c, w: Math.max(2 * r, width(c.label, font, track)) }));
    const rows = [[]]; let rowW = 0;
    for (const c of items) {
      if (rows[rows.length - 1].length && rowW + gap + c.w > 960) { rows.push([]); rowW = 0; }
      rows[rows.length - 1].push(c); rowW += (rowW ? gap : 0) + c.w;
    }
    if (dry) return y + rows.length * rowH + 22;
    for (const row of rows) {
      const total = row.reduce((a, c) => a + c.w, 0) + gap * (row.length - 1);
      let x = en ? W / 2 - total / 2 : W / 2 + total / 2;
      for (const c of row) {
        const cx = en ? x + c.w / 2 : x - c.w / 2;
        const cy = y + r;
        if (c.hex === "multi" && ctx.createConicGradient) {
          const g = ctx.createConicGradient(0, cx, cy);
          ["#E8463C", "#F2C230", "#3DB26B", "#2F6DB5", "#8E4FC4", "#E8463C"].forEach((h, i, a) => g.addColorStop(i / (a.length - 1), h));
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = g; ctx.fill();
        } else if (c.hex2) {
          // دورنگ: نیمه‌ی بالا یک رنگ، نیمه‌ی پایین رنگ دیگر.
          ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.closePath(); ctx.fillStyle = c.hex; ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI); ctx.closePath(); ctx.fillStyle = c.hex2; ctx.fill();
        } else if (c.hex && c.hex !== "multi") {
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = c.hex; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = t.chipLine; ctx.lineWidth = 2; ctx.stroke();
        if (c.more) text(c.label, cx, y + r + 9, en ? SANS(600, 24) : FA(700, 26), t.ink, "ltr");
        else text(c.label, cx, y + 2 * r + 34, font, t.muted, en ? "ltr" : "rtl", track);
        x += en ? c.w + gap : -(c.w + gap);
      }
      y += rowH;
    }
    return y + 22;
  }

  // نام، برچسب‌ها، قیمت و خط تحویل. dry فقط ارتفاع را می‌دهد.
  function textBlock(y, t, dry) {
    const en = t.lang === "en";
    const L = en ? S.en : S;
    const start = y;
    if (en && S.en.before) { if (!dry) text(S.en.before.percentOff + "% OFF", W / 2, y + 26, SANS(700, 26), t.accent, "ltr", 8); y += 64; }
    if (S.brand) {
      if (!dry) en ? text(S.brand.toUpperCase(), W / 2, y + 60, fit(S.brand.toUpperCase(), (s) => SERIF(400, s), 84, 940, 6), t.ink, "ltr", 6)
                   : text(S.brand, W / 2, y + 48, fit(S.brand, (s) => FA(800, s), 56, 940), t.ink, "ltr");
      y += en ? 84 : 60;
    }
    if (S.name && squeeze < 3) { if (!dry) text(S.name, W / 2, y + 30, fit(S.name, (s) => (en ? SANS(400, s) : FA(500, s)), 34, 940, en ? 1 : 0), t.muted, "ltr", en ? 1 : 0); y += 50; }
    if (en && !dry) { ctx.fillStyle = t.accent; ctx.fillRect(W / 2 - 40, y + 4, 80, 2); }
    if (en) y += 30;
    const items = [L.ask, ...(squeeze >= 1 ? [] : layout === "one" ? L.details.slice(0, 1) : L.details)].map((x) => (en ? x.toUpperCase() : isolate(x)));
    y = chips(items, y + 10, t, dry) + 16;
    if (squeeze < 2) y = colorRow(y, t, dry);
    if (L.before) {
      const was = en ? L.before.price + " TOMAN" : "قبلاً " + L.before.price + " تومان";
      const f = en ? SANS(400, 32) : FA(500, 36);
      if (!dry) {
        text(was, W / 2, y + 34, f, t.muted, en ? "ltr" : "rtl", en ? 2 : 0);
        const ww = width(was, f, en ? 2 : 0);
        ctx.strokeStyle = en ? t.accent : t.badge; ctx.lineWidth = en ? 2 : 4;
        ctx.beginPath(); ctx.moveTo(W / 2 - ww / 2, y + 22); ctx.lineTo(W / 2 + ww / 2, y + 22); ctx.stroke();
      }
      y += 56;
    }
    y = price(y, t, dry);
    if (squeeze < 4) {
      if (!dry) text(L.delivery, W / 2, y + 30, en ? SANS(500, 26) : FA(600, 32), t.ink, en ? "ltr" : "rtl", en ? 4 : 0);
      y += 56;
    }
    return dry ? y - start : y;
  }

  function price(y, t, dry) {
    const en = t.lang === "en";
    const num = en ? S.en.salePrice : S.salePrice;
    const unit = en ? "TOMAN" : "تومان";
    const pf = en ? fit(num, (s) => SANS(500, s), 104, 700, 2) : fit(num, (s) => FA(900, s), 96, 640);
    const uf = en ? SANS(600, 28) : FA(700, 40);
    const pw = width(num, pf, en ? 2 : 0), uw = width(unit, uf, en ? 6 : 0);
    const h = 150, gapU = 18;
    if (dry) return y + h + 16;
    const total = pw + gapU + uw;
    if (t.price === "card" || t.price === "pill") {
      const cw = Math.min(960, total + 150);
      const pill = t.price === "pill";
      ctx.save(); if (t.shadow) { ctx.shadowColor = t.shadow; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12; }
      round(W / 2 - cw / 2, y, cw, h, pill ? h / 2 : 44); ctx.fillStyle = pill ? t.accent : "#FFFFFF"; ctx.fill(); ctx.restore();
      if (!pill) { ctx.save(); round(W / 2 - cw / 2, y, cw, h, 44); ctx.clip(); ctx.fillStyle = t.accent; ctx.fillRect(W / 2 - cw / 2, y + h - 10, cw, 10); ctx.restore(); }
      const darkInk = pill && isDark(t.accent);
      var numColor = pill ? (darkInk ? "#FFFFFF" : "#1F2547") : "#353A6B", unitColor = pill ? (darkInk ? "rgba(255,255,255,.8)" : "rgba(31,37,71,.7)") : "#8E90B2";
    } else if (t.price === "line") {
      ctx.fillStyle = t.accent; ctx.fillRect(W / 2 - total / 2, y + h - 18, total, 3);
      var numColor = t.ink, unitColor = t.accent;
    } else {
      var numColor = t.ink, unitColor = t.muted;
    }
    // عدد و واحد کنار هم، وسط‌چین (فارسی: عدد سمت راست؛ انگلیسی: عدد سمت چپ).
    ctx.direction = en ? "ltr" : "rtl";
    if (en) {
      const x0 = W / 2 - total / 2;
      ctx.textAlign = "left"; ctx.font = pf; ctx.fillStyle = numColor; spacing(2); ctx.fillText(num, x0, y + 108);
      ctx.font = uf; ctx.fillStyle = unitColor; spacing(6); ctx.fillText(unit, x0 + pw + gapU, y + 104); spacing(0);
    } else {
      const x0 = W / 2 + total / 2;
      ctx.textAlign = "right"; ctx.font = pf; ctx.fillStyle = numColor; ctx.fillText(num, x0, y + 104);
      ctx.textAlign = "left"; ctx.font = uf; ctx.fillStyle = unitColor; ctx.fillText(unit, x0 - pw - gapU - uw, y + 100);
    }
    ctx.textAlign = "center";
    return y + h + 16;
  }

  function background(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (t.blobs) {
      ctx.fillStyle = "rgba(247,203,126,.16)"; ctx.beginPath(); ctx.arc(990, 110, 220, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(238,147,172,.13)"; ctx.beginPath(); ctx.arc(70, 1800, 260, 0, 7); ctx.fill();
    }
  }

  function header(t, y, onPhoto) {
    if (!S.pageName) return;
    const en = t.lang === "en";
    const name = en ? S.pageName.toUpperCase() : S.pageName;
    const f = en ? enFont(name, SANS, 600, 32) : FA(800, 40);
    const track = en ? enTrack(name, 8) : 0;
    const dir = PERSIAN.test(name) ? "rtl" : "ltr";
    if (onPhoto) {
      const w = width(name, f, track) + 60;
      round(W / 2 - w / 2, y - 48, w, 70, 35); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fill();
      text(name, W / 2, y, f, "#FFFFFF", dir, track);
    } else text(name, W / 2, y, f, t.ink, dir, track);
  }

  function footer(t, light) {
    if (!S.footer.length) return;
    const en = t.lang === "en";
    const line = S.footer.map(isolate).join("   ·   ");
    const track = en ? enTrack(line, 2) : 0;
    text(line, W / 2, H - 56, fit(line, (s) => (en ? enFont(line, SANS, 500, s) : FA(600, s)), en ? 28 : 32, 960, track), light ? "#FFFFFF" : t.ink, "rtl", track);
  }

  // اگر متن آن‌قدر بلند است که جای عکس را می‌گیرد، اول برچسب‌های اضافه، بعد ردیف رنگ‌ها، بعد اسم کالا
  // و آخر خط تحویل کنار می‌روند؛ عکس هیچ‌وقت کوچک‌تر از این سهم صفحه یا پشت متن نمی‌شود.
  let squeeze = 0;
  function fitText(t, room) {
    for (squeeze = 0; squeeze <= 4; squeeze++) {
      const used = textBlock(0, t, true);
      if (room(used) >= 0) return used;
    }
    squeeze = 4;
    return textBlock(0, t, true);
  }

  function draw() {
    if (slide > 0) return drawPhotoSlide(extra[slide - 1].ph);
    drawMain();
    slideCounter(theme(), 0, extra.length + 1, layout === "overlay" || layout === "full");
  }

  function drawMain() {
    const t = theme();
    background(t);
    const bottom = S.footer.length ? H - 120 : H - 60;
    if (layout === "overlay") {
      // عکس بالای صفحه، متن روی بخش محوشده‌ی پایینش؛ خود کالا بالای متن می‌ماند و پشتش نمی‌رود.
      const used = fitText(t, (u) => bottom - u - H * 0.45);
      const photoH = Math.min(H, bottom - used + 160);
      ctx.fillStyle = "#0E0E12"; ctx.fillRect(0, 0, W, H);
      cover(photos[0], 0, 0, W, photoH, t);
      const g = ctx.createLinearGradient(0, photoH - 420, 0, photoH);
      g.addColorStop(0, "rgba(14,14,18,0)"); g.addColorStop(1, "rgba(14,14,18,1)");
      ctx.fillStyle = g; ctx.fillRect(0, photoH - 420, W, 420);
      header(t, 110, true);
      badge(150, 260, t);
      textBlock(bottom - used, t);
      footer(t, true);
      return;
    }
    if (layout === "full") {
      const used = fitText(t, (u) => bottom - u - 60 - H * 0.45);
      const photoH = Math.max(H * 0.45, bottom - used - 60);
      cover(photos[0], 0, 0, W, photoH, t);
      header(t, 110, true);
      badge(150, 260, t);
      textBlock(photoH + Math.max(30, (bottom - photoH - used) / 2), t);
      footer(t);
      return;
    }
    const top = S.pageName ? 130 : format === "post" ? 70 : 100;
    header(t, 92);
    const GAP = format === "post" ? 50 : 70, STAGGER = 40;
    const minPhoto = H * (format === "post" ? 0.36 : 0.4);
    const used = fitText(t, (u) => bottom - top - GAP - u - minPhoto);
    const room = Math.max(minPhoto, bottom - top - GAP - used);
    const hOne = Math.min(room, 1120, 840 / aspectOf(photos[0]));
    const hA = Math.min(room - STAGGER, 960, 480 / aspectOf(photos[0]));
    const hB = Math.min(room - STAGGER, 960, 480 / aspectOf(photos[1]));
    const photoH = layout === "one" ? hOne : Math.max(hA, hB) + STAGGER;
    const start = top + Math.max(0, (bottom - top - (photoH + GAP + used)) / 2);
    if (layout === "one") {
      const a = photoCard(photos[0], 0, start, W, hOne, t);
      badge(a.x + 30, a.y + 30, t);
    } else {
      const mid = start + (photoH - STAGGER) / 2;
      const a = photoCard(photos[0], 40, mid - hA / 2, 490, hA, t);
      photoCard(photos[1], 550, mid - hB / 2 + STAGGER, 490, hB, t);
      badge(a.x + 30, a.y + 30, t);
    }
    textBlock(start + photoH + GAP, t);
    footer(t);
  }

  // رنگ زمینه‌ی خود عکس (میانگین چهار گوشه)؛ اگر مرورگر اجازه‌ی خواندن ندهد، سفید.
  const edges = new WeakMap();
  function edgeColor(ph) {
    if (!ph) return "#FFFFFF";
    if (edges.has(ph)) return edges.get(ph);
    let c = "#FFFFFF";
    try {
      const k = document.createElement("canvas"); k.width = 20; k.height = 20;
      const x = k.getContext("2d"); x.drawImage(ph.img, ph.sx, ph.sy, ph.sw, ph.sh, 0, 0, 20, 20);
      const d = x.getImageData(0, 0, 20, 20).data;
      let rr = 0, gg = 0, bb = 0;
      for (const [px, py] of [[0, 0], [19, 0], [0, 19], [19, 19]]) { const i = (py * 20 + px) * 4; rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; }
      c = "rgb(" + Math.round(rr / 4) + "," + Math.round(gg / 4) + "," + Math.round(bb / 4) + ")";
    } catch {}
    edges.set(ph, c);
    return c;
  }

  // شماره‌ی اسلاید («۲/۴» یا «2/4»)، گوشه‌ی بالا؛ فقط وقتی پست چنداسلایدی است.
  function slideCounter(t, i, total, onDark) {
    if (total < 2) return;
    const en = t.lang === "en";
    const label = en ? (i + 1) + " / " + total : new Intl.NumberFormat("fa-IR").format(i + 1) + " / " + new Intl.NumberFormat("fa-IR").format(total);
    const f = en ? SANS(600, 30) : FA(700, 32);
    const w = width(label, f) + 44;
    // گوشه‌ی راست: جای شروع خواندن فارسی، و دور از نشان تخفیف که گوشه‌ی چپ عکس است.
    const x = W - 60 - w, y = 52;
    round(x, y, w, 60, 30);
    ctx.fillStyle = onDark ? "rgba(0,0,0,.4)" : (isDark(t.bg[0]) ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.75)");
    ctx.fill();
    text(label, x + w / 2, y + 41, f, onDark ? "#FFFFFF" : t.ink, "ltr");
  }

  // اسلاید فقط‌عکس (برای پست چنداسلایدی): پس‌زمینه‌ی گرادیانی و هاله‌ی رنگ تم، عکس در قاب کارتی با سایه
  // و یک کادر رنگی جابه‌جا پشتش، اسم برند زیر عکس، شماره‌ی اسلاید و «ورق بزن» (جز اسلاید آخر).
  function drawPhotoSlide(ph) {
    const t = theme();
    const en = t.lang === "en";
    const dark = isDark(t.bg[0]);
    // پس‌زمینه: گرادیان مورب تم، و برای تم‌های یک‌رنگ یک سایه‌روشن ملایم.
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, dark ? "rgba(255,255,255,.05)" : "rgba(255,255,255,0)");
    shade.addColorStop(1, dark ? "rgba(0,0,0,.35)" : "rgba(0,0,0,.07)");
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
    if (t.blobs) {
      ctx.fillStyle = "rgba(247,203,126,.18)"; ctx.beginPath(); ctx.arc(980, 140, 240, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(238,147,172,.15)"; ctx.beginPath(); ctx.arc(90, H - 140, 280, 0, 7); ctx.fill();
    }
    const top = S.pageName ? 150 : 140;
    const caption = S.brand ? 130 : 40;
    const bottom = H - 70 - caption;
    // هاله‌ی رنگ تأکید پشت عکس.
    const glow = ctx.createRadialGradient(W / 2, (top + bottom) / 2, 40, W / 2, (top + bottom) / 2, W * 0.75);
    const hex = t.accent.length === 7 ? t.accent : "#FFFFFF";
    glow.addColorStop(0, hex + (dark ? "40" : "38")); glow.addColorStop(1, hex + "00");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    header(t, 100);

    // قاب کارتی بلند (حداکثر ۱۰:۱۳) با حاشیه دورش؛ عکس وسط قاب، و جای خالی قاب هم‌رنگ زمینه‌ی خود عکس،
    // تا عکس پهن (مثل کفش) هم قاب را پر نشان دهد.
    const PAD = 22, OFF = 28;
    const maxW = W - 2 * 80, maxH = bottom - top - OFF;
    const iw = maxW - 2 * PAD, ih = Math.min(maxH - 2 * PAD, iw * 1.3);
    const cw = iw + 2 * PAD, chh = ih + 2 * PAD;
    const cx = (W - cw) / 2 - OFF / 2, cy = top + (maxH - chh) / 2;
    const r = Math.max(t.radius, 0), ir = Math.max(r - PAD / 2, 0);
    // کادر رنگی جابه‌جا پشت قاب.
    ctx.save();
    ctx.lineWidth = 6; ctx.strokeStyle = t.accent;
    round(cx + OFF, cy + OFF, cw, chh, r); ctx.stroke();
    ctx.restore();
    // قاب کارتی با سایه.
    ctx.save();
    ctx.shadowColor = t.shadow || (dark ? "rgba(0,0,0,.55)" : "rgba(0,0,0,.18)"); ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
    round(cx, cy, cw, chh, r); ctx.fillStyle = dark ? t.card : "#FFFFFF"; ctx.fill();
    ctx.restore();
    ctx.save();
    try {
      round(cx + PAD, cy + PAD, iw, ih, ir); ctx.clip();
      ctx.fillStyle = edgeColor(ph); ctx.fillRect(cx + PAD, cy + PAD, iw, ih);
      const a = aspectOf(ph);
      const pw = Math.min(iw, ih * a), phH = pw / a;
      paint(ph, cx + PAD + (iw - pw) / 2, cy + PAD + (ih - phH) / 2, pw, phH, t);
    } finally { ctx.restore(); }
    // خط نازک دور خود عکس، برای تم‌های تیره و مینیمال که قاب کم‌رنگ دارند.
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = dark ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.08)";
    round(cx + PAD, cy + PAD, iw, ih, ir); ctx.stroke(); ctx.restore();

    // اسم برند زیر عکس، با یک خط کوتاه رنگ تأکید.
    if (S.brand) {
      const y = H - 70 - caption + 70;
      ctx.fillStyle = t.accent; ctx.fillRect(W / 2 - 40, y - (en ? 84 : 66), 80, 5);
      if (en) text(S.brand.toUpperCase(), W / 2, y, fit(S.brand.toUpperCase(), (s) => SERIF(400, s), 56, 820, 6), t.ink, "ltr", 6);
      else text(S.brand, W / 2, y, fit(S.brand, (s) => FA(800, s), 48, 820), t.ink, "ltr");
    }
    const total = extra.length + 1;
    slideCounter(t, slide, total);
    // «ورق بزن» روی همه جز اسلاید آخر.
    if (slide < total - 1) {
      const label = en ? "SWIPE  →" : "ورق بزن  ←";
      text(label, W / 2, H - 40, en ? SANS(600, 26) : FA(600, 28), t.muted, en ? "ltr" : "rtl", en ? 4 : 0);
    }
  }

  // حاشیه‌ی سفیدِ خالیِ دور عکس بریده می‌شود؛ اگر مرورگر اجازه ندهد، عکس کامل می‌ماند.
  function trim(img) {
    const full = { img, sx: 0, sy: 0, sw: img.width, sh: img.height };
    try {
      const k = Math.min(1, 300 / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data;
      const ink = (i) => d[i + 3] > 20 && (d[i] < 238 || d[i + 1] < 238 || d[i + 2] < 238);
      const rowHas = (yy) => { let n = 0; for (let xx = 0; xx < w; xx++) if (ink((yy * w + xx) * 4)) n++; return n > w * 0.01; };
      const colHas = (xx) => { let n = 0; for (let yy = 0; yy < h; yy++) if (ink((yy * w + xx) * 4)) n++; return n > h * 0.01; };
      let t = 0, b = h - 1, l = 0, r = w - 1;
      while (t < b && !rowHas(t)) t++;
      while (b > t && !rowHas(b)) b--;
      while (l < r && !colHas(l)) l++;
      while (r > l && !colHas(r)) r--;
      if (b - t < h * 0.2 || r - l < w * 0.2) return full;
      const pad = Math.round(Math.max(b - t, r - l) * 0.04);
      t = Math.max(0, t - pad); b = Math.min(h - 1, b + pad); l = Math.max(0, l - pad); r = Math.min(w - 1, r + pad);
      return { img, sx: l / k, sy: t / k, sw: (r - l + 1) / k, sh: (b - t + 1) / k };
    } catch {
      return full;
    }
  }

  function load(src, cors) {
    if (cache.has(src)) return cache.get(src);
    const p = new Promise((resolve) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(trim(img));
      // عکسی که سرورش اجازه‌ی استفاده در عکس دانلودی نمی‌دهد، دست‌کم نشان داده شود.
      img.onerror = () => { if (!cors) return resolve(null); const plain = new Image(); plain.onload = () => resolve({ img: plain, sx: 0, sy: 0, sw: plain.width, sh: plain.height, tainted: true }); plain.onerror = () => resolve(null); plain.src = src; };
      img.src = src;
    });
    cache.set(src, p);
    return p;
  }

  async function refresh() {
    photos[0] = chosen[0] ? await load(chosen[0], !chosen[0].startsWith("blob:")) : null;
    photos[1] = chosen[1] ? await load(chosen[1], !chosen[1].startsWith("blob:")) : null;
    draw();
    const missing = (chosen[0] && !photos[0]) || (layout === "two" && chosen[1] && !photos[1]);
    const tainted = (photos[0] && photos[0].tainted) || (layout === "two" && photos[1] && photos[1].tainted);
    status.textContent = missing
      ? "یکی از عکس‌ها باز نشد؛ عکس دیگری انتخاب کن یا «عکس خودم» را بزن."
      : tainted
        ? "این عکس مستقیم از Trendyol است و دانلود نمی‌شود. افزونه را در chrome://extensions تازه کن و کالا را دوباره با افزونه باز کن، یا «عکس خودم» را بزن."
        : "آماده است. «دانلود» را بزن.";
  }

  function radios(selector, onPick) {
    const all = [...document.querySelectorAll(selector)];
    for (const b of all) b.addEventListener("click", () => { for (const x of all) x.setAttribute("aria-checked", String(x === b)); onPick(b); });
  }
  const bgInput = document.getElementById("story-bg");
  radios(".story-formats [role=radio]", (b) => {
    format = b.dataset.format;
    H = format === "post" ? 1350 : 1920;
    canvas.height = H;
    canvas.style.aspectRatio = "1080 / " + H;
    draw();
  });
  const accentInput = document.getElementById("story-accent");
  const resetPickers = () => { customBg = null; customAccent = null; bgInput.value = THEMES[themeId].bg[0]; accentInput.value = THEMES[themeId].accent; };
  radios(".story-themes [role=radio]", (b) => { themeId = b.dataset.theme; resetPickers(); refresh(); });
  radios(".story-layouts [role=radio]", (b) => {
    layout = b.dataset.layout;
    const second = document.querySelector('.photo-strip[data-slot="2"]');
    if (second) second.hidden = layout !== "two";
    refresh();
  });
  bgInput.addEventListener("input", () => { customBg = bgInput.value; draw(); });
  const colorsBox = document.getElementById("story-colors");
  if (colorsBox) colorsBox.addEventListener("change", () => { showColors = colorsBox.checked; draw(); });
  accentInput.addEventListener("input", () => { customAccent = accentInput.value; draw(); });
  document.getElementById("story-bg-reset").addEventListener("click", () => { resetPickers(); draw(); });

  // اسلایدهای فقط‌عکس: انتخاب، زبانه‌ی هر اسلاید برای پیش‌نمایش، و دانلود همه.
  const tabsBox = document.querySelector(".slide-tabs");
  const allBtn = document.getElementById("story-download-all");
  const faNum = new Intl.NumberFormat("fa-IR");
  function renderTabs() {
    tabsBox.hidden = !extra.length;
    allBtn.hidden = !extra.length;
    if (slide > extra.length) slide = 0;
    tabsBox.innerHTML = "";
    for (let i = 0; i <= extra.length; i++) {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(i === slide));
      b.textContent = i === 0 ? "۱ (با متن)" : faNum.format(i + 1);
      b.addEventListener("click", () => { slide = i; renderTabs(); draw(); });
      tabsBox.appendChild(b);
    }
  }
  function bindSlide(t) {
    t.addEventListener("click", async () => {
      const at = extra.findIndex((x) => x.src === t.dataset.src);
      if (at >= 0) { extra.splice(at, 1); t.setAttribute("aria-pressed", "false"); }
      else {
        const ph = await load(t.dataset.src, !t.dataset.src.startsWith("blob:") && !t.dataset.src.startsWith("/"));
        if (!ph) { status.textContent = "این عکس باز نشد."; return; }
        extra.push({ src: t.dataset.src, ph }); t.setAttribute("aria-pressed", "true");
        slide = extra.length;
      }
      renderTabs(); draw();
    });
  }
  document.querySelectorAll(".slide-thumb").forEach(bindSlide);
  const toBlob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
  const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const baseName = () => format + "-" + (S.brand || "kala").replace(/\\s+/g, "-");
  allBtn.addEventListener("click", async () => {
    const keep = slide;
    try {
      for (let i = 0; i <= extra.length; i++) {
        slide = i; draw();
        const blob = await toBlob();
        if (!blob) throw new Error("blob");
        save(blob, baseName() + "-" + (i + 1) + ".png");
        await new Promise((r) => setTimeout(r, 350));
      }
      status.textContent = "همه‌ی اسلایدها دانلود شد (" + faNum.format(extra.length + 1) + " عکس). اگر Chrome پرسید، «اجازه‌ی دانلود چند فایل» را بزن.";
    } catch {
      status.textContent = "یکی از عکس‌ها اجازه‌ی دانلود نداد؛ افزونه را تازه کن و کالا را دوباره با افزونه باز کن.";
    }
    slide = keep; draw();
  });

  function bindThumb(t) {
    t.addEventListener("click", () => {
      const strip = t.closest(".photo-strip");
      chosen[Number(strip.dataset.slot) - 1] = t.dataset.src;
      for (const x of strip.querySelectorAll(".thumb")) x.setAttribute("aria-pressed", String(x === t));
      refresh();
    });
  }
  document.querySelectorAll(".photo-strip[data-slot] .thumb").forEach(bindThumb);

  document.getElementById("story-photo").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    // عکس تو به هر دو ردیف اضافه و برای عکس اصلی انتخاب می‌شود.
    for (const strip of document.querySelectorAll(".photo-strip")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "thumb"; b.dataset.src = url; b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", "عکس خودم");
      const img = document.createElement("img"); img.src = url; img.alt = ""; b.appendChild(img);
      if (strip.classList.contains("slide-strip")) b.classList.add("slide-thumb");
      strip.querySelector(".thumbs").appendChild(b);
      if (strip.classList.contains("slide-strip")) bindSlide(b); else bindThumb(b);
    }
    slide = 0; renderTabs();
    const first = document.querySelector('.photo-strip[data-slot="1"] .thumbs .thumb:last-child');
    if (first) first.click(); else { chosen[0] = url; refresh(); }
  });

  document.getElementById("story-download").addEventListener("click", () => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) { status.textContent = "ساختن عکس نشد؛ دوباره امتحان کن."; return; }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = format + "-" + (S.brand || "kala").replace(/\\s+/g, "-") + (extra.length ? "-" + (slide + 1) : "") + ".png";
        document.body.appendChild(a); a.click(); a.remove();
      }, "image/png");
    } catch {
      status.textContent = "Trendyol اجازه‌ی ذخیره‌ی این عکس را نداد؛ با «عکس خودم» عکس را انتخاب کن.";
    }
  });

  // نمونه‌های کپشن؛ ویرایش هر نمونه با رفتن به نمونه‌ی دیگر گم نمی‌شود.
  const texts = S.captions.map((c) => c.text);
  const insta = document.getElementById("caption-insta");
  let current = 0;
  radios(".caption-variants [role=radio]", (b) => { texts[current] = insta.value; current = Number(b.dataset.i); insta.value = texts[current]; });

  for (const b of document.querySelectorAll(".copy")) {
    b.addEventListener("click", async () => {
      const t = document.getElementById(b.dataset.for);
      try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand("copy"); }
      b.textContent = "کپی شد ✓";
      setTimeout(() => (b.textContent = "کپی"), 1500);
    });
  }
  (async () => {
    try { await Promise.all([document.fonts.load(FA(900, 80)), document.fonts.load(FA(500, 30))]); } catch {}
    refresh();
  })();
})();
`;
