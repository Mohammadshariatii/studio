import { describe, expect, it } from "vitest";
import { MAX_SIMILAR, parseSimilarCards } from "../src/core/similar.ts";

const good = {
  title: "Erkek Siyah Mont",
  brand: "U.S. Polo Assn.",
  link: "https://www.trendyol.com/u-s-polo-assn/erkek-siyah-mont-p-1052930950",
  sourcePrice: "3361.48",
  originalPrice: "8299.95",
  categoryId: "jacket",
  rating: "4.3",
  reviews: 43,
  lowStock: "Son 2 Ürün",
};

describe("کالاهای مشابهی که افزونه می‌فرستد", () => {
  it("کارت سالم همان‌طور خوانده می‌شود", () => {
    expect(parseSimilarCards(JSON.stringify([good]))).toEqual([good]);
  });

  it("لینک غیر Trendyol، قیمت خراب و JSON خراب کنار می‌روند", () => {
    const list = [
      { ...good, link: "javascript:alert(1)" },
      { ...good, link: "https://evil.example/x-p-1" },
      { ...good, sourcePrice: "1e9" },
      { ...good, originalPrice: "abc" },
      "nope",
    ];
    const cards = parseSimilarCards(JSON.stringify(list));
    expect(cards).toHaveLength(1);
    expect(cards[0]!.originalPrice).toBeUndefined();
    expect(parseSimilarCards("{bad")).toEqual([]);
    expect(parseSimilarCards('{"a":1}')).toEqual([]);
  });

  it(`بیشتر از ${MAX_SIMILAR} کالا یک‌جا بررسی نمی‌شود`, () => {
    expect(parseSimilarCards(JSON.stringify(Array(50).fill(good)))).toHaveLength(MAX_SIMILAR);
  });
});
