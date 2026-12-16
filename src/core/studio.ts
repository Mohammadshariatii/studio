import {
  isSaleRounding,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
  type Margin,
  type MarginTier,
  type ProductExtra,
  type RouteRate,
  type MarketRate,
  type PurchaseRoute,
  type Quote,
  type ShippingTariff,
  type SavedRoutePrice,
  type StoredProduct,
  type StudioStore,
} from "./model.ts";
import { toMinorUnits } from "./numbers.ts";
import { UserError } from "./errors.ts";
import { daysBetween, tehranDate } from "./dates.ts";
import { capAtOriginal, priceSale, roundDownSalePrice, type MarginChoice } from "./pricing.ts";
import { assessRoute, type Verdict } from "./verdict.ts";
import type { ShopProfile } from "./story.ts";

export interface StudioDeps {
  store: StudioStore;
  clock: () => Date;
}

export interface PriceInput {
  /** قیمت مبدأ همان‌طور که کاربر تایپ کرده (لیر). */
  sourcePrice: string;
  categoryId: string;
  /** وزن به کیلو، همان‌طور که کاربر تایپ کرده؛ اگر خالی است، وزن پیش‌فرض دسته. */
  weightKg?: string;
  /** حجم به میلی‌لیتر (مثل عطر)؛ اگر وزن خالی است، وزن از روی آن حدس زده می‌شود. */
  volumeMl?: string;
  /** درصد سود روی قیمت تمام‌شده برای همین کالا؛ خالی = سود دسته یا پله‌ها. */
  marginPercent?: string;
  /** سود ثابت (تومان) برای همین کالا؛ خالی = سود دسته یا پله‌ها. */
  marginFixedToman?: string;
  /** کالا تخفیف خورده؛ سود دسته یا پله‌ها به‌اندازه‌ی «سود اضافه‌ی تخفیف» بیشتر می‌شود. */
  discounted?: boolean;
  /** قیمت خط‌خورده‌ی Trendyol (لیر)؛ برای «قیمت قبل» و درصد آف در پست. */
  originalPrice?: string;
  /** قیمت موقت Trendyol (Flaş Ürün)؛ فقط در نظر استودیو گفته می‌شود. */
  flash?: boolean;
  /** کرایه‌ای که واسطه برای همین کالا گفته (تومان)؛ جای کرایه‌ی تعرفه را می‌گیرد. */
  shippingFeeToman?: string;
}

/** استعلام واسطه با نتیجه‌ی مقایسه با فرمول. */
export interface QuoteView extends Quote {
  productTitle: string;
  link: string;
  /** قیمت روش با نرخ همان روز؛ اگر حساب نشد null. */
  expected: number | null;
  /** مبلغ استعلام منهای فرمول؛ مثبت یعنی واسطه بیشتر گرفته. */
  gap: number | null;
  /** ok: تا ۱٬۰۰۰ تومان فاصله؛ off: انحراف از فرمول؛ unknown: حساب نشد. */
  status: "ok" | "off" | "unknown";
}

/** یک مشتری با جمع سفارش‌هایش (لغوشده‌ها حساب نمی‌شوند). */
export interface CustomerView {
  key: string;
  /** اسم و آیدی آخرین سفارش. */
  name: string;
  contact: string;
  orders: number;
  spent: number;
  remaining: number;
  /** سایزهایی که خریده، جدیدترین اول. */
  sizes: string[];
  lastAt: string;
}

/** پیشنهاد وزن پیش‌فرض یک دسته از میانگین وزن‌های واقعی کالاهایش. */
export interface WeightSuggestion {
  categoryId: string;
  categoryName: string;
  currentGrams: number | null;
  averageGrams: number;
  samples: number;
}

/** کالایی که ذخیره یا ویرایش می‌شود. */
export interface ProductInput {
  input: PriceInput;
  title: string;
  link: string;
  /** یادداشت آزاد، مثل رنگ و سایز. */
  note: string;
  /** سایز پرفروش از صفحه‌ی Trendyol، مثل «L، XL». */
  bestSizes?: string;
  /** برند، عکس‌ها و نشانه‌های صفحه، برای ساخت استوری از کالای ذخیره‌شده. */
  extra?: ProductExtra;
}

/** فرم ثبت سفارش، همان‌طور که تایپ شده؛ قیمت تمام‌شده از پیش‌نویس می‌آید. */
export interface OrderInput {
  title?: string;
  link?: string;
  categoryId?: string;
  customer: string;
  contact?: string;
  size?: string;
  color?: string;
  quantity?: string;
  salePrice: string;
  landedCost: number;
  deposit?: string;
  note?: string;
}

/** کالای ذخیره‌شده با قیمت همان لحظه (saved) و قیمت با نرخ و تنظیمات امروز (today). */
export interface ProductView extends StoredProduct {
  input: PriceInput & Record<string, string | boolean>;
  /** اگر امروز حساب نشود (مثلاً دسته پاک شده)، خالی. */
  today: SavedRoutePrice[];
  /** همان حساب امروز با لیر بازار (tgju)؛ بدون نرخ بازار خالی. */
  todayMarket: MarketPrice[];
}

/** قیمت یک روش با لیر بازار، برای مقایسه با نرخ واسطه (تومان). */
export interface MarketPrice {
  routeId: string;
  rate: number;
  landedCost: number | null;
  salePrice: number | null;
  profit: number | null;
}

function toMarketPrice(r: RoutePricing): MarketPrice[] {
  const m = r.atMarket;
  if (!m) return [];
  return [{
    routeId: r.routeId,
    rate: m.rate,
    landedCost: m.sale?.landedCost ?? null,
    salePrice: m.sale?.salePrice ?? null,
    profit: m.sale?.profit ?? null,
  }];
}

/** تغییر تنظیمات قیمت‌گذاری، همان‌طور که کاربر تایپ کرده؛ فیلدهای نیامده عوض نمی‌شوند. */
export interface SettingsInput {
  fixedSideCostToman?: string;
  riskReservePercent?: string;
  /** «490-990» یا «990»؛ هر مقدار دیگر خطای کاربر است. */
  saleRounding?: string;
  /** پله‌های سود، از ارزان به گران؛ سقف پله‌ی آخر خالی است. */
  marginTiers?: TierInput[];
  minProfitToman?: string;
  discountExtraPercent?: string;
}

const blank = (s: string | undefined): s is undefined => !s?.trim();

