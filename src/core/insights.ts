import type { SimilarOffer } from "./studio.ts";

/** نشانه‌هایی که افزونه از صفحه‌ی کالای Trendyol می‌خواند. */
export interface ProductFacts {
  rating?: number;
  reviews?: number;
  favorites?: number;
  /** فروش ۳ روز اخیر («250+» → ۲۵۰). */
  sold3d?: number;
  inBasket?: number;
  /** رتبه در «پرفروش‌ترین‌های» دسته. */
  bestSellerRank?: number;
  /** فقط چند عدد از سایز انتخاب‌شده مانده. */
  lastFew?: number;
  seller?: { name: string; score?: number; badges: SellerBadge[] };
  sizes?: { size: string; inStock: boolean }[];
  popularSize?: string;
  /** راهنمای خریدارها: سایز همیشگی، یک سایز بزرگ‌تر (کوچک می‌آید) یا کوچک‌تر. */
  fit?: "true" | "large" | "small";
  /** دوخت، مثل Slim Fit. */
  cut?: string;
  /** سایزی که خریدارها در نظرهایشان گفته‌اند، از پرتعداد به کم‌تعداد. */
  reviewSizes?: { size: string; count: number }[];
  /** ایرادهای پرتکرار در خلاصه‌ی نظرها. */
  complaints?: Complaint[];
  /** رنگ‌های کالا با قیمت به لیر؛ «popular» برچسب «Popüler» خود Trendyol است. */
  colors?: ColorOption[];
  /** برچسب Trendyol: «پایین‌ترین قیمت N روز اخیر» روی فروشنده‌ی برنده. */
  lowestPriceDays?: number;
}

interface ColorOption {
  name: string;
  price: number;
  popular?: boolean;
  current?: boolean;
  link?: string;
}

type SellerBadge = "fast" | "authorized";
type Complaint = "thin" | "shrinks" | "fades" | "pills" | "seams";

const COMPLAINT_TEXT: Record<Complaint, string> = {
  thin: "پارچه‌اش نازک است",
  shrinks: "بعد از شستن آب می‌رود",
  fades: "رنگش می‌رود",
  pills: "پرز می‌دهد",
  seams: "دوختش ایراد دارد",
};

export interface Insight {
  topic: "discount" | "seller" | "demand" | "age" | "size" | "color" | "complaints" | "stock" | "cheaper";
  tone: "good" | "info" | "warn";
  title: string;
  detail?: string;
  link?: string;
}

const fa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const money = (n: number) => `${fa.format(n)} تومان`;
const count = (n: number) => (n >= 1000 ? `${fa.format(Math.round(n / 100) / 10)} هزار` : fa.format(n));
const fold = (s: string) => s.toLocaleLowerCase("tr").replace(/[^a-z0-9ğüşıöç]/g, "");

