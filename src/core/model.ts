// مدل دامنه‌ی استودیو. اسم‌ها طبق GLOSSARY.md است.

/** تعرفه‌ی کرایه‌ی یک دسته در یک روش خرید. مبالغ به تومان. */
export type ShippingTariff =
  | { kind: "per-kg"; tomanPerKg: number }
  | { kind: "per-item"; tomanPerItem: number }
  | { kind: "quote" };

export interface Category {
  id: string;
  name: string;
  /** وزن پیش‌فرض به گرم؛ برای دسته‌های دانه‌ای و استعلامی ممکن است نباشد. */
  defaultWeightGrams?: number;
  /** حاشیه‌ی سود پیش‌فرض دسته. */
  margin: Margin;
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

/** تنظیمات کلی قیمت‌گذاری. */
export interface PricingSettings {
  /** هزینه‌ی ثابت جانبی هر کالا (مثلاً بسته‌بندی)، تومان. */
  fixedSideCostToman: number;
  /** ذخیره‌ی ریسک، صدم درصد روی قیمت روش. */
  riskReserveBp: number;
  saleRounding: SaleRounding;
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
export interface StudioStore {
  getSettings(): PricingSettings;
  saveSettings(settings: PricingSettings): void;
  saveCategoryMargin(categoryId: string, margin: Margin): void;
  listRoutes(): PurchaseRoute[];
  listCategories(): Category[];
  /** آخرین نرخ روش در تاریخ داده‌شده یا پیش از آن. */
  latestRouteRate(routeId: string, onOrBefore: string): RouteRate | undefined;
  /** نرخ یک روز را ثبت می‌کند؛ اگر برای همان روز نرخی هست، جایش را می‌گیرد. */
  saveRouteRate(rate: RouteRate): void;
  /** همه‌ی نرخ‌های یک روش، جدیدترین اول. */
  listRouteRates(routeId: string, limit: number): RouteRate[];
}