/** قیمت‌گذاری یک کالا با یک روش خرید. همه‌ی مبالغ تومان و عدد صحیح‌اند. */
export interface RoutePricing {
  routeId: string;
  routeName: string;
  /** نرخ روشی که حساب با آن انجام شد. */
  routeRate: Pick<RouteRate, "toman" | "date">;
  /** قیمت مبدأ × نرخ روش، رو به پایین به تومان. فقط برای نمایش ریز قیمت. */
  goodsToman: number;
  /** قیمت خط‌خورده‌ی مبدأ × نرخ روش (بدون کرایه)؛ وقتی قیمت قبل نیست یا بالاتر نیست، null. */
  originalGoodsToman: number | null;
  /** کرایه، رو به پایین به تومان؛ برای دسته‌ی استعلامی null. */
  shippingFee: number | null;
  /**
   * قیمت روش: (قیمت مبدأ × نرخ روش + کرایه) رُندشده رو به پایین طبق قاعده‌ی روش،
   * با حساب دقیق و بدون رُند کردن اجزا. تا کرایه معلوم نیست null.
   */
  routePrice: number | null;
  /** دسته‌ی استعلامی که کرایه‌اش هنوز وارد نشده و تخمینی هم ندارد. */
  awaitingShippingQuote: boolean;
  /** کرایه تخمینی است (دسته‌ی استعلامی)؛ قیمت‌ها تا استعلام واسطه قطعی نیستند. */
  shippingEstimated: boolean;
  /** قیمت تمام‌شده و قیمت فروش؛ تا قیمت روش معلوم نیست (کرایه‌ی استعلامی) null. */
  sale: SalePricing | null;
  /**
   * برای پست: مبلغ کالا بدون تخفیف (قیمت خط‌خورده × نرخ، رو به پایین به هزار)،
   * و درصد آف قیمت فروش نسبت به آن، رو به پایین. وقتی قیمت قبل نیست یا آف کمتر از ۵٪ است، null.
   */
  beforeDiscount: { price: number; percentOff: number } | null;
  /**
   * همین حساب با لیر بازار (tgju)، با همان کرایه و رُند، برای دیدن سهم واسطه از نرخ.
   * routePrice تا کرایه معلوم نیست null؛ بدون نرخ بازار، کل این null.
   */
  atMarket: {
    rate: number;
    day: string;
    goodsToman: number;
    routePrice: number | null;
    sale: SalePricing | null;
    beforeDiscount: RoutePricing["beforeDiscount"];
    /**
     * سهم واسطه از نرخ لیر (کارمزد پنهان): قیمت روش با نرخ واسطه منهای همان با لیر بازار.
     * تا کرایه معلوم نیست، از روی مبلغ کالا. منفی یعنی نرخ واسطه ارزان‌تر از بازار است.
     */
    hiddenMarkup: number;
  } | null;
  warnings: PricingWarning[];
  /** «ارزش سفارش دارد؟»: نظر کوتاه استودیو با دلیل‌ها. */
  verdict: Verdict;
}

export interface SalePricing {
  /** هزینه‌ی ثابت جانبی و ذخیره‌ی ریسک (درصدی از قیمت روش). */
  sideCosts: { fixed: number; riskReserve: number };
  /** قیمت تمام‌شده = قیمت روش + هزینه‌های جانبی. */
  landedCost: number;
  /** سودی که به کار رفت و از کجا آمد. */
  margin: AppliedMargin;
  /** قیمت فروش تک‌فروشی، رُندشده رو به بالا طبق الگوی تنظیمات. */
  salePrice: number;
  /** سود = قیمت فروش − قیمت تمام‌شده. */
  profit: number;
  /** حاشیه‌ی سود واقعی = سود ÷ قیمت فروش، به درصد. */
  realMarginPercent: number;
  /** مبلغی که رُند کردن قیمت فروش به سود اضافه کرده. */
  roundingGain: number;
  /** قیمت به سقف «مبلغ کالا بدون تخفیف» خورد و پایین آمد. */
  cappedAtOriginal: boolean;
}

/**
 * سودی که برای یک کالا به کار رفت.
 * source: «product» سود همین کالا، «category» سود دسته، «tier» پله‌ی قیمت.
 */
export interface AppliedMargin extends Margin {
  source: MarginChoice["source"];
  /** سود اضافه‌ی تخفیف که روی درصد آمد؛ برای سود همین کالا همیشه صفر. */
  discountExtraBp: number;
  /** سود حساب‌شده کمتر از کف سود بود و کف سود جایش را گرفت. */
  floorApplied: boolean;
  /** پله‌ای که به کار رفت، فقط وقتی source برابر «tier» است. */
  tier?: AppliedTier;
}

/** پله‌ی سود با کفش: قیمت تمام‌شده بالای fromToman و تا upToToman. */
export interface AppliedTier extends MarginTier {
  fromToman: number;
}

/** یک پله‌ی سود همان‌طور که کاربر تایپ کرده؛ سقف پله‌ی آخر خالی است. */
export interface TierInput {
  upToToman: string;
  percent: string;
}

/** هشدار ساخت‌یافته‌ی قیمت‌گذاری، با شدت و متن فارسی آماده‌ی نمایش. */
export type PricingWarning =
  | { kind: "stale-route-rate"; severity: "red" | "orange"; ageDays: number; message: string }
  | { kind: "estimated-shipping"; severity: "orange"; message: string }
  | { kind: "high-markup"; severity: "orange"; message: string }
  | { kind: "above-original"; severity: "red"; message: string }
  | { kind: "own-margin-above-original"; severity: "orange"; message: string }
  | { kind: "market-moved"; severity: "orange"; movePercent: number; message: string };

/** آخرین نرخ یک روش فعال و سنش. */
export interface RouteRateStatus {
  routeId: string;
  routeName: string;
  latest: RouteRate | undefined;
  ageDays: number | null;
  warning?: PricingWarning;
  /** آخرین نرخ بازار (tgju) و اینکه نرخ واسطه چند درصد بالاتر از آن است. */
  market?: { toman: number; day: string; fetchedAt: string; gapPercent: number };
}

const faNumber = new Intl.NumberFormat("fa-IR");
const faDecimal1 = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const faDecimal = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });

/**
 * وزن حدودی کالای مایع (مثل عطر) از روی حجم، با شیشه و جعبه: ۱۵۰ گرم + ۲٫۵ گرم برای هر میل.
 * ۵۰ میل ≈ ۲۷۵ گرم، ۱۰۰ میل ≈ ۴۰۰ گرم. ورودی به دهم میل است.
 */
function weightFromVolume(deciMl: number): number {
  const BOTTLE_AND_BOX_GRAMS = 150;
  const GRAMS_PER_DECI_ML = 0.25; // ۲٫۵ گرم برای هر میل
  return BOTTLE_AND_BOX_GRAMS + Math.round(deciMl * GRAMS_PER_DECI_ML);
}

/** دسته‌هایی که وزنشان از روی حجم حدس زده می‌شود. */
const LIQUID_CATEGORIES = new Set(["perfume", "cologne"]);