/** ورودی بیرونی است (آدرس افزونه): هر مقدار خراب کنار می‌رود. */
export function parseProductFacts(json: string): ProductFacts {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : undefined);
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const f: ProductFacts = {};
  if (typeof r.rating === "number" && r.rating >= 1 && r.rating <= 5) f.rating = r.rating;
  const ints = { reviews: 10_000_000, favorites: 100_000_000, sold3d: 10_000_000, inBasket: 100_000_000, bestSellerRank: 10_000, lastFew: 100 } as const;
  for (const [k, max] of Object.entries(ints) as [keyof typeof ints, number][]) {
    const v = int(r[k], max);
    if (v !== undefined) f[k] = v;
  }
  if (r.seller && typeof r.seller === "object") {
    const s = r.seller as Record<string, unknown>;
    const name = text(s.name, 60);
    if (name) {
      const badges = (Array.isArray(s.badges) ? s.badges : []).filter((b): b is SellerBadge => b === "fast" || b === "authorized");
      f.seller = { name, badges: [...new Set(badges)] };
      if (typeof s.score === "number" && s.score > 0 && s.score <= 10) f.seller.score = s.score;
    }
  }
  if (Array.isArray(r.sizes)) {
    const sizes = r.sizes
      .slice(0, 30)
      .filter((x): x is { size: string; inStock: boolean } => !!x && typeof x.size === "string" && !!x.size.trim() && typeof x.inStock === "boolean")
      .map((x) => ({ size: x.size.trim().slice(0, 12), inStock: x.inStock }));
    if (sizes.length) f.sizes = sizes;
  }
  const popular = text(r.popularSize, 12);
  if (popular) f.popularSize = popular;
  if (r.fit === "true" || r.fit === "large" || r.fit === "small") f.fit = r.fit;
  const cut = text(r.cut, 30);
  if (cut) f.cut = cut;
  if (Array.isArray(r.reviewSizes)) {
    const bought = r.reviewSizes
      .slice(0, 15)
      .filter((x): x is { size: string; count: number } => !!x && typeof x.size === "string" && !!x.size.trim() && int(x.count, 100_000) !== undefined && x.count > 0)
      .map((x) => ({ size: x.size.trim().slice(0, 12), count: x.count }));
    if (bought.length) f.reviewSizes = bought;
  }
  if (Array.isArray(r.complaints)) {
    const known = r.complaints.filter((c): c is Complaint => typeof c === "string" && c in COMPLAINT_TEXT);
    if (known.length) f.complaints = [...new Set(known)];
  }
  const lowest = int(r.lowestPriceDays, 365);
  if (lowest) f.lowestPriceDays = lowest;
  if (Array.isArray(r.colors)) {
    const colors: ColorOption[] = [];
    for (const x of r.colors.slice(0, 20)) {
      if (!x || typeof x !== "object") continue;
      const c = x as Record<string, unknown>;
      const name = text(c.name, 30);
      if (!name || typeof c.price !== "number" || !(c.price > 0 && c.price < 10_000_000)) continue;
      const color: ColorOption = { name, price: c.price };
      if (c.popular === true) color.popular = true;
      if (c.current === true) color.current = true;
      if (typeof c.link === "string" && /^https:\/\/www\.trendyol\.com\//.test(c.link)) color.link = c.link.slice(0, 500);
      colors.push(color);
    }
    if (colors.length) f.colors = colors;
  }
  return f;
}

/**
 * نظر استودیو درباره‌ی کالا: فروشنده، تقاضا، تازگی، سایز، موجودی، و برند مشابه ارزان‌تر.
 * فقط از نشانه‌هایی که روی صفحه بود؛ وقتی نشانه‌ای نیست، چیزی حدس زده نمی‌شود.
 */
export function productInsights(
  facts: ProductFacts,
  ctx: InsightContext,
): Insight[] {
  const out: Insight[] = [];
  const discount = discountInsight(facts, ctx);
  if (discount) out.push(discount);
  const seller = sellerInsight(facts, ctx.brand);
  if (seller) out.push(seller);
  const demand = demandInsight(facts);
  if (demand) out.push(demand);
  const age = ageInsight(facts);
  if (age) out.push(age);
  const size = sizeInsight(facts);
  if (size) out.push(size);
  const color = colorInsight(facts);
  if (color) out.push(color);
  if (facts.complaints?.length) {
    out.push({
      topic: "complaints",
      tone: "warn",
      title: "ایراد پرتکرار در نظر خریدارها",
      detail: `${facts.complaints.map((c) => COMPLAINT_TEXT[c]).join("؛ ")}.`,
    });
  }
  if (facts.lastFew !== undefined) {
    out.push({
      topic: "stock",
      tone: "warn",
      title: `فقط ${fa.format(facts.lastFew)} عدد از این سایز مانده`,
      detail: "پیش‌فروش زیاد نگیر و زود سفارش بده؛ ممکن است تا سفارش تو تمام شود.",
    });
  }
  const cheaper = cheaperInsight(ctx);
  if (cheaper) out.push(cheaper);
  return out;
}

