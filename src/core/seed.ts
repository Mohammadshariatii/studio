import type { Category, PricingSettings, PurchaseRoute, RouteRate } from "./model.ts";

// داده‌ی اولیه طبق spec فاز ۱ و پیام واسطه (۱۴ آذر ۱۴۰۵).

// وزن‌ها طبق پژوهش ۱۷ آذر ۱۴۰۵ (.scratch/studio/research/default-weights.md) و وزن‌های واقعی واسطه.
// دسته‌ها سود مخصوص ندارند؛ سود از پله‌های قیمت می‌آید.
export const seedCategories: Category[] = [
  { id: "tshirt", name: "تیشرت", defaultWeightGrams: 200 },
  { id: "knit", name: "بافت و ژاکت", defaultWeightGrams: 500 },
  { id: "jeans", name: "جین و شلوار", defaultWeightGrams: 600 },
  // گرمکن (Eşofman Altı) و جاگر نخی/پنبه‌ای سبک‌تر از جین است (۱۹ آذر ۱۴۰۵).
  { id: "sweatpants", name: "گرمکن و شلوار اسلش", defaultWeightGrams: 450 },
  { id: "jacket", name: "کاپشن سبک", defaultWeightGrams: 600 },
  { id: "puffer", name: "کاپشن پفی و پالتو", defaultWeightGrams: 1000 },
  { id: "shoes", name: "کفش و اسنیکر معمولی" },
  // یک جفت نیم‌بوت روزمره بدون جعبه حدود ۰.۸ تا ۱ کیلو است (پژوهش ۱۷ آذر ۱۴۰۵).
  { id: "boots", name: "بوت و نیم‌بوت", defaultWeightGrams: 1000 },
  { id: "bag", name: "کیف", defaultWeightGrams: 500 },
  // وزن‌های حدودی با جعبه، فقط برای کرایه‌ی تخمینی دسته‌های استعلامی (۱۷ آذر ۱۴۰۵).
  { id: "perfume", name: "عطر", defaultWeightGrams: 400 },
  { id: "cologne", name: "ادکلن", defaultWeightGrams: 400 },
  { id: "watch", name: "ساعت", defaultWeightGrams: 400 },
  { id: "cosmetics", name: "آرایشی", defaultWeightGrams: 150 },
  { id: "accessory", name: "اکسسوری", defaultWeightGrams: 100 },
];

const perKg = { kind: "per-kg", tomanPerKg: 650_000 } as const;
// کرایه‌ی قطعی استعلامی است؛ تا آن موقع تخمین با همان کیلویی ۶۵۰ هزار.
const quote = { kind: "quote", estimateTomanPerKg: 650_000 } as const;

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
      sweatpants: perKg,
      jacket: perKg,
      puffer: perKg,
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
  // پیشنهاد ۱۷ آذر ۱۴۰۵: کالای ارزان درصد بیشتر، کالای گران درصد کمتر.
  marginTiers: [
    { upToToman: 3_000_000, percentBp: 3000 },
    { upToToman: 8_000_000, percentBp: 2200 },
    { upToToman: null, percentBp: 1700 },
  ],
  // کاربر ۱٫۲ یا ۱٫۵ میلیون گفت؛ ۱٫۲ پیش‌فرض است و در تنظیمات عوض می‌شود.
  minProfitToman: 1_200_000,
  discountExtraBp: 1500,
};