// حساب داخلی به «هزارم تومان» و عدد صحیح است، تا خطای اعشار پیش نیاید.
const MILLI = 1000;
const toWholeToman = (milli: number) => Math.floor(milli / MILLI);

/** سقف درصدهای تنظیمات (به صدم درصد): ۲۰۰٪. */
const MAX_PERCENT_BP = 20_000;

const sortKeys = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** آف کمتر از این در پست ارزش گفتن ندارد. */
const MIN_POST_PERCENT_OFF = 5;
/** فاصله‌ی استعلام با فرمول تا این مقدار (تومان) یعنی ✓. */
const QUOTE_TOLERANCE = 1000;

/** کارت یک کالای مشابه که افزونه از صفحه‌ی Trendyol خوانده. */
export interface SimilarCard {
  title: string;
  link: string;
  sourcePrice: string;
  originalPrice?: string;
  categoryId?: string;
  brand?: string;
  rating?: string;
  reviews?: number;
  lowStock?: string;
  /** عکس کارت روی CDN خود Trendyol. */
  image?: string;
}

export interface SimilarOffer extends SimilarCard {
  categoryId: string;
  routeName: string;
  salePrice: number | null;
  profit: number | null;
  /** همین کالا با لیر بازار (tgju)؛ بدون نرخ بازار null. */
  market: MarketPrice | null;
  /** درصد آف قیمت فروش نسبت به مبلغ کالا بدون تخفیف (برای پست). */
  percentOff: number;
  discounted: boolean;
  verdict: Verdict;
}

/** از این درصد تخفیف Trendyol به بالا، کالای مشابه «تخفیف خورده» حساب می‌شود. */
const SIMILAR_DISCOUNT_SHARE = 0.2;
const VERDICT_RANK: Record<Verdict["level"], number> = { good: 0, ok: 1, check: 2, bad: 3 };