function sellerInsight(facts: ProductFacts, brand: string | undefined): Insight | undefined {
  const s = facts.seller;
  if (!s) return undefined;
  const own = !!brand && fold(s.name) !== "" && (fold(s.name).includes(fold(brand)) || fold(brand).includes(fold(s.name)));
  const official = own || s.badges.includes("authorized");
  const notes: string[] = [];
  if (own) notes.push("فروشگاه خود برند است");
  else if (s.badges.includes("authorized")) notes.push("فروشنده‌ی مجاز برند است");
  if (s.badges.includes("fast")) notes.push("ارسالش سریع است");
  const score = s.score;
  const scoreText = score === undefined ? "" : ` (امتیاز ${fa.format(score)} از ۱۰)`;
  let tone: Insight["tone"];
  let title: string;
  if (score !== undefined && score < 8) {
    tone = "warn";
    title = `فروشنده‌ی کم‌امتیاز: ${s.name}${scoreText}`;
    notes.push("احتمال ارسال دیر، کالای معیوب یا مرجوعی سخت بیشتر است");
  } else if (score !== undefined && score >= 9) {
    tone = official ? "good" : "info";
    title = `فروشنده‌ی خوش‌نام: ${s.name}${scoreText}`;
  } else {
    tone = "info";
    title = `فروشنده: ${s.name}${scoreText}`;
  }
  if (!official && brand) {
    notes.push("خود برند یا نماینده‌ی مجازش نیست؛ اصل بودن را از نظرها چک کن");
    if (tone === "good") tone = "info";
  }
  return { topic: "seller", tone, title, detail: notes.length ? `${notes.join("، ")}.` : undefined };
}

function demandInsight(f: ProductFacts): Insight | undefined {
  const proof: string[] = [];
  let points = 0;
  const unhappy = f.rating !== undefined && f.rating < 3.8 && (f.reviews ?? 0) >= 10;
  if (f.rating !== undefined) {
    proof.push(`امتیاز ${fa.format(f.rating)}${f.reviews ? ` از ${fa.format(f.reviews)} نظر` : ""}`);
    if (f.rating >= 4.3 && (f.reviews ?? 0) >= 20) points += 2;
  }
  if (f.sold3d !== undefined) {
    proof.push(`${fa.format(f.sold3d)}+ فروش در ۳ روز`);
    points += f.sold3d >= 100 ? 2 : f.sold3d >= 20 ? 1 : 0;
  }
  if (f.favorites !== undefined) {
    proof.push(`${count(f.favorites)} نفر پسندیده‌اند`);
    points += f.favorites >= 10_000 ? 2 : f.favorites >= 2_000 ? 1 : 0;
  }
  if (f.inBasket !== undefined) proof.push(`در سبد ${count(f.inBasket)} نفر`);
  if (f.bestSellerRank !== undefined) {
    proof.push(`پرفروش شماره‌ی ${fa.format(f.bestSellerRank)} دسته`);
    points += 2;
  }
  if (!proof.length) return undefined;
  const detail = `${proof.join("، ")}.`;
  if (unhappy) return { topic: "demand", tone: "warn", title: "خریدارها راضی نیستند", detail: `${detail} پیش از پست، نظرهای منفی را بخوان.` };
  if (points >= 5) return { topic: "demand", tone: "good", title: "تقاضای بالا: مشتری‌ها این کالا را می‌خواهند", detail };
  if (points >= 2) return { topic: "demand", tone: "info", title: "تقاضای متوسط", detail };
  return { topic: "demand", tone: "info", title: "تقاضای کم یا نامعلوم", detail };
}

