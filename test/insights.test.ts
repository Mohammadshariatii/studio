import { describe, expect, it } from "vitest";
import { parseProductFacts, productInsights, type ProductFacts } from "../src/core/insights.ts";
import type { SimilarOffer } from "../src/core/studio.ts";

const tudors: ProductFacts = {
  rating: 4.6,
  reviews: 198,
  favorites: 20666,
  sold3d: 250,
  inBasket: 3200,
  bestSellerRank: 3,
  seller: { name: "Tudors", score: 9.5, badges: ["fast"] },
  sizes: [
    { size: "S", inStock: false },
    { size: "M", inStock: true },
    { size: "L", inStock: true },
    { size: "XL", inStock: true },
  ],
  popularSize: "L",
  fit: "true",
  cut: "Slim Fit",
};

const topic = (list: ReturnType<typeof productInsights>, t: string) => list.find((x) => x.topic === t);

describe("نشانه‌های کالا (افزونه می‌فرستد)", () => {
  it("فقط مقدارهای درست پذیرفته می‌شوند", () => {
    const facts = parseProductFacts(
      JSON.stringify({ ...tudors, rating: 9, reviews: -1, fit: "x", sizes: [{ size: "M", inStock: true }, { size: 5 }], junk: 1 }),
    );
    expect(facts.rating).toBeUndefined();
    expect(facts.reviews).toBeUndefined();
    expect(facts.fit).toBeUndefined();
    expect(facts.sizes).toEqual([{ size: "M", inStock: true }]);
    expect(facts.seller).toEqual({ name: "Tudors", score: 9.5, badges: ["fast"] });
    expect(parseProductFacts("{bad")).toEqual({});
  });
});

describe("نظر استودیو درباره‌ی کالا", () => {
  it("فروشنده‌ی خود برند با امتیاز بالا مطمئن است", () => {
    const s = topic(productInsights(tudors, { brand: "Tudors" }), "seller")!;
    expect(s.tone).toBe("good");
    expect(s.detail).toContain("فروشگاه خود برند");
  });

  it("فروشنده‌ی کم‌امتیاز که نماینده‌ی برند نیست هشدار دارد", () => {
    const s = topic(
      productInsights({ seller: { name: "Ucuz Butik", score: 7.4, badges: [] } }, { brand: "Calvin Klein" }),
      "seller",
    )!;
    expect(s.tone).toBe("warn");
    expect(s.detail).toContain("اصل بودن");
  });

  it("تقاضای بالا با شاهدهایش", () => {
    const d = topic(productInsights(tudors, {}), "demand")!;
    expect(d.tone).toBe("good");
    expect(d.title).toContain("تقاضای بالا");
    expect(d.detail).toContain("۲۵۰");
  });

  it("خریدارهای ناراضی هشدار است", () => {
    const d = topic(productInsights({ rating: 3.2, reviews: 80 }, {}), "demand")!;
    expect(d.tone).toBe("warn");
  });

  it("کالای بی‌نظر تازه است و کالای پرنظر جاافتاده", () => {
    expect(topic(productInsights({ reviews: 0 }, {}), "age")!.title).toContain("تازه");
    expect(topic(productInsights(tudors, {}), "age")!.title).toContain("جاافتاده");
  });

  it("سایز: موجودها، محبوب، تمام‌شده و راهنمای اندازه", () => {
    const s = topic(productInsights(tudors, {}), "size")!;
    expect(s.title).toContain("سایز همیشگی");
    expect(s.detail).toContain("محبوب‌ترین: L");
    expect(s.detail).toContain("تمام شده: S");
    expect(s.detail).toContain("تنگ");
    const small = topic(productInsights({ ...tudors, fit: "large" }, {}), "size")!;
    expect(small.title).toContain("یک سایز بزرگ‌تر");
    const unknown = topic(productInsights({ ...tudors, fit: undefined }, {}), "size")!;
    expect(unknown.title).toContain("جدول سایز");
  });

  it("سایز محبوبِ تمام‌شده و موجودی کم هشدار است", () => {
    const list = productInsights({ ...tudors, popularSize: "S", lastFew: 1 }, {});
    expect(topic(list, "size")!.tone).toBe("warn");
    expect(topic(list, "stock")!.tone).toBe("warn");
  });

  it("برند مشابه ارزان‌تر با امتیاز خوب پیشنهاد می‌شود", () => {
    const offer = (brand: string, salePrice: number, rating?: string, reviews?: number): SimilarOffer => ({
      title: "Kazak",
      brand,
      link: `https://www.trendyol.com/x/kazak-p-${salePrice}`,
      sourcePrice: "500",
      categoryId: "knit",
      routeName: "واسطه",
      salePrice,
      profit: 1,
      percentOff: 0,
      discounted: false,
      verdict: { level: "ok", title: "", reasons: [] },
      ...(rating ? { rating } : {}),
      ...(reviews ? { reviews } : {}),
    });
    const similar = [
      offer("Kiğılı", 6_000_000, "4.5", 120),
      offer("Ucuz", 4_000_000, "3.1", 50), // امتیاز بد
      offer("Tudors", 5_000_000, "4.8", 90), // همان برند
      offer("Madmext", 7_000_000, "4.4", 300), // ارزان‌تر ولی کم
      offer("Yeni", 5_500_000, "4.9", 2), // نظر کم
    ];
    const c = topic(productInsights({}, { brand: "Tudors", categoryId: "knit", salePrice: 8_000_000, similar }), "cheaper")!;
    expect(c.title).toContain("Kiğılı");
    expect(c.detail).toContain("۲٬۰۰۰٬۰۰۰");
    expect(c.link).toBe("https://www.trendyol.com/x/kazak-p-6000000");
    expect(topic(productInsights({}, { brand: "Tudors", categoryId: "knit", salePrice: 6_200_000, similar }), "cheaper")).toBeUndefined();
  });
});