export function createStudio({ store, clock }: StudioDeps) {
  /** نرخ‌های بازار تا امروز، جدیدترین اول. */
  const marketRates = (today: string) => store.listMarketRates(60).filter((m) => m.day <= today);
  return {
    listCategories: () => store.listCategories(),

    getSettings: () => store.getSettings(),

    updateSettings(input: SettingsInput) {
      const current = store.getSettings();
      if (input.saleRounding !== undefined && !isSaleRounding(input.saleRounding)) {
        throw new UserError(`الگوی رُند کردن ناشناخته: ${input.saleRounding}`);
      }
      const percentBp = (raw: string | undefined, fallback: number, label: string) => {
        if (blank(raw)) return fallback;
        const bp = toMinorUnits(raw, 2);
        if (bp > MAX_PERCENT_BP) throw new UserError(`${label} نمی‌تواند بیش از ۲۰۰٪ باشد.`);
        return bp;
      };
      store.saveSettings({
        fixedSideCostToman: blank(input.fixedSideCostToman)
          ? current.fixedSideCostToman
          : toMinorUnits(input.fixedSideCostToman, 0),
        riskReserveBp: percentBp(input.riskReservePercent, current.riskReserveBp, "ذخیره‌ی ریسک"),
        saleRounding: isSaleRounding(input.saleRounding) ? input.saleRounding : current.saleRounding,
        marginTiers: input.marginTiers ? parseTiers(input.marginTiers) : current.marginTiers,
        minProfitToman: blank(input.minProfitToman)
          ? current.minProfitToman
          : toMinorUnits(input.minProfitToman, 0),
        discountExtraBp: percentBp(input.discountExtraPercent, current.discountExtraBp, "سود اضافه‌ی تخفیف"),
      });
    },

    /** سود مخصوص یک دسته را عوض می‌کند؛ اگر هر دو خانه خالی است، دسته به پله‌ها برمی‌گردد. */
    setCategoryMargin(categoryId: string, input: { percent: string; fixedToman: string }) {
      if (!store.listCategories().some((c) => c.id === categoryId)) {
        throw new UserError(`دسته‌ی ناشناخته: ${categoryId}`);
      }
      store.saveCategoryMargin(categoryId, parseMargin(input.percent, input.fixedToman));
    },

    getShop: () => store.getShop(),

    /** قیمت فروش و تمام‌شده‌ی همین لحظه برای فرم سفارش (روش اولی که قیمت فروش دارد). */
    orderDraft(input: PriceInput): { salePrice: number; landedCost: number } {
      const route = this.priceProduct(input).routes.find((r) => r.sale);
      if (!route?.sale) throw new UserError("این کالا هنوز قیمت فروش ندارد (کرایه‌اش استعلامی است).");
      return { salePrice: route.sale.salePrice, landedCost: route.sale.landedCost };
    },

    /** ثبت سفارش مشتری؛ شناسه‌اش را برمی‌گرداند. */
    createOrder(input: OrderInput): number {
      const customer = (input.customer ?? "").trim();
      if (!customer) throw new UserError("اسم مشتری را بنویس.");
      const link = (input.link ?? "").trim();
      if (link && !/^https?:\/\//i.test(link)) throw new UserError("لینک کالا باید با http یا https شروع شود.");
      const quantity = toMinorUnits(blank(input.quantity) ? "1" : input.quantity, 0);
      if (quantity < 1 || quantity > 99) throw new UserError("تعداد باید بین ۱ و ۹۹ باشد.");
      const salePrice = toMinorUnits(input.salePrice, 0);
      if (salePrice <= 0) throw new UserError("قیمت فروش را بنویس.");
      const deposit = blank(input.deposit) ? 0 : toMinorUnits(input.deposit, 0);
      const text = (v: string | undefined, max: number) => (v ?? "").trim().slice(0, max);
      return store.insertOrder({
        createdAt: clock().toISOString(),
        title: text(input.title, 200),
        link,
        categoryId: text(input.categoryId, 40),
        customer: customer.slice(0, 80),
        contact: text(input.contact, 80),
        size: text(input.size, 20),
        color: text(input.color, 40),
        quantity,
        salePrice,
        landedCost: Math.max(0, Math.round(input.landedCost || 0)),
        deposit,
        paid: 0,
        status: "new",
        note: text(input.note, 300),
      });
    },

    /** سفارش‌ها، جدیدترین اول، با مانده‌ی هر کدام؛ با customer فقط سفارش‌های همان مشتری. */
    listOrders(filter: { customer?: string } = {}): (Order & { remaining: number; customerKey: string })[] {
      return store
        .listOrders()
        .filter((o) => filter.customer === undefined || customerKey(o) === filter.customer)
        .map((o) => ({ ...o, remaining: o.salePrice * o.quantity - o.deposit - o.paid, customerKey: customerKey(o) }));
    },

    /** مشتری‌ها، آخرین خرید اول. سفارش‌های لغوشده در جمع‌ها و سایزها نمی‌آیند. */
    customers(): CustomerView[] {
      const byKey = new Map<string, CustomerView>();
      for (const o of this.listOrders()) {
        const key = o.customerKey;
        let c = byKey.get(key);
        if (!c) {
          c = { key, name: o.customer, contact: o.contact, orders: 0, spent: 0, remaining: 0, sizes: [], lastAt: o.createdAt };
          byKey.set(key, c);
        }
        if (o.status === "cancelled") continue;
        c.orders += 1;
        c.spent += o.salePrice * o.quantity;
        c.remaining += o.remaining;
        if (o.size && !c.sizes.includes(o.size)) c.sizes.push(o.size);
      }
      return [...byKey.values()];
    },

    /** پیام آماده برای مشتری، مناسب وضعیت سفارش. */
    customerMessage(id: number): string {
      const o = this.listOrders().find((x) => x.id === id);
      if (!o) throw new UserError("این سفارش پیدا نشد.");
      const shop = store.getShop();
      const fa = new Intl.NumberFormat("fa-IR");
      const money = (n: number) => `${fa.format(n)} تومان`;
      const item = [o.title || "سفارشت", o.size && `سایز ${o.size}`, o.color, o.quantity > 1 && `(${fa.format(o.quantity)} عدد)`].filter(Boolean).join(" ");
      const hi = `سلام ${o.customer} عزیز 🌸`;
      const due = o.remaining > 0 ? `مانده: ${money(o.remaining)}` : "";
      const body: Record<OrderStatus, string[]> = {
        new: [
          hi,
          "سفارشت ثبت شد:",
          item,
          `مبلغ کل: ${money(o.salePrice * o.quantity)}`,
          o.deposit + o.paid > 0 ? `پرداخت‌شده: ${money(o.deposit + o.paid)}` : "",
          due,
          "به‌محض خرید خبرت می‌کنم.",
        ],
        ordered: [hi, `${item} از ترکیه خریداری شد ✅`, "معمولاً تا ۱۰ روز کاری می‌رسه؛ به‌محض رسیدن خبرت می‌کنم."],
        shipping: [hi, `${item} در راهه 🚚`, "به‌محض رسیدن خبرت می‌کنم."],
        arrived: [
          hi,
          `خبر خوب! ${item} رسید 🎉`,
          due,
          `برای تحویل${shop.city ? ` حضوری در ${shop.city}` : " حضوری"} یا ارسال با تیپاکس هماهنگ کنیم؟`,
        ],
        delivered: [hi, "ممنون که از ما خرید کردی 💛", "اگه راضی بودی، خوشحال می‌شیم عکس یا نظرت رو برامون بفرستی."],
        cancelled: [
          hi,
          `سفارش ${item} لغو شد.`,
          o.deposit + o.paid > 0 ? `پولی که داده بودی (${money(o.deposit + o.paid)}) برمی‌گرده.` : "",
        ],
      };
      return [...body[o.status], shop.pageName ? `\n${shop.pageName}` : ""].filter(Boolean).join("\n");
    },

    /** مشتری پول داد؛ مبلغ خالی یعنی همه‌ی مانده. */
    recordPayment(id: number, amount: string) {
      const o = this.listOrders().find((x) => x.id === id);
      if (!o) throw new UserError("این سفارش پیدا نشد.");
      if (o.remaining <= 0) throw new UserError("این سفارش مانده‌ای ندارد.");
      const value = blank(amount) ? o.remaining : toMinorUnits(amount, 0);
      if (value <= 0) throw new UserError("مبلغ باید بیشتر از صفر باشد.");
      if (value > o.remaining) throw new UserError("مبلغ از مانده‌ی این سفارش بیشتر است.");
      store.addOrderPayment(id, value);
    },

    setOrderStatus(id: number, status: string) {
      if (!(ORDER_STATUSES as readonly string[]).includes(status)) throw new UserError(`وضعیت ناشناخته: ${status}`);
      store.setOrderStatus(id, status as OrderStatus);
    },

    deleteOrder: (id: number) => store.deleteOrder(id),

    /** پیام آماده برای واسطه: همه‌ی سفارش‌های «ثبت شد»، قدیمی‌ترین اول. */
    intermediaryMessage(): { text: string; ids: number[] } {
      const fresh = store.listOrders().filter((o) => o.status === "new").reverse();
      const fa = new Intl.NumberFormat("fa-IR");
      const items = fresh.map((o, i) =>
        [
          `${fa.format(i + 1)}) ${o.title || "کالا"}`,
          o.link && `لینک: ${o.link}`,
          [o.size && `سایز: ${o.size}`, o.color && `رنگ: ${o.color}`, `تعداد: ${fa.format(o.quantity)}`].filter(Boolean).join(" | "),
        ]
          .filter(Boolean)
          .join("\n"),
      );
      return { text: items.length ? `سلام، سفارش‌های جدید:\n\n${items.join("\n\n")}` : "", ids: fresh.map((o) => o.id) };
    },

    /** سفارش‌هایی که برای واسطه فرستاده شدند. */
    markOrdered(ids: number[]) {
      const fresh = new Set(store.listOrders().filter((o) => o.status === "new").map((o) => o.id));
      for (const id of ids) if (fresh.has(id)) store.setOrderStatus(id, "ordered");
    },

    /** جمع ماه شمسی جاری (وقت تهران): سفارش‌های لغونشده. */
    monthSummary() {
      const month = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", year: "numeric", month: "long" });
      // «آذر ۱۴۰۵»: اسم ماه، بعد سال.
      const label = (d: Date) => {
        const parts = month.formatToParts(d);
        return `${parts.find((p) => p.type === "month")!.value} ${parts.find((p) => p.type === "year")!.value}`;
      };
      const current = label(clock());
      const list = store.listOrders().filter((o) => o.status !== "cancelled" && label(new Date(o.createdAt)) === current);
      const sum = (f: (o: Order) => number) => list.reduce((a, o) => a + f(o), 0);
      const sales = sum((o) => o.salePrice * o.quantity);
      const received = sum((o) => o.deposit + o.paid);
      return {
        month: current,
        orders: list.length,
        sales,
        profit: sum((o) => (o.salePrice - o.landedCost) * o.quantity),
        received,
        remaining: sales - received,
      };
    },

    /** مشخصات صفحه؛ هر خانه تا ۶۰ نویسه، خالی یعنی روی استوری نیاید. */
    saveShop(input: ShopProfile) {
      const clean = (v: string) => (v ?? "").trim().slice(0, 60);
      store.saveShop({
        pageName: clean(input.pageName),
        instagram: clean(input.instagram),
        contact: clean(input.contact),
        city: clean(input.city),
      });
    },

    /**
     * قیمتی که امروز برای این کالا دیده شد (از افزونه). شناسه‌ی کالا از لینک («-p-123») است،
     * پس رنگ‌ها و صفحه‌ی نظرها جدا یا خراب حساب نمی‌شوند. قیمت خراب ثبت نمی‌شود.
     */
    notePrice(link: string, sourcePrice: string) {
      const key = trendyolProductKey(link);
      if (!key) return;
      let kurus: number;
      try {
        kurus = toMinorUnits(sourcePrice, 2);
      } catch (e) {
        if (e instanceof UserError) return;
        throw e;
      }
      if (kurus > 0) store.recordPriceSeen(key, tehranDate(clock()), kurus);
    },

    /** قیمت‌های روزهای قبل از امروز، جدیدترین اول (لیر). */
    priceHistory(link: string): { daysAgo: number; price: number }[] {
      const key = trendyolProductKey(link);
      if (!key) return [];
      const today = tehranDate(clock());
      return store
        .listPriceSeen(key, 60)
        .filter((s) => s.day < today)
        .map((s) => ({ daysAgo: daysBetween(s.day, today), price: s.priceKurus / 100 }));
    },

    /** آخرین نرخ هر روش فعال و سن آن به روز (به وقت تهران). */
    routeRateStatus(): RouteRateStatus[] {
      const today = tehranDate(clock());
      const markets = marketRates(today);
      const market = markets[0];
      return store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          const latest = store.latestRouteRate(route.id, today);
          const warning = latest && rateWarning(latest, today, markets);
          return {
            routeId: route.id,
            routeName: route.name,
            latest,
            ageDays: latest ? daysBetween(latest.date, today) : null,
            ...(warning ? { warning } : {}),
            ...(market
              ? {
                  market: {
                    ...market,
                    gapPercent: latest ? Math.round(((latest.toman - market.toman) / market.toman) * 100) : 0,
                  },
                }
              : {}),
          };
        });
    },

    /** تاریخچه‌ی نرخ‌های یک روش، جدیدترین اول؛ همه نگه داشته می‌شوند، اینجا فقط تعداد آخرشان. */
    routeRateHistory: (routeId: string, limit = 10) => store.listRouteRates(routeId, limit),

    /** نرخ لیر بازار آزاد (tgju) را برای امروز ثبت می‌کند؛ تومان برای هر لیر. */
    recordMarketRate(toman: number) {
      if (!Number.isInteger(toman) || toman <= 0) throw new UserError("نرخ بازار باید عدد مثبت باشد.");
      const now = clock();
      store.saveMarketRate({ day: tehranDate(now), toman, fetchedAt: now.toISOString() });
    },

    /** قیمتی که واسطه برای یک کالای ذخیره‌شده گفته؛ روز خالی یعنی امروز. */
    recordQuote(productId: number, q: { amount: string; day?: string; shippingFee?: string }): number {
      if (!store.getProduct(productId)) throw new UserError("این کالا پیدا نشد.");
      const amount = toMinorUnits(q.amount, 0);
      if (amount <= 0) throw new UserError("مبلغی که واسطه گفته را بنویس.");
      const today = tehranDate(clock());
      const day = blank(q.day) ? today : q.day.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) throw new UserError("تاریخ استعلام درست نیست.");
      const shippingFee = blank(q.shippingFee) ? null : toMinorUnits(q.shippingFee, 0);
      if (shippingFee !== null && shippingFee < 0) throw new UserError("کرایه نمی‌تواند منفی باشد.");
      const route = store.listRoutes().find((r) => r.active);
      if (!route) throw new UserError("هیچ روش خرید فعالی نیست.");
      return store.insertQuote({ productId, routeId: route.id, day, amount, shippingFee, createdAt: clock().toISOString() });
    },

    /** همه‌ی استعلام‌ها، جدیدترین اول، با مقایسه با فرمول (نرخ روش همان روز، بدون هزینه‌های جانبی). */
    listQuotes(filter: { productId?: number } = {}): QuoteView[] {
      return store
        .listQuotes()
        .filter((q) => filter.productId === undefined || q.productId === filter.productId)
        .flatMap((q) => {
          const p = store.getProduct(q.productId);
          if (!p) return [];
          let expected: number | null = null;
          try {
            const input = { ...(p.input as unknown as PriceInput) };
            if (q.shippingFee !== null) input.shippingFeeToman = String(q.shippingFee);
            expected = this.priceProduct(input, { on: q.day }).routes.find((r) => r.routeId === q.routeId)?.routePrice ?? null;
          } catch (e) {
            if (!(e instanceof UserError)) throw e;
          }
          const gap = expected === null ? null : q.amount - expected;
          const status: QuoteView["status"] = gap === null ? "unknown" : Math.abs(gap) <= QUOTE_TOLERANCE ? "ok" : "off";
          return [{ ...q, productTitle: p.title || "بی‌نام", link: p.link, expected, gap, status }];
        });
    },

    deleteQuote: (id: number) => store.deleteQuote(id),

    /** دسته‌هایی که میانگین وزن واقعی کالاهایشان (دست‌کم دو تا) ۱۰٪ یا بیشتر با وزن پیش‌فرض فرق دارد. */
    weightSuggestions(): WeightSuggestion[] {
      const weights = new Map<string, number[]>();
      for (const p of store.listProducts()) {
        const w = p.input.weightKg;
        if (typeof w !== "string" || blank(w)) continue;
        const grams = toMinorUnits(w, 3);
        if (grams > 0) weights.set(p.categoryId, [...(weights.get(p.categoryId) ?? []), grams]);
      }
      return store.listCategories().flatMap((c) => {
        const list = weights.get(c.id) ?? [];
        if (list.length < 2) return [];
        const averageGrams = Math.round(list.reduce((a, b) => a + b, 0) / list.length / 10) * 10;
        const current = c.defaultWeightGrams ?? null;
        if (current !== null && Math.abs(averageGrams - current) < current * 0.1) return [];
        return [{ categoryId: c.id, categoryName: c.name, currentGrams: current, averageGrams, samples: list.length }];
      });
    },

    /** وزن پیشنهادی دسته را به‌جای وزن پیش‌فرض می‌گذارد (فقط با تأیید کاربر). */
    applyWeightSuggestion(categoryId: string) {
      const s = this.weightSuggestions().find((x) => x.categoryId === categoryId);
      if (!s) throw new UserError("برای این دسته پیشنهاد وزنی نیست.");
      store.saveCategoryWeight(categoryId, s.averageGrams);
    },

    /** نرخ روش امروز (به وقت تهران) را ثبت می‌کند. */
    setRouteRate(routeId: string, rawToman: string) {
      if (!store.listRoutes().some((r) => r.id === routeId && r.active)) {
        throw new UserError(`روش خرید فعالی با این شناسه نیست: ${routeId}`);
      }
      const toman = toMinorUnits(rawToman, 0);
      if (toman <= 0) throw new UserError("نرخ باید بیشتر از صفر باشد.");
      store.saveRouteRate({ routeId, date: tehranDate(clock()), toman });
    },

    /** کالا را با قیمت‌های همین لحظه ذخیره می‌کند؛ اگر حساب نشود، ذخیره هم نمی‌شود. */
    saveProduct(p: ProductInput): number {
      return store.insertProduct(this.snapshotProduct(p));
    },

    /**
     * ویرایش کالا؛ شناسه همان می‌ماند. اگر ورودی‌های قیمت عوض شده، با نرخ امروز دوباره حساب می‌شود.
     * اگر فقط اسم، لینک یا یادداشت عوض شده، تاریخ و قیمت ذخیره‌شده (قیمتی که به مشتری گفته شده) می‌ماند.
     */
    updateProduct(id: number, p: ProductInput) {
      const old = store.getProduct(id);
      if (!old) throw new UserError("این کالا پیدا نشد.");
      const fresh = this.snapshotProduct(p);
      const samePricing = JSON.stringify(sortKeys(fresh.input)) === JSON.stringify(sortKeys(old.input));
      store.replaceProduct(
        samePricing ? { ...fresh, id, savedAt: old.savedAt, saved: old.saved } : { ...fresh, id },
      );
    },

    deleteProduct: (id: number) => store.deleteProduct(id),

    /**
     * افزونه یک کالای Trendyol را باز کرده: کالاهای ذخیره‌شده‌ی همان کالا (همان «-p-شناسه») برند، عکس‌ها
     * و نشانه‌های تازه را می‌گیرند. قیمت، تاریخ و یادداشت دست نمی‌خورد؛ بدون عکس تازه، کاری نمی‌کند.
     */
    refreshExtra(link: string, extra: ProductExtra) {
      const key = trendyolProductKey(link);
      const fresh = cleanExtra(extra);
      if (!key || !fresh.images) return;
      for (const p of store.listProducts()) {
        if (trendyolProductKey(p.link) !== key) continue;
        if (JSON.stringify(p.extra) === JSON.stringify(fresh)) continue;
        store.replaceProduct({ ...p, extra: fresh });
      }
    },

    getProduct(id: number): ProductView | undefined {
      const p = store.getProduct(id);
      return p ? this.withToday(p) : undefined;
    },

    /** کالاها، جدیدترین اول؛ با جست‌وجو در عنوان، یادداشت و لینک، و فیلتر دسته. */
    listProducts(filter: { query?: string; categoryId?: string } = {}): ProductView[] {
      const q = normalize(filter.query ?? "");
      return store
        .listProducts()
        .filter((p) => !filter.categoryId || p.categoryId === filter.categoryId)
        .filter((p) => !q || normalize(`${p.title} ${p.note} ${p.link}`).includes(q))
        .map((p) => this.withToday(p));
    },

    snapshotProduct(p: ProductInput): Omit<StoredProduct, "id"> {
      const link = p.link.trim();
      if (link && !/^https?:\/\//i.test(link)) throw new UserError("لینک کالا باید با http یا https شروع شود.");
      const routes = this.priceProduct(p.input).routes;
      const input = Object.fromEntries(
        Object.entries(p.input).filter(([, v]) => v !== undefined && v !== ""),
      ) as Record<string, string | boolean>;
      return {
        savedAt: clock().toISOString(),
        categoryId: p.input.categoryId,
        title: p.title.trim(),
        link,
        note: p.note.trim(),
        bestSizes: (p.bestSizes ?? "").trim().slice(0, 40),
        extra: cleanExtra(p.extra),
        input,
        saved: routes.map(toSavedRoutePrice),
      };
    },

    withToday(p: StoredProduct): ProductView {
      let today: SavedRoutePrice[] = [];
      let todayMarket: MarketPrice[] = [];
      try {
        const routes = this.priceProduct(p.input as unknown as PriceInput).routes;
        today = routes.map(toSavedRoutePrice);
        todayMarket = routes.flatMap(toMarketPrice);
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
      }
      return { ...p, input: p.input as ProductView["input"], today, todayMarket };
    },

    /**
     * کالاهای مشابه همان صفحه‌ی Trendyol: هر کدام با روش اول قیمت‌گذاری می‌شود و
     * بهترین‌ها (نظر استودیو، بعد درصد آف، بعد سود) اول می‌آیند.
     * تخفیف ۲۰٪ یا بیشتر خودش «تخفیف خورده» حساب می‌شود. کالای بی‌دسته یا خراب کنار می‌رود.
     */
    compareSimilar(cards: SimilarCard[]): SimilarOffer[] {
      const offers: SimilarOffer[] = [];
      for (const card of cards) {
        if (!card.categoryId) continue;
        try {
          const price = Number(card.sourcePrice);
          const was = Number(card.originalPrice);
          const discounted = was > price && (was - price) / was >= SIMILAR_DISCOUNT_SHARE;
          const input: PriceInput = { sourcePrice: card.sourcePrice, categoryId: card.categoryId, discounted };
          if (card.originalPrice) input.originalPrice = card.originalPrice;
          const routes = this.priceProduct(input).routes;
          const route = routes.find((r) => r.sale) ?? routes[0];
          if (!route) continue;
          offers.push({
            ...card,
            categoryId: card.categoryId,
            routeName: route.routeName,
            salePrice: route.sale?.salePrice ?? null,
            profit: route.sale?.profit ?? null,
            market: toMarketPrice(route)[0] ?? null,
            percentOff: route.beforeDiscount?.percentOff ?? 0,
            discounted,
            verdict: route.verdict,
          });
        } catch (e) {
          if (!(e instanceof UserError)) throw e;
        }
      }
      return offers.sort(
        (a, b) =>
          VERDICT_RANK[a.verdict.level] - VERDICT_RANK[b.verdict.level] ||
          b.percentOff - a.percentOff ||
          (b.profit ?? 0) - (a.profit ?? 0),
      );
    },

    /** قیمت یک کالا با همه‌ی روش‌ها؛ با on، با نرخ روش همان روز (برای مقایسه‌ی استعلام). */
    priceProduct(input: PriceInput, opts: { on?: string } = {}) {
      const today = opts.on ?? tehranDate(clock());
      const markets = marketRates(today);
      const kurus = toMinorUnits(input.sourcePrice, 2);
      if (kurus <= 0) throw new UserError("قیمت باید بیشتر از صفر باشد.");
      const originalKurus = blank(input.originalPrice) ? 0 : toMinorUnits(input.originalPrice, 2);
      const category = store.listCategories().find((c) => c.id === input.categoryId);
      if (!category) throw new UserError(`دسته‌ی ناشناخته: ${input.categoryId}`);
      const settings = store.getSettings();
      // اگر کاربر برای همین کالا درصد یا مبلغ نوشته، فقط همان حساب می‌شود (خانه‌ی خالی = صفر).
      const ownMargin = parseMargin(input.marginPercent, input.marginFixedToman);
      const choice: MarginChoice = ownMargin
        ? { source: "product", margin: ownMargin }
        : category.margin
          ? { source: "category", margin: category.margin }
          : { source: "tier" };
      if (!blank(input.weightKg) && toMinorUnits(input.weightKg, 3) <= 0) {
        throw new UserError("وزن باید بیشتر از صفر باشد؛ اگر نمی‌دانی، خالی بگذار.");
      }
      if (!blank(input.volumeMl) && toMinorUnits(input.volumeMl, 1) <= 0) {
        throw new UserError("حجم باید بیشتر از صفر باشد؛ اگر نمی‌دانی، خالی بگذار.");
      }
      const manualShipping = blank(input.shippingFeeToman) ? undefined : toMinorUnits(input.shippingFeeToman, 0);
      if (manualShipping !== undefined && manualShipping < 0) throw new UserError("کرایه نمی‌تواند منفی باشد.");
      const weightGrams = !blank(input.weightKg)
        ? toMinorUnits(input.weightKg, 3)
        : !blank(input.volumeMl) && LIQUID_CATEGORIES.has(category.id)
          ? weightFromVolume(toMinorUnits(input.volumeMl, 1))
          : category.defaultWeightGrams;

      /** حساب یک روش با یک نرخ لیر (نرخ واسطه، یا لیر بازار برای مقایسه). */
      const priceAt = (route: PurchaseRoute, tariff: ShippingTariff, rateToman: number) => {
          // کوروش × تومان‌برای‌هر‌لیر = صدم تومان؛ × ۱۰ = هزارم تومان.
          const goodsMilli = kurus * rateToman * 10;
          const warnings: PricingWarning[] = [];
          const base = {
            goodsToman: toWholeToman(goodsMilli),
            originalGoodsToman: originalKurus > kurus ? toWholeToman(originalKurus * rateToman * 10) : null,
          };
          if (manualShipping === undefined && tariff.kind === "quote" && tariff.estimateTomanPerKg === undefined) {
            return {
              ...base,
              shippingFee: null,
              routePrice: null,
              awaitingShippingQuote: true,
              shippingEstimated: false,
              sale: null,
              beforeDiscount: null,
              warnings,
            };
          }
          const shippingEstimated = manualShipping === undefined && tariff.kind === "quote";
          let shippingMilli: number;
          if (manualShipping !== undefined) {
            shippingMilli = manualShipping * MILLI;
          } else if (tariff.kind === "per-item") {
            shippingMilli = tariff.tomanPerItem * MILLI;
          } else {
            if (weightGrams === undefined) throw new UserError(`وزن «${category.name}» معلوم نیست`);
            const perKg = tariff.kind === "quote" ? tariff.estimateTomanPerKg! : tariff.tomanPerKg;
            shippingMilli = perKg * weightGrams; // تومان‌برای‌هر‌کیلو × گرم = هزارم تومان
            if (shippingEstimated) {
              warnings.push({
                kind: "estimated-shipping",
                severity: "orange",
                message: `کرایه‌ی «${category.name}» استعلامی است؛ این قیمت تخمینی است (کیلویی ${faNumber.format(perKg)} تومان، وزن حدود ${faDecimal.format(weightGrams / 1000)} کیلو). از واسطه استعلام بگیر.`,
              });
            }
          }
          const step = route.roundDownTo * MILLI;
          const routePrice = toWholeToman(Math.floor((goodsMilli + shippingMilli) / step) * step);
          const discounted = input.discounted ?? false;
          let sale = priceSale(routePrice, choice, discounted, settings);
          let beforeDiscount: RoutePricing["beforeDiscount"] = null;
          if (originalKurus > kurus) {
            const originalGoods = toWholeToman(originalKurus * rateToman * 10);
            // سقف «قیمت بی‌تخفیف» فقط برای سود خودکار است؛ سودی که کاربر برای همین کالا نوشته، همان می‌ماند.
            const own = choice.source === "product";
            const { aboveOriginal, ...capped } = own
              ? { ...sale, aboveOriginal: false }
              : capAtOriginal(sale, originalGoods, settings);
            sale = capped;
            if (own && sale.salePrice > roundDownSalePrice(originalGoods, settings.saleRounding)) {
              warnings.push({
                kind: "own-margin-above-original",
                severity: "orange",
                message: "با سود دلخواه تو، قیمتت از قیمت بی‌تخفیف همین کالا بالاتر است؛ در پست «تخفیف» ننویس.",
              });
            }
            if (aboveOriginal) {
              warnings.push({
                kind: "above-original",
                severity: "red",
                message: "تخفیف این کالا آن‌قدر کم است که زیر قیمت بی‌حراجش کف سود نمی‌ماند؛ قیمتت از قیمت اصلی کالا بالاتر است. فروختنش به‌عنوان حراج نمی‌صرفد.",
              });
            }
            // قیمت قبل در پست همان قیمتی است که مشتری در لینک می‌بیند (به تومان، رو به پایین به هزار).
            const beforePrice = Math.floor(originalGoods / 1000) * 1000;
            const percentOff = Math.floor((1 - sale.salePrice / beforePrice) * 100);
            if (percentOff >= MIN_POST_PERCENT_OFF) beforeDiscount = { price: beforePrice, percentOff };
          }
          // کالای ارزان با کف سود از رقبا گران‌تر درمی‌آید. کالای حراجی برند استثناست: سود بالا آنجا طبیعی است.
          if (!discounted && sale.profit * 2 > sale.landedCost) {
            warnings.push({
              kind: "high-markup",
              severity: "orange",
              message: "سود این کالا از نصف قیمت تمام‌شده بیشتر است؛ احتمالاً از رقبا گران‌تر درمی‌آیی. اگر برند معروف در حراج است، تیک «تخفیف خورده» را بزن.",
            });
          }
          return {
            ...base,
            shippingFee: toWholeToman(shippingMilli),
            routePrice,
            awaitingShippingQuote: false,
            shippingEstimated,
            sale,
            beforeDiscount,
            warnings,
          };
      };

      const routes: Omit<RoutePricing, "verdict">[] = store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          // ticket ۰۹: وقتی چند روش هست، خطای یک روش نباید قیمت بقیه را خراب کند.
          const rate = store.latestRouteRate(route.id, today);
          if (!rate) throw new UserError(`برای «${route.name}» هیچ نرخی ثبت نشده`);
          const tariff = route.tariffs[category.id];
          if (!tariff) throw new UserError(`«${route.name}» برای «${category.name}» تعرفه ندارد`);

          const market = markets[0];
          const main = priceAt(route, tariff, rate.toman);
          const alt = market ? priceAt(route, tariff, market.toman) : null;
          const stale = rateWarning(rate, today, markets);
          const { warnings, ...pricing } = main;
          return {
            routeId: route.id,
            routeName: route.name,
            routeRate: { toman: rate.toman, date: rate.date },
            ...pricing,
            warnings: stale ? [stale, ...warnings] : warnings,
            atMarket:
              alt && market
                ? {
                    rate: market.toman,
                    day: market.day,
                    goodsToman: alt.goodsToman,
                    routePrice: alt.routePrice,
                    sale: alt.sale,
                    beforeDiscount: alt.beforeDiscount,
                    hiddenMarkup:
                      pricing.routePrice !== null && alt.routePrice !== null
                        ? pricing.routePrice - alt.routePrice
                        : pricing.goodsToman - alt.goodsToman,
                  }
                : null,
          };
        });
      const flags = { flash: input.flash === true, discounted: input.discounted === true };
      return {
        routes: routes.map((r) => ({ ...r, verdict: assessRoute(r, settings, flags) })),
      };
    },
  };
}