function ageInsight(f: ProductFacts): Insight | undefined {
  // Trendyol تاریخ آمدن کالا را نشان نمی‌دهد؛ تعداد نظرها نزدیک‌ترین نشانه است.
  const n = f.reviews;
  if (n === undefined) return undefined;
  if (n === 0) return { topic: "age", tone: "info", title: "کالای تازه: هنوز نظری ندارد", detail: "مدل جدید است و برای پست جذاب؛ ولی کیفیت و اندازه‌اش هنوز امتحان نشده." };
  if (n < 10) return { topic: "age", tone: "info", title: `احتمالاً تازه است (فقط ${fa.format(n)} نظر)` };
  if (n >= 100) return { topic: "age", tone: "good", title: `کالای جاافتاده (${fa.format(n)} نظر)`, detail: "مدت‌هاست فروش می‌رود و خریدارها امتحانش کرده‌اند." };
  return undefined;
}

const CUT_WORDS: [RegExp, string][] = [
  [/slim|dar/i, "دوختش تنگ است (Slim Fit)"],
  [/oversize|bol/i, "دوختش گشاد است (Oversize)"],
  [/regular|standart|normal/i, "دوختش معمولی است"],
];

function sizeInsight(f: ProductFacts): Insight | undefined {
  if (!f.sizes && !f.popularSize && !f.fit && !f.reviewSizes) return undefined;
  const title =
    f.fit === "true"
      ? "اندازه‌اش درست است: مشتری سایز همیشگی‌اش را بگیرد"
      : f.fit === "large"
        ? "کوچک می‌آید: یک سایز بزرگ‌تر بگیر"
        : f.fit === "small"
          ? "بزرگ می‌آید: یک سایز کوچک‌تر بگیر"
          : "راهنمای اندازه ندارد: جدول سایز صفحه را برای مشتری بفرست";
  const notes: string[] = [];
  const inStock = f.sizes?.filter((s) => s.inStock).map((s) => s.size) ?? [];
  const gone = f.sizes?.filter((s) => !s.inStock).map((s) => s.size) ?? [];
  if (f.sizes) notes.push(inStock.length ? `موجود: ${inStock.join("، ")}` : "هیچ سایزی موجود نیست");
  if (f.popularSize) notes.push(`محبوب‌ترین: ${f.popularSize}`);
  if (f.reviewSizes?.length) {
    // سایزی که سهمش از یک‌دهم خریدها کمتر است «کم‌فروش» حساب می‌شود.
    const total = f.reviewSizes.reduce((a, s) => a + s.count, 0);
    const many = f.reviewSizes.filter((s) => s.count >= total * 0.1).slice(0, 3);
    const few = f.reviewSizes.filter((s) => s.count < total * 0.1);
    if (many.length) notes.push(`بیشتر خریده‌اند: ${many.map((s) => s.size).join("، ")}`);
    if (few.length) notes.push(`کم‌فروش: ${few.map((s) => s.size).join("، ")}`);
  }
  if (gone.length) notes.push(`تمام شده: ${gone.join("، ")}`);
  const cut = f.cut && CUT_WORDS.find(([re]) => re.test(f.cut!))?.[1];
  if (cut) notes.push(cut);
  const popularGone = !!f.popularSize && gone.includes(f.popularSize);
  const mostlyGone = !!f.sizes && gone.length > inStock.length;
  if (popularGone) notes.push("سایز محبوب تمام شده؛ احتمالاً بقیه هم زود تمام می‌شوند");
  else if (mostlyGone) notes.push("بیشتر سایزها تمام شده؛ پیش‌فروش فقط برای سایزهای موجود");
  return { topic: "size", tone: popularGone || mostlyGone || !inStock.length && !!f.sizes ? "warn" : "info", title, detail: `${notes.join("؛ ")}.` };
}

const lira = (n: number) => `${fa.format(n)} لیر`;

/**
 * رنگ پرطرفدار (برچسب «Popüler» خود Trendyol) و رنگی که از نظر سود بهتر است:
 * رنگ ارزان‌تر با همان قیمت فروش سود بیشتری می‌دهد. فروش هر رنگ را Trendyol نشان نمی‌دهد،
 * پس «کم‌فروش» حدس زده نمی‌شود.
 */
