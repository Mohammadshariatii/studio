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
  function studio() {
    return createStudio({ store: makeStore(), clock: today });
  }

  function intermediary(result: ReturnType<ReturnType<typeof createStudio>["priceProduct"]>) {
    const r = result.routes.find((x) => x.routeName === "واسطه‌ی فعلی، مسیر ترکیه");
    if (!r) throw new Error("route missing");
    return r;
  }

  describe("قیمت‌گذاری با واسطه‌ی فعلی", () => {
    it("کفش U.S. Polo Belo با کرایه‌ی جفتی همان استعلام واسطه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", category: "shoes" }));
      expect(r.routePrice).toBe(13_558_000);
    });

    it("ژاکت Tudors با کرایه‌ی کیلویی و وزن پیش‌فرض نیم کیلو همان استعلام واسطه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "908.46", category: "knit" }));
      expect(r.shipping).toBe(325_000);
      expect(r.routePrice).toBe(6_220_000);
    });

    it("وزن واردشده جای وزن پیش‌فرض دسته را می‌گیرد و کرایه به نسبت وزن حساب می‌شود", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "908.46", category: "knit", weightKg: "۰٫۸" }),
      );
      expect(r.shipping).toBe(520_000);
      expect(r.routePrice).toBe(6_415_000); // 5,895,905.4 + 520,000
    });

    it("ریز قیمت، مبلغ کالا به تومان و نرخ استفاده‌شده را نشان می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", category: "shoes" }));
      expect(r.goodsToman).toBeCloseTo(12_908_999.4, 1);
      expect(r.rate).toEqual({ toman: 6490, date: "2026-12-05" });
    });

    it("برای دسته‌ی استعلامی قیمت روش نمی‌دهد و منتظر استعلام کرایه است", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1500", category: "perfume" }));
      expect(r.awaitingShippingQuote).toBe(true);
      expect(r.routePrice).toBeNull();
    });

    it("قیمت مبدأ با ارقام و جداکننده‌های فارسی همان نتیجه را می‌دهد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "۱٬۹۸۹٫۰۶", category: "shoes" }));
      expect(r.routePrice).toBe(13_558_000);
    });
  });
});