function toSavedRoutePrice(r: RoutePricing): SavedRoutePrice {
  return {
    routeId: r.routeId,
    routeName: r.routeName,
    routeRate: r.routeRate.toman,
    rateDate: r.routeRate.date,
    routePrice: r.routePrice,
    landedCost: r.sale?.landedCost ?? null,
    salePrice: r.sale?.salePrice ?? null,
    profit: r.sale?.profit ?? null,
  };
}

/** برای جست‌وجو: حروف کوچک، با İ و ı ترکی برابر i. */
/** یک مشتری: با آیدی یا شماره، اگر نیست با اسم. */
function customerKey(o: Pick<Order, "customer" | "contact">): string {
  const contact = normalize(o.contact).replace(/\s+/g, "");
  return contact ? `c:${contact}` : `n:${normalize(o.customer).replace(/\s+/g, " ")}`;
}

function normalize(s: string): string {
  return s.replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i").trim();
}

/** سود تایپ‌شده (درصد و مبلغ ثابت)؛ اگر هر دو خالی است null، وگرنه خانه‌ی خالی صفر است. */
function parseMargin(percent: string | undefined, fixedToman: string | undefined): Margin | null {
  if (blank(percent) && blank(fixedToman)) return null;
  return {
    percentBp: blank(percent) ? 0 : toMinorUnits(percent, 2),
    fixedToman: blank(fixedToman) ? 0 : toMinorUnits(fixedToman, 0),
  };
}

