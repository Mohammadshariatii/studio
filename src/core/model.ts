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
  listRoutes(): PurchaseRoute[];
  listCategories(): Category[];
  /** آخرین نرخ روش در تاریخ داده‌شده یا پیش از آن. */
  latestRouteRate(routeId: string, onOrBefore: string): RouteRate | undefined;
}
