import { describe, expect, it } from "vitest";
import { createStudio } from "../src/core/studio.ts";
import { createMemoryStore } from "../src/core/memory-store.ts";
import { createSqliteStore } from "../src/core/sqlite-store.ts";

const today = () => new Date("2026-12-05T10:00:00+03:30"); // ۱۴ آذر ۱۴۰۵

const stores = [
  ["حافظه‌ی موقت", () => createMemoryStore()],
  ["SQLite", () => createSqliteStore(":memory:")],
] as const;

describe.each(stores)("ذخیره‌سازی: %s", (_name, makeStore) => {
  function studio(clock = today) {
    return createStudio({ store: makeStore(), clock });
  }

  function intermediary(result: ReturnType<ReturnType<typeof createStudio>["priceProduct"]>) {
    const r = result.routes.find((x) => x.routeName === "واسطه‌ی فعلی، مسیر ترکیه");
    if (!r) throw new Error("route missing");
    return r;
  }

  describe("قیمت‌گذاری با واسطه‌ی فعلی", () => {
    it("کفش U.S. Polo Belo با کرایه‌ی جفتی همان استعلام واسطه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.routePrice).toBe(13_558_000);
    });

    it("ژاکت Tudors با کرایه‌ی کیلویی و وزن پیش‌فرض نیم کیلو همان استعلام واسطه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "908.46", categoryId: "knit" }));
      expect(r.shippingFee).toBe(325_000);
      expect(r.routePrice).toBe(6_220_000);
    });

    it("وزن واردشده جای وزن پیش‌فرض دسته را می‌گیرد و کرایه به نسبت وزن حساب می‌شود", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "908.46", categoryId: "knit", weightKg: "۰٫۸" }),
      );
      expect(r.shippingFee).toBe(520_000);
      expect(r.routePrice).toBe(6_415_000); // 5,895,905.4 + 520,000
    });

    it("ریز قیمت، مبلغ کالا به تومان و نرخ استفاده‌شده را نشان می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.goodsToman).toBe(12_908_999); // ۱٬۹۸۹٫۰۶ × ۶٬۴۹۰ = ۱۲٬۹۰۸٬۹۹۹٫۴، بدون اعشار
      expect(r.routeRate).toEqual({ toman: 6490, date: "2026-12-05" });
    });

    it("کیف با کرایه‌ی کیلویی و وزن پیش‌فرض ۰.۶ کیلو قیمت می‌خورد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1000", categoryId: "bag" }));
      expect(r.shippingFee).toBe(390_000);
      expect(r.routePrice).toBe(6_880_000); // 6,490,000 + 390,000
    });

    it("برای دسته‌ی استعلامی قیمت روش نمی‌دهد و منتظر استعلام کرایه است", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1500", categoryId: "perfume" }));
      expect(r.awaitingShippingQuote).toBe(true);
      expect(r.routePrice).toBeNull();
    });

    it("«امروز» به وقت تهران است: ساعت ۰۰:۳۰ بامداد ۱۴ آذر، نرخ همان روز را پیدا می‌کند", () => {
      // در ساعت جهانی هنوز ۱۳ آذر است و هیچ نرخی پیش از ۱۴ آذر ثبت نشده.
      const justAfterMidnight = () => new Date("2026-12-04T21:00:00Z");
      const r = intermediary(
        studio(justAfterMidnight).priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }),
      );
      expect(r.routeRate.date).toBe("2026-12-05");
    });

    it("قیمت مبدأ با ارقام و جداکننده‌های فارسی همان نتیجه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "۱٬۹۸۹٫۰۶", categoryId: "shoes" }));
      expect(r.routePrice).toBe(13_558_000);
    });
  });

  describe("نرخ روش روزانه", () => {
    const route = "intermediary-tr";

    it("نرخی که امروز ثبت می‌شود، در قیمت‌گذاری همان روز به کار می‌رود", () => {
      const s = studio(() => new Date("2026-12-08T09:00:00+03:30")); // ۱۷ آذر
      s.setRouteRate(route, "۶٬۶۰۰");
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.routeRate).toEqual({ toman: 6600, date: "2026-12-08" });
      expect(r.routePrice).toBe(13_777_000); // 13,127,796 + 650,000
      expect(r.warnings).toEqual([]);
    });

    it("اگر نرخ امروز ثبت نشده، با آخرین نرخ حساب می‌کند و هشدار قرمز با سن نرخ می‌دهد", () => {
      const s = studio(() => new Date("2026-12-08T09:00:00+03:30")); // ۱۷ آذر، آخرین نرخ ۱۴ آذر
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.routePrice).toBe(13_558_000);
      expect(r.warnings).toEqual([
        {
          kind: "stale-route-rate",
          severity: "red",
          ageDays: 3,
          message: "نرخ امروز وارد نشده؛ آخرین نرخ مال ۳ روز پیش است.",
        },
      ]);
    });

    it("سن نرخ با روزهای تهران حساب می‌شود، نه ۲۴ ساعت", () => {
      // ۰۰:۳۰ بامداد ۱۵ آذر به وقت تهران: نرخ ۱۴ آذر یک روز سن دارد.
      const s = studio(() => new Date("2026-12-05T21:00:00Z"));
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.warnings).toMatchObject([{ kind: "stale-route-rate", ageDays: 1 }]);
    });

    it("تاریخچه‌ی نرخ‌ها جدیدترین اول است و ثبت دوباره در همان روز جایگزین می‌شود", () => {
      let now = new Date("2026-12-07T09:00:00+03:30");
      const s = studio(() => now);
      s.setRouteRate(route, "6550");
      now = new Date("2026-12-08T09:00:00+03:30");
      s.setRouteRate(route, "6600");
      s.setRouteRate(route, "6620"); // اصلاح نرخ همان روز
      expect(s.routeRateHistory(route)).toEqual([
        { routeId: route, date: "2026-12-08", toman: 6620 },
        { routeId: route, date: "2026-12-07", toman: 6550 },
        { routeId: route, date: "2026-12-05", toman: 6490 },
      ]);
    });

    it("وضعیت نرخ امروز هشدار ندارد", () => {
      const s = studio();
      expect(s.routeRateStatus()[0]!.warning).toBeUndefined();
    });

    it("نرخ نامعتبر یا صفر ثبت نمی‌شود", () => {
      const s = studio();
      expect(() => s.setRouteRate(route, "abc")).toThrow("عدد نامعتبر");
      expect(() => s.setRouteRate(route, "0")).toThrow("نرخ باید بیشتر از صفر باشد");
      expect(() => s.setRouteRate(route, "6490.5")).toThrow("عدد نامعتبر");
      expect(s.routeRateHistory(route)).toHaveLength(1);
    });

    it("وضعیت نرخ هر روش فعال را با آخرین نرخ و سنش می‌دهد", () => {
      const s = studio(() => new Date("2026-12-08T09:00:00+03:30"));
      expect(s.routeRateStatus()).toEqual([
        {
          routeId: route,
          routeName: "واسطه‌ی فعلی، مسیر ترکیه",
          latest: { routeId: route, date: "2026-12-05", toman: 6490 },
          ageDays: 3,
          warning: expect.objectContaining({ kind: "stale-route-rate", ageDays: 3 }),
        },
      ]);
    });
  });

  describe("حاشیه‌ی سود و قیمت فروش", () => {
    it("با سود پیش‌فرض دسته (۲۰٪)، قیمت فروش رو به بالا به x,490,000 یا x,990,000 رُند می‌شود", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.sale?.landedCost).toBe(13_558_000);
      expect(r.sale?.salePrice).toBe(16_490_000); // 13,558,000 + 2,711,600 = 16,269,600 → 16,490,000
      expect(r.sale?.profit).toBe(2_932_000);
      expect(r.sale?.roundingGain).toBe(220_400);
      expect(r.margin).toEqual({ percentBp: 2000, fixedToman: 0, isCategoryDefault: true });
      expect(r.sale?.realMarginPercent).toBeCloseTo(17.78, 2); // 2,932,000 ÷ 16,490,000
    });

    // ۸۹۹٫۸۵ لیر × ۶٬۴۹۰ = ۵٬۸۴۰٬۰۲۶٫۵ + کرایه‌ی جفتی ۶۵۰٬۰۰۰ → قیمت روش دقیقاً ۶٬۴۹۰٬۰۰۰
    const onBoundary = { sourcePrice: "899.85", categoryId: "shoes", marginPercent: "0", marginFixedToman: "0" };

    it("سود اختصاصی کالا جای پیش‌فرض دسته را می‌گیرد؛ مبلغ دقیقاً روی مرز رُند نمی‌شود", () => {
      const r = intermediary(studio().priceProduct(onBoundary));
      expect(r.sale?.landedCost).toBe(6_490_000);
      expect(r.margin).toEqual({ percentBp: 0, fixedToman: 0, isCategoryDefault: false });
      expect(r.sale?.salePrice).toBe(6_490_000);
      expect(r.sale?.roundingGain).toBe(0);
    });

    it("یک تومان بالای مرز به مرز بعدی می‌رود", () => {
      const s = studio();
      s.updateSettings({ fixedSideCostToman: "1" });
      const r = intermediary(s.priceProduct(onBoundary));
      expect(r.sale?.sideCosts).toEqual({ fixed: 1, riskReserve: 0 });
      expect(r.sale?.landedCost).toBe(6_490_001);
      expect(r.sale?.salePrice).toBe(6_990_000);
    });

    it("الگوی «فقط x,990»: ۶٬۴۹۰٬۰۰۰ به ۶٬۹۹۰٬۰۰۰ و ۶٬۹۹۰٬۰۰۱ به ۷٬۹۹۰٬۰۰۰ می‌رود", () => {
      const s = studio();
      s.updateSettings({ saleRounding: "990" });
      expect(intermediary(s.priceProduct(onBoundary)).sale?.salePrice).toBe(6_990_000);
      s.updateSettings({ fixedSideCostToman: "500001" }); // 6,490,000 + 500,001 = 6,990,001
      expect(intermediary(s.priceProduct(onBoundary)).sale?.salePrice).toBe(7_990_000);
    });

    it("لبه‌های دیگر: x,990,000 دقیقاً می‌ماند، و یک تومان بالاتر به میلیون بعد می‌رود", () => {
      const s = studio();
      s.updateSettings({ fixedSideCostToman: "500000" }); // 6,990,000
      expect(intermediary(s.priceProduct(onBoundary)).sale?.salePrice).toBe(6_990_000);
      s.updateSettings({ fixedSideCostToman: "500001" }); // 6,990,001
      expect(intermediary(s.priceProduct(onBoundary)).sale?.salePrice).toBe(7_490_000);
      s.updateSettings({ saleRounding: "990", fixedSideCostToman: "500000" });
      expect(intermediary(s.priceProduct(onBoundary)).sale?.salePrice).toBe(6_990_000);
    });

    it("ذخیره‌ی ریسک درصدی از قیمت روش است و به قیمت تمام‌شده اضافه می‌شود", () => {
      const s = studio();
      s.updateSettings({ riskReservePercent: "۵" });
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.sale?.sideCosts).toEqual({ fixed: 0, riskReserve: 677_900 });
      expect(r.sale?.landedCost).toBe(14_235_900);
      expect(r.sale?.salePrice).toBe(17_490_000); // 14,235,900 × 1.2 = 17,083,080
    });

    it("سود پیش‌فرض دسته قابل تغییر است: درصد و مبلغ ثابت", () => {
      const s = studio();
      s.setCategoryMargin("shoes", { percent: "30", fixedToman: "100000" });
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.sale?.salePrice).toBe(17_990_000); // 13,558,000 + 4,067,400 + 100,000 = 17,725,400
      expect(s.listCategories().find((c) => c.id === "shoes")!.margin).toEqual({
        percentBp: 3000,
        fixedToman: 100_000,
      });
    });

    it("دسته‌ی استعلامی تا کرایه معلوم نیست قیمت فروش ندارد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1500", categoryId: "perfume" }));
      expect(r.sale).toBeNull();
    });
  });
});
