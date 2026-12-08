import type { Category, PurchaseRoute, RouteRate } from "./model.ts";

// داده‌ی اولیه طبق spec فاز ۱ و پیام واسطه (۱۴ آذر ۱۴۰۵).

export const seedCategories: Category[] = [
  { id: "tshirt", name: "تیشرت", defaultWeightGrams: 250 },
  { id: "knit", name: "بافت و ژاکت", defaultWeightGrams: 500 },
  { id: "jeans", name: "جین", defaultWeightGrams: 700 },
  { id: "jacket", name: "کاپشن", defaultWeightGrams: 1200 },
  { id: "shoes", name: "کفش و اسنیکر معمولی" },
  // یک جفت نیم‌بوت روزمره بدون جعبه حدود ۰.۸ تا ۱ کیلو است (پژوهش ۱۷ آذر ۱۴۰۵).
  { id: "boots", name: "بوت و نیم‌بوت", defaultWeightGrams: 1000 },
  { id: "bag", name: "کیف", defaultWeightGrams: 600 },
  { id: "perfume", name: "عطر" },
  { id: "cologne", name: "ادکلن" },
  { id: "watch", name: "ساعت" },
  { id: "cosmetics", name: "آرایشی" },
  { id: "accessory", name: "اکسسوری" },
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
