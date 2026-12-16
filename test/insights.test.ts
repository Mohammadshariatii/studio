import { describe, expect, it } from "vitest";
import { bestSizes, parseProductFacts, productInsights, type ProductFacts } from "../src/core/insights.ts";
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
      market: null,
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

describe("نظر استودیو از صفحه‌ی نظرها", () => {
  it("سایزهایی که خریدارها بیشتر گرفته‌اند در نظر سایز می‌آید", () => {
    const facts = { reviewSizes: [{ size: "L", count: 15 }, { size: "XL", count: 7 }, { size: "M", count: 5 }, { size: "S", count: 2 }] };
    const s = topic(productInsights(facts, {}), "size")!;
    expect(s.detail).toContain("بیشتر خریده‌اند: L، XL، M");
    expect(s.detail).toContain("کم‌فروش: S");
  });

  it("ایرادهای پرتکرار هشدار می‌شوند", () => {
    const c = topic(productInsights({ complaints: ["thin", "shrinks"] }, {}), "complaints")!;
    expect(c.tone).toBe("warn");
    expect(c.detail).toBe("پارچه‌اش نازک است؛ بعد از شستن آب می‌رود.");
  });

  it("فقط مقدارهای شناخته‌شده پذیرفته می‌شوند", () => {
    const f = parseProductFacts(
      JSON.stringify({ complaints: ["thin", "x", "thin"], reviewSizes: [{ size: "L", count: 3 }, { size: "M", count: -1 }, { size: 1 }] }),
    );
    expect(f.complaints).toEqual(["thin"]);
    expect(f.reviewSizes).toEqual([{ size: "L", count: 3 }]);
  });
});

describe("رنگ پرطرفدار و پیشنهاد از نظر سود", () => {
  const colors = [
    { name: "Bordo", price: 919.6, popular: true },
    { name: "Siyah", price: 919.6, popular: true, current: true },
    { name: "Lacivert", price: 919.6 },
    { name: "Mor", price: 2299 },
  ];

  it("رنگ‌های پرطرفدار، ارزان‌ترین‌ها و رنگ گران‌تر", () => {
    const c = topic(productInsights({ colors }, {}), "color")!;
    expect(c.title).toBe("رنگ پرطرفدار: Bordo، Siyah");
    expect(c.detail).toContain("از نظر سود بهترند: Bordo، Siyah");
    expect(c.detail).toContain("گران‌تر: Mor");
  });

  it("وقتی قیمت همه یکی است، سود فرقی ندارد", () => {
    const c = topic(productInsights({ colors: colors.slice(0, 3) }, {}), "color")!;
    expect(c.detail).toContain("قیمت همه‌ی رنگ‌ها یکی است");
  });

  it("یک رنگ تنها نظری ندارد", () => {
    expect(topic(productInsights({ colors: colors.slice(0, 1) }, {}), "color")).toBeUndefined();
  });

  it("فقط رنگ‌های درست پذیرفته می‌شوند", () => {
    const f = parseProductFacts(JSON.stringify({ colors: [...colors, { name: "", price: 5 }, { name: "X", price: -1 }, { name: "Y" }] }));
    expect(f.colors).toEqual(colors);
  });
});

describe("تخفیف واقعی یا ظاهری", () => {
  const d = (facts: ProductFacts, ctx: Parameters<typeof productInsights>[1]) => topic(productInsights(facts, ctx), "discount");

  it("قبلاً ارزان‌تر هم بود: تخفیف ظاهری", () => {
    const x = d({ lowestPriceDays: 10 }, { sourcePrice: 919.6, originalPrice: 2299, priceHistory: [{ daysAgo: 1, price: 1100 }, { daysAgo: 6, price: 850 }] })!;
    expect(x.tone).toBe("warn");
    expect(x.title).toBe("تخفیف ظاهری: قبلاً ارزان‌تر هم بود");
    expect(x.detail).toContain("۶ روز پیش ۸۵۰ لیر");
    expect(x.detail).toContain("تیک «تخفیف خورده» را نزن");
  });

  it("یک ماه همین قیمت: قیمت خط‌خورده همیشگی است", () => {
    const x = d({}, { sourcePrice: 919.6, originalPrice: 2299, priceHistory: [{ daysAgo: 2, price: 919.6 }, { daysAgo: 35, price: 925 }] })!;
    expect(x.tone).toBe("warn");
    expect(x.title).toBe("تخفیف ظاهری: دست‌کم ۳۵ روز است همین قیمت است");
  });

  it("همین قیمت فقط چند روز پیش (شاید وسط همان حراج): ادعای ظاهری نمی‌شود", () => {
    const x = d({ lowestPriceDays: 10 }, { sourcePrice: 919.6, originalPrice: 2299, priceHistory: [{ daysAgo: 3, price: 919.6 }] })!;
    expect(x.tone).toBe("good");
    expect(x.title).toBe("تخفیف واقعی: پایین‌ترین قیمت ۱۰ روز اخیر");
  });

  it("قبلاً گران‌تر بود: واقعاً ارزان‌تر شده", () => {
    const x = d({}, { sourcePrice: 919.6, originalPrice: 2299, priceHistory: [{ daysAgo: 1, price: 2299 }] })!;
    expect(x.tone).toBe("good");
    expect(x.title).toBe("تخفیف واقعی: واقعاً ارزان‌تر شده");
    expect(x.detail).toContain("دیروز ۲٬۲۹۹ لیر");
    expect(x.detail).toContain("تیک «تخفیف خورده» را بزن");
  });

  it("بدون سابقه، برچسب خود Trendyol", () => {
    const x = d({ lowestPriceDays: 10 }, { sourcePrice: 1298, originalPrice: 1475, priceHistory: [] })!;
    expect(x.tone).toBe("good");
    expect(x.title).toBe("تخفیف واقعی: پایین‌ترین قیمت ۱۰ روز اخیر");
  });

  it("بدون سابقه و بدون برچسب: سابقه ندارد", () => {
    const x = d({}, { sourcePrice: 919.6, originalPrice: 2299, priceHistory: [] })!;
    expect(x.tone).toBe("info");
    expect(x.title).toBe("تخفیف: سابقه ندارد");
  });

  it("بدون قیمت خط‌خورده و بدون سابقه، حرفی نیست", () => {
    expect(d({}, { sourcePrice: 919.6, priceHistory: [] })).toBeUndefined();
  });

  it("برچسب فقط عدد درست پذیرفته می‌شود", () => {
    expect(parseProductFacts(JSON.stringify({ lowestPriceDays: 10 })).lowestPriceDays).toBe(10);
    expect(parseProductFacts(JSON.stringify({ lowestPriceDays: -3 })).lowestPriceDays).toBeUndefined();
  });
});

describe("سایز پرفروش برای فهرست کالاها", () => {
  it("از سایزهایی که خریدارها گرفته‌اند (سهم ۱۰٪ به بالا، تا ۳ تا)", () => {
    const facts = { reviewSizes: [{ size: "L", count: 15 }, { size: "XL", count: 7 }, { size: "M", count: 5 }, { size: "2XL", count: 2 }] };
    expect(bestSizes(facts)).toBe("L، XL، M");
  });

  it("وگرنه «Popüler Beden» صفحه", () => {
    expect(bestSizes({ popularSize: "M" })).toBe("M");
    expect(bestSizes({})).toBe("");
  });
});
