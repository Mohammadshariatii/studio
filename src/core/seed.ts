import type { Category, PricingSettings, PurchaseRoute, RouteRate } from "./model.ts";

// داده‌ی اولیه طبق spec فاز ۱ و پیام واسطه (۱۴ آذر ۱۴۰۵).

// سود پیش‌فرض هنوز از کاربر پرسیده نشده؛ ۲۰٪ برای همه‌ی دسته‌ها موقت است.
const margin = { percentBp: 2000, fixedToman: 0 };

export const seedCategories: Category[] = [
  { id: "tshirt", name: "تیشرت", defaultWeightGrams: 250, margin },
  { id: "knit", name: "بافت و ژاکت", defaultWeightGrams: 500, margin },
  { id: "jeans", name: "جین", defaultWeightGrams: 700, margin },
  { id: "jacket", name: "کاپشن", defaultWeightGrams: 1200, margin },
  { id: "shoes", name: "کفش و اسنیکر معمولی", margin },
  // یک جفت نیم‌بوت روزمره بدون جعبه حدود ۰.۸ تا ۱ کیلو است (پژوهش ۱۷ آذر ۱۴۰۵).
  { id: "boots", name: "بوت و نیم‌بوت", defaultWeightGrams: 1000, margin },
  { id: "bag", name: "کیف", defaultWeightGrams: 600, margin },
  { id: "perfume", name: "عطر", margin },
  { id: "cologne", name: "ادکلن", margin },
  { id: "watch", name: "ساعت", margin },
  { id: "cosmetics", name: "آرایشی", margin },
  { id: "accessory", name: "اکسسوری", margin },
];

const perKg = { kind: "per-kg", tomanPerKg: 650_000 } as const;
const quote = { kind: "quote" } as const;

export const seedRoutes: PurchaseRoute[] = [
  {
    id: "intermediary-tr",
    name: "واسطه‌ی فعلی، مسیر ترکیه",
    currency: "TRY",
    active: true,
    roundDownTo: 1000,
    tariffs: {
      tshirt: perKg,
      knit: perKg,
      jeans: perKg,
      jacket: perKg,
      shoes: { kind: "per-item", tomanPerItem: 650_000 },
      boots: perKg,
      bag: perKg,
      perfume: quote,
      cologne: quote,
      watch: quote,
      cosmetics: quote,
      accessory: quote,
    },
  },
];

export const seedRouteRates: RouteRate[] = [
  { routeId: "intermediary-tr", date: "2026-12-05", toman: 6490 },
];

export const seedSettings: PricingSettings = {
  fixedSideCostToman: 0,
  riskReserveBp: 0,
  saleRounding: "490-990",
};
