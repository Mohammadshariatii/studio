import type { ShopProfile } from "./story.ts";
// مدل دامنه‌ی استودیو. اسم‌ها طبق GLOSSARY.md است.

/** تعرفه‌ی کرایه‌ی یک دسته در یک روش خرید. مبالغ به تومان. */
export type ShippingTariff =
  | { kind: "per-kg"; tomanPerKg: number }
  | { kind: "per-item"; tomanPerItem: number }
  /**
   * استعلامی: کرایه‌ی قطعی را واسطه جدا می‌گوید. اگر estimateTomanPerKg هست،
   * تا آن موقع کرایه‌ی تخمینی کیلویی با همین مبلغ حساب می‌شود.
   */
  | { kind: "quote"; estimateTomanPerKg?: number };

export interface Category {
  id: string;
  name: string;
  /** وزن پیش‌فرض به گرم؛ برای دسته‌های دانه‌ای و استعلامی ممکن است نباشد. */
  defaultWeightGrams?: number;
  /** سود مخصوص این دسته؛ اگر نیست، سود از پله‌های قیمت می‌آید. */
  margin?: Margin;
}

/**
 * حاشیه‌ی سود: درصدی روی قیمت تمام‌شده (درصد افزوده، markup) به‌اضافه‌ی مبلغ ثابت.
 * درصد به «صدم درصد» نگه داشته می‌شود تا عدد صحیح بماند: ۲۰٪ = ۲۰۰۰.
 */
export interface Margin {
  percentBp: number;
  fixedToman: number;
}

/** الگوی رُند کردن قیمت فروش رو به بالا. */
export const SALE_ROUNDINGS = ["490-990", "990"] as const;
export type SaleRounding = (typeof SALE_ROUNDINGS)[number];
export const isSaleRounding = (v: unknown): v is SaleRounding =>
  SALE_ROUNDINGS.includes(v as SaleRounding);

/**
 * یک پله‌ی سود: کالایی که قیمت تمام‌شده‌اش تا این سقف است، این درصد سود می‌گیرد.
 * سقف پله‌ی آخر null است (بی‌سقف).
 */
export interface MarginTier {
  upToToman: number | null;
  percentBp: number;
}

/** تنظیمات کلی قیمت‌گذاری. */
export interface PricingSettings {
  /** هزینه‌ی ثابت جانبی هر کالا (مثلاً بسته‌بندی)، تومان. */
  fixedSideCostToman: number;
  /** ذخیره‌ی ریسک، صدم درصد روی قیمت روش. */
  riskReserveBp: number;
  saleRounding: SaleRounding;
  /** پله‌های سود، از ارزان به گران؛ پله‌ی آخر بی‌سقف است. */
  marginTiers: MarginTier[];
  /** کف سود: سود هر کالا (با سود دسته یا پله‌ها) کمتر از این نمی‌شود، تومان. */
  minProfitToman: number;
  /** سود اضافه برای کالای تخفیف‌خورده، صدم درصد. */
  discountExtraBp: number;
}

export interface PurchaseRoute {
  id: string;
  name: string;
  currency: "TRY";
  active: boolean;
  /** قیمت روش رو به پایین به مضرب این مبلغ (تومان) رُند می‌شود. */
  roundDownTo: number;
  tariffs: Record<string, ShippingTariff>;
}

export interface RouteRate {
  routeId: string;
  /** تاریخ میلادی به شکل YYYY-MM-DD، در منطقه‌ی زمانی تهران. */
  date: string;
  /** تومان برای هر واحد ارز. */
  toman: number;
}

/** ذخیره‌سازی هسته؛ در اجرا SQLite و در تست حافظه‌ی موقت. */
/** قیمت یک روش در لحظه‌ی ذخیره‌ی کالا. مبالغ تومان‌اند؛ تا کرایه معلوم نیست null. */
export interface SavedRoutePrice {
  routeId: string;
  routeName: string;
  routeRate: number;
  rateDate: string;
  routePrice: number | null;
  landedCost: number | null;
  salePrice: number | null;
  profit: number | null;
}

/** کالای ذخیره‌شده: ورودی همان‌طور که تایپ شد، و قیمت‌های همان لحظه. */
export interface StoredProduct {
  id: number;
  /** لحظه‌ی ذخیره یا آخرین ویرایش (ISO). */
  savedAt: string;
  categoryId: string;
  title: string;
  link: string;
  /** یادداشت آزاد، مثل رنگ و سایز. */
  note: string;
  /** سایز پرفروش از صفحه‌ی Trendyol، مثل «L، XL»؛ خالی یعنی معلوم نبود. */
  bestSizes: string;
  /** چیزهای صفحه‌ی Trendyol برای استوری: برند، عکس‌ها (با فاصله جدا) و نشانه‌ها (JSON افزونه). */
  extra: ProductExtra;
  /** ورودی قیمت‌گذاری همان‌طور که تایپ شد (PriceInput). */
  input: Record<string, string | boolean>;
  saved: SavedRoutePrice[];
}