function colorInsight(f: ProductFacts): Insight | undefined {
  const colors = f.colors;
  if (!colors || colors.length < 2) return undefined;
  const names = (list: ColorOption[]) => list.map((c) => c.name).join("، ");
  const popular = colors.filter((c) => c.popular);
  const cheapest = Math.min(...colors.map((c) => c.price));
  const cheap = colors.filter((c) => c.price === cheapest);
  const dear = colors.filter((c) => c.price > cheapest * 1.02);
  const notes: string[] = [];
  if (!dear.length) {
    notes.push(`قیمت همه‌ی رنگ‌ها یکی است (${lira(cheapest)})؛ از نظر سود فرقی ندارند`);
    if (popular.length) notes.push("رنگ پرطرفدار را پست کن");
  } else {
    // رنگ پرطرفدار و ارزان بهترین است؛ اگر نیست، ارزان‌ترین‌ها.
    const best = popular.filter((c) => c.price === cheapest);
    notes.push(`از نظر سود بهترند: ${names(best.length ? best : cheap)} (${lira(cheapest)})`);
    notes.push(
      `گران‌تر: ${dear.map((c) => `${c.name} (${lira(c.price)})`).join("، ")}؛ با همان قیمت فروش سود کمتری دارد، جدا قیمت بده`,
    );
  }
  return {
    topic: "color",
    tone: "info",
    title: popular.length ? `رنگ پرطرفدار: ${names(popular)}` : `${fa.format(colors.length)} رنگ دارد`,
    detail: `${notes.join("؛ ")}.`,
  };
}

const ago = (days: number) => (days === 1 ? "دیروز" : `${fa.format(days)} روز پیش`);
/** دو درصد تفاوت را «همان قیمت» حساب می‌کنیم (گرد کردن، کوپن کوچک). */
const SAME_PRICE = 1.02;
/** این‌قدر روز با همان قیمت یعنی قیمت خط‌خورده همیشگی است. */
const LONG_SAME_DAYS = 30;

/**
 * تخفیف واقعی یا ظاهری. اول سابقه‌ی خود استودیو (قیمت روزهای قبل)، بعد برچسب
 * «پایین‌ترین قیمت N روز» خود Trendyol. قیمت خط‌خورده را فروشنده می‌نویسد و به‌تنهایی دلیل نیست.
 */
function discountInsight(f: ProductFacts, ctx: InsightContext): Insight | undefined {
  const now = ctx.sourcePrice;
  if (!now) return undefined;
  const claimed = !!ctx.originalPrice && ctx.originalPrice > now;
  const history = ctx.priceHistory ?? [];
  const lower = history.filter((h) => h.price * SAME_PRICE < now);
  const higher = history.filter((h) => h.price > now * SAME_PRICE);
  const latest = (list: typeof history) => list.reduce((a, b) => (b.daysAgo < a.daysAgo ? b : a));
  if (lower.length) {
    const best = lower.reduce((a, b) => (b.price < a.price ? b : a));
    return {
      topic: "discount",
      tone: "warn",
      title: claimed ? "تخفیف ظاهری: قبلاً ارزان‌تر هم بود" : "قبلاً ارزان‌تر هم بود",
      detail: `${ago(best.daysAgo)} ${lira(best.price)} بود. تیک «تخفیف خورده» را نزن و در پست ادعای تخفیف نکن.`,
    };
  }
  if (higher.length) {
    const was = latest(higher);
    return {
      topic: "discount",
      tone: "good",
      title: "تخفیف واقعی: واقعاً ارزان‌تر شده",
      detail: `${ago(was.daysAgo)} ${lira(was.price)} بود و حالا ${lira(now)} است. تیک «تخفیف خورده» را بزن.`,
    };
  }
  // همه‌ی قیمت‌های قبلی همین قیمت‌اند. اگر تازه دیده شده، شاید وسط همان حراج بوده؛ پس فقط سابقه‌ی طولانی دلیل است.
  const oldest = history.reduce((m, h) => Math.max(m, h.daysAgo), 0);
  if (claimed && oldest >= LONG_SAME_DAYS) {
    return {
      topic: "discount",
      tone: "warn",
      title: `تخفیف ظاهری: دست‌کم ${fa.format(oldest)} روز است همین قیمت است`,
      detail: "قیمت خط‌خورده همیشگی است. تیک «تخفیف خورده» را نزن و در پست ادعای تخفیف نکن.",
    };
  }
  if (f.lowestPriceDays) {
    return {
      topic: "discount",
      tone: "good",
      title: `تخفیف واقعی: پایین‌ترین قیمت ${fa.format(f.lowestPriceDays)} روز اخیر`,
      detail: "این را خود Trendyol می‌گوید. تیک «تخفیف خورده» را بزن.",
    };
  }
  if (!claimed) return undefined;
  return {
    topic: "discount",
    tone: "info",
    title: history.length ? "تخفیف: هنوز معلوم نیست" : "تخفیف: سابقه ندارد",
    detail: history.length
      ? `از ${ago(oldest)} همین قیمت است؛ قیمت قبل از حراج را استودیو ندیده.`
      : "قیمت خط‌خورده را خود فروشنده نوشته و استودیو هنوز قیمت قبلی این کالا را ندیده. از امروز هر بار که این کالا را با افزونه باز کنی، قیمتش ثبت می‌شود.",
  };
}