/** پله‌های تایپ‌شده را می‌خواند: سقف‌ها صعودی، و پله‌ی آخر بی‌سقف. */
function parseTiers(raw: TierInput[]): MarginTier[] {
  if (raw.length === 0) throw new UserError("دست‌کم یک پله‌ی سود لازم است.");
  const tiers = raw.map((t, i) => {
    const last = i === raw.length - 1;
    if (last !== blank(t.upToToman)) {
      throw new UserError("فقط سقف پله‌ی آخر خالی می‌ماند؛ بقیه‌ی پله‌ها سقف لازم دارند.");
    }
    return {
      upToToman: last ? null : toMinorUnits(t.upToToman, 0),
      percentBp: toMinorUnits(t.percent, 2),
    };
  });
  for (let i = 0; i < tiers.length - 1; i++) {
    if (tiers[i]!.upToToman! <= (tiers[i - 1]?.upToToman ?? 0)) {
      throw new UserError("سقف هر پله باید از پله‌ی قبلی بیشتر باشد.");
    }
  }
  return tiers;
}

/** نرخ بازار تا این حد جابه‌جا شود، نرخ واسطه احتمالاً عوض شده. */
const MARKET_MOVE_PERCENT = 2;

/**
 * هشدار نرخ واسطه. وقتی نرخ بازار تازه هست، فقط اگر بازار از روز ثبت نرخ واسطه
 * ۲٪ یا بیشتر جابه‌جا شده هشدار می‌دهد (لازم نیست هر روز نرخ زد). بدون نرخ بازار تازه، هشدار سن نرخ.
 */
