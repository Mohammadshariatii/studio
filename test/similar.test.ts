import { describe, expect, it } from "vitest";
import { MAX_SIMILAR, guessSearchFilter, listingPreset, parseSimilarCards, saleSearchUrl } from "../src/core/similar.ts";
import { UserError } from "../src/core/errors.ts";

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

  it("عکس کارت: فقط از CDN خود Trendyol؛ آدرس کوتاه («/ty…») کامل می‌شود", () => {
    const img = (image: string) => parseSimilarCards(JSON.stringify([{ ...good, image }]))[0]!.image;
    expect(img("/ty1/prod/a.jpg")).toBe("https://cdn.dsmcdn.com/ty1/prod/a.jpg");
    expect(img("https://cdn.dsmcdn.com/mnresize/400/-/ty1/a.jpg")).toBe("https://cdn.dsmcdn.com/mnresize/400/-/ty1/a.jpg");
    expect(img("https://evil.example/a.jpg")).toBeUndefined();
    expect(img('/ty1/a.jpg" onerror="x')).toBeUndefined();
  });

  it(`بیشتر از ${MAX_SIMILAR} کالا یک‌جا بررسی نمی‌شود`, () => {
    const many = Array.from({ length: MAX_SIMILAR + 20 }, (_, i) => ({ ...good, link: `${good.link}${i}` }));
    expect(parseSimilarCards(JSON.stringify(many))).toHaveLength(MAX_SIMILAR);
  });
});

describe("جست‌وجوی حراج در Trendyol", () => {
  it("برند، دسته و جنسیت به یک جست‌وجوی Trendyol تبدیل می‌شوند", () => {
    const url = new URL(saleSearchUrl({ brand: "Calvin Klein", categoryId: "bag", gender: "kadin" }));
    expect(url.origin + url.pathname).toBe("https://www.trendyol.com/sr");
    expect(url.searchParams.get("q")).toBe("kadın Calvin Klein çanta");
  });

  it("دسته و جنسیت اختیاری‌اند؛ برند خالی خطاست", () => {
    expect(new URL(saleSearchUrl({ brand: " Lacoste ", categoryId: "", gender: "" })).searchParams.get("q")).toBe("Lacoste");
    expect(new URL(saleSearchUrl({ brand: "Nike", categoryId: "sweatpants", gender: "erkek" })).searchParams.get("q")).toBe(
      "erkek Nike eşofman altı",
    );
    expect(() => saleSearchUrl({ brand: "  ", categoryId: "bag", gender: "" })).toThrow(UserError);
  });

  it("پیش‌فرض فیلترها از متن جست‌وجوی همان صفحه حدس زده می‌شود", () => {
    expect(guessSearchFilter("https://www.trendyol.com/sr?q=kad%C4%B1n+Calvin+Klein+%C3%A7anta&qt=x")).toEqual({
      query: "kadın Calvin Klein çanta",
      categoryId: "bag",
    });
    expect(guessSearchFilter("https://www.trendyol.com/sr?q=calvin+klein")).toEqual({ query: "calvin klein" });
    expect(guessSearchFilter("https://www.trendyol.com/x/y-p-1")).toEqual({});
    expect(guessSearchFilter("not a url")).toEqual({});
  });
});

describe("لینک کوتاه", () => {
  it("یک کالا دو بار (مثلاً آگهی و نتیجه‌ی عادی) فقط یک بار می‌آید", () => {
    const cards = parseSimilarCards(JSON.stringify([good, { ...good, link: good.link.replace("https://www.trendyol.com", "") }]));
    expect(cards).toHaveLength(1);
  });

  it("لینک بدون دامنه دوباره لینک کامل Trendyol می‌شود", () => {
    const [card] = parseSimilarCards(JSON.stringify([{ title: "x", link: "/calvin-klein/canta-p-42", sourcePrice: "1999.9" }]));
    expect(card!.link).toBe("https://www.trendyol.com/calvin-klein/canta-p-42");
  });
});

describe("فیلتری که خودت در «پیدا کردن حراج» انتخاب کردی", () => {
  const find = { brand: "U.S. Polo Assn.", categoryId: "shoes", gender: "erkek", minOff: 70 };
  const source = saleSearchUrl(find);

  it("روی همان جست‌وجو، برند و دسته و حداقل آف از اول انتخاب‌اند", () => {
    expect(listingPreset(source, find)).toEqual({ query: "erkek U.S. Polo Assn. ayakkabı", categoryId: "shoes", brand: "U.S. Polo Assn.", minOff: 70 });
  });

  it("روی جست‌وجوی دیگری که خودت در Trendyol زده‌ای، فقط حدس از متن جست‌وجو", () => {
    const other = "https://www.trendyol.com/sr?q=nike+mont";
    expect(listingPreset(other, find)).toEqual(guessSearchFilter(other));
    expect(listingPreset(other, undefined)).toEqual(guessSearchFilter(other));
  });
});