/**
 * سایز پرفروش برای فهرست کالاها: سایزهایی که خریدارها در نظرها گرفته‌اند (سهم ۱۰٪ به بالا، تا ۳ تا)،
 * وگرنه «Popüler Beden» صفحه. خالی یعنی معلوم نیست.
 */
export function bestSizes(f: ProductFacts): string {
  if (f.reviewSizes?.length) {
    const total = f.reviewSizes.reduce((a, s) => a + s.count, 0);
    return f.reviewSizes.filter((s) => s.count >= total * 0.1).slice(0, 3).map((s) => s.size).join("، ");
  }
  return f.popularSize ?? "";
}

/** از این کمتر صرفه‌جویی ارزش عوض کردن برند را ندارد. */
const CHEAPER_SHARE = 0.1;

interface InsightContext {
  brand?: string;
  /** قیمت امروز کالا و قیمت خط‌خورده (لیر). */
  sourcePrice?: number;
  originalPrice?: number;
  /** قیمت‌هایی که روزهای قبل برای همین کالا دیده شد. */
  priceHistory?: { daysAgo: number; price: number }[];
  categoryId?: string;
  /** قیمت فروش خود کالا. */
  salePrice?: number | null;
  similar?: SimilarOffer[];
}

function cheaperInsight(ctx: InsightContext): Insight | undefined {
  const price = ctx.salePrice;
  if (!price || !ctx.categoryId || !ctx.similar?.length) return undefined;
  const own = fold(ctx.brand ?? "");
  const best = ctx.similar
    .filter(
      (o) =>
        o.categoryId === ctx.categoryId &&
        o.salePrice !== null &&
        o.salePrice <= price * (1 - CHEAPER_SHARE) &&
        !!o.brand &&
        fold(o.brand) !== own &&
        Number(o.rating) >= 4 &&
        (o.reviews ?? 0) >= 10,
    )
    .sort((a, b) => a.salePrice! - b.salePrice!)[0];
  if (!best) return undefined;
  return {
    topic: "cheaper",
    tone: "info",
    title: `ارزان‌تر از برند مشابه: ${best.brand}`,
    detail: `قیمت فروش ${money(best.salePrice!)}، یعنی ${money(price - best.salePrice!)} ارزان‌تر؛ امتیاز ${fa.format(Number(best.rating))} از ${fa.format(best.reviews!)} نظر.`,
    link: best.link,
  };
}