function rateWarning(rate: RouteRate, today: string, markets: MarketRate[]): PricingWarning | undefined {
  const latest = markets[0];
  // نرخ بازار همان روز (یا پیش از آن)؛ اگر نیست، معلوم نیست بازار از آن روز چقدر رفته.
  const base = markets.find((m) => m.day <= rate.date);
  if (!latest || !base || daysBetween(latest.day, today) > 1) return staleRateWarning(rate.date, today);
  const movePercent = Math.round(((latest.toman - base.toman) / base.toman) * 1000) / 10;
  if (Math.abs(movePercent) < MARKET_MOVE_PERCENT) return undefined;
  const dir = movePercent > 0 ? "بالا رفته" : "پایین آمده";
  return {
    kind: "market-moved",
    severity: "orange",
    movePercent,
    message: `لیر بازار از روز ثبت این نرخ ${faDecimal1.format(Math.abs(movePercent))}٪ ${dir}؛ نرخ تازه را از واسطه بپرس.`,
  };
}

function staleRateWarning(rateDate: string, today: string): PricingWarning | undefined {
  const ageDays = daysBetween(rateDate, today);
  if (ageDays <= 0) return undefined;
  return {
    kind: "stale-route-rate",
    severity: "red",
    ageDays,
    message: `نرخ امروز وارد نشده؛ آخرین نرخ مال ${faNumber.format(ageDays)} روز پیش است.`,
  };
}

/** شناسه‌ی کالای Trendyol در لینک: «…-p-1206491489». */
function trendyolProductKey(link: string): string | undefined {
  return /^https:\/\/www\.trendyol\.com\/[^?#]*-p-(\d+)/.exec(link)?.[1];
}

/** فقط خانه‌های پر، با سقف اندازه (ورودی از افزونه است). */
function cleanExtra(e: ProductExtra | undefined): ProductExtra {
  const out: ProductExtra = {};
  if (e?.brand?.trim()) out.brand = e.brand.trim().slice(0, 60);
  if (e?.images?.trim()) out.images = e.images.trim().slice(0, 2000);
  if (e?.facts?.trim()) out.facts = e.facts.trim().slice(0, 20000);
  return out;
}