export interface StudioStore {
  getSettings(): PricingSettings;
  saveSettings(settings: PricingSettings): void;
  /** null یعنی سود مخصوص دسته پاک شود و پله‌ها به کار بروند. */
  saveCategoryMargin(categoryId: string, margin: Margin | null): void;
  listRoutes(): PurchaseRoute[];
  listCategories(): Category[];
  /** آخرین نرخ روش در تاریخ داده‌شده یا پیش از آن. */
  latestRouteRate(routeId: string, onOrBefore: string): RouteRate | undefined;
  /** نرخ یک روز را ثبت می‌کند؛ اگر برای همان روز نرخی هست، جایش را می‌گیرد. */
  saveRouteRate(rate: RouteRate): void;
  /** همه‌ی نرخ‌های یک روش، جدیدترین اول. */
  listRouteRates(routeId: string, limit: number): RouteRate[];
  /** کالای تازه؛ شناسه‌اش را برمی‌گرداند. */
  insertProduct(product: Omit<StoredProduct, "id">): number;
  replaceProduct(product: StoredProduct): void;
  deleteProduct(id: number): void;
  getProduct(id: number): StoredProduct | undefined;
  /** همه‌ی کالاها، جدیدترین اول. */
  listProducts(): StoredProduct[];
  /** مشخصات صفحه‌ی فروش کاربر (اسم صفحه، آیدی، راه سفارش، شهر). */
  getShop(): ShopProfile;
  saveShop(shop: ShopProfile): void;
  /** قیمت یک کالای Trendyol در یک روز (کوروش)؛ قیمت دوباره‌ی همان روز جای قبلی را می‌گیرد. */
  recordPriceSeen(productKey: string, day: string, priceKurus: number): void;
  /** قیمت‌های دیده‌شده‌ی یک کالا، جدیدترین روز اول. */
  listPriceSeen(productKey: string, limit: number): PriceSeen[];
  saveMarketRate(rate: MarketRate): void;
  /** نرخ‌های بازار، جدیدترین روز اول. */
  listMarketRates(limit: number): MarketRate[];
  insertOrder(order: Omit<Order, "id">): number;
  /** همه‌ی سفارش‌ها، جدیدترین اول. */
  listOrders(): Order[];
  setOrderStatus(id: number, status: OrderStatus): void;
  /** مبلغ تازه‌ای را به پول گرفته‌شده‌ی سفارش اضافه می‌کند. */
  addOrderPayment(id: number, amount: number): void;
  insertQuote(quote: Omit<Quote, "id">): number;
  /** همه‌ی استعلام‌ها، جدیدترین روز اول. */
  listQuotes(): Quote[];
  deleteQuote(id: number): void;
  saveCategoryWeight(categoryId: string, grams: number): void;
  deleteOrder(id: number): void;
}

/** قیمتی که واسطه برای یک کالا گفته (استعلام)؛ تومان. */
export interface Quote {
  id: number;
  productId: number;
  routeId: string;
  /** روزی که واسطه قیمت داد (YYYY-MM-DD). */
  day: string;
  amount: number;
  /** کرایه‌ی علی‌الحسابی که واسطه گفته، اگر گفته. */
  shippingFee: number | null;
  createdAt: string;
}

/** نرخ لیر بازار آزاد در یک روز (tgju)؛ گرفتن دوباره در همان روز جای قبلی را می‌گیرد. */
export interface MarketRate {
  /** YYYY-MM-DD به وقت تهران. */
  day: string;
  /** تومان برای هر لیر. */
  toman: number;
  /** لحظه‌ی گرفتن نرخ (ISO). */
  fetchedAt: string;
}

export interface PriceSeen {
  day: string;
  priceKurus: number;
}

export interface ProductExtra {
  brand?: string;
  images?: string;
  facts?: string;
}

export const ORDER_STATUSES = ["new", "ordered", "shipping", "arrived", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** سفارش یک مشتری؛ قیمت فروش و تمام‌شده همان لحظه‌ی ثبت است (تومان). */
export interface Order {
  id: number;
  createdAt: string;
  title: string;
  link: string;
  categoryId: string;
  customer: string;
  contact: string;
  size: string;
  color: string;
  quantity: number;
  salePrice: number;
  landedCost: number;
  deposit: number;
  /** پولی که بعد از پیش‌پرداخت گرفته شده (تومان). */
  paid: number;
  status: OrderStatus;
  note: string;
}
