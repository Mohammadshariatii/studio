import { describe, expect, it } from "vitest";
import { brandMatcher, iranQuery, parseTorob, summarize } from "../src/core/iran-market.ts";

describe("جست‌وجوی همین کالا در ترب", () => {
  it("برند و کد مدل (کلمه‌ی حروف بزرگ یا عدددار) از اسم Trendyol", () => {
    expect(iranQuery({ brand: "U.S. Polo Assn.", title: "BELO 5PR Haki Erkek Sneaker", categoryName: "کفش" })).toBe(
      "U.S. Polo Assn. BELO 5PR",
    );
  });

  it("اسم بی‌کد مدل: برند و نوع کالا به فارسی، از اسم Trendyol", () => {
    expect(iranQuery({ brand: "Pierre Cardin", title: "Siyah Slim Fit Basic Sweatshirt", categoryName: "بافت و ژاکت" })).toBe(
      "Pierre Cardin سویشرت",
    );
    expect(iranQuery({ brand: "Tommy Hilfiger", title: "Erkek Lacivert Kaban", categoryName: "کاپشن" })).toBe("Tommy Hilfiger پالتو");
  });

  it("نوع کالا در اسم نیست: کلمه‌ی اول اسم دسته", () => {
    expect(iranQuery({ brand: "Xyzbrand", title: "Siyah Model", categoryName: "بافت و ژاکت" })).toBe("Xyzbrand بافت");
  });

  it("برند تکراری در اسم دوباره نمی‌آید", () => {
    expect(iranQuery({ brand: "Tudors", title: "Tudors Erkek Kazak 2310", categoryName: "بافت" })).toBe("Tudors 2310");
  });

  it("بی‌برند و بی‌کد: فقط اسم", () => {
    expect(iranQuery({ brand: "", title: "Kadın Elbise", categoryName: "لباس" })).toBe("Kadın Elbise");
  });
});

const torob = {
  results: [
    { is_adv: true, price: 14_500_000, name1: "کفش زنانه EXXY 5PR", name2: "", shop_text: "در گالری", web_client_absolute_url: "/p/a/", image_url: "https://img/a.jpg" },
    { is_adv: false, price: 23_220_000, name1: "اسنیکر مردانه KHAKI BELO 5PR U.S. Polo Assn.", name2: "", shop_text: "در ایران هفت هشت", web_client_absolute_url: "/p/b/x/", image_url: "https://img/b.jpg" },
    { is_adv: false, price: 17_955_000, name1: "کفش یو اس پولو قهوه ای BELO 5PR اورجینال", name2: "", shop_text: "در ۳ فروشگاه", web_client_absolute_url: "/p/c/", image_url: "" },
    { is_adv: false, price: 24_550_000, name1: "کفش یو اس پولو ELDORADO 5PR", name2: "", shop_text: "در ایران تامی", web_client_absolute_url: "/p/d/", image_url: "" },
    { is_adv: false, price: 0, name1: "ناموجود BELO 5PR", name2: "", shop_text: "", web_client_absolute_url: "/p/e/", image_url: "" },
  ],
};

describe("خواندن نتیجه‌ی ترب", () => {
  const offers = parseTorob(torob, "U.S. Polo Assn. BELO 5PR");

  it("تبلیغ و کالای بی‌قیمت کنار می‌روند", () => {
    expect(offers.map((o) => o.price)).toEqual([23_220_000, 17_955_000, 24_550_000]);
  });

  it("کالایی که همه‌ی کلمه‌های مدل را دارد «همین مدل» است", () => {
    expect(offers.map((o) => o.sameModel)).toEqual([true, true, false]);
  });

  it("برند هر کالا: «یو اس پولو» و «U.S. Polo» هر دو همین برندند", () => {
    expect(offers.map((o) => o.sameBrand)).toEqual([true, true, true]);
  });

  it("پیوند کامل ترب و فروشگاه", () => {
    expect(offers[0]).toMatchObject({ link: "https://torob.com/p/b/x/", shop: "ایران هفت هشت", image: "https://img/b.jpg" });
  });

  it("جواب خراب: فهرست خالی", () => {
    expect(parseTorob({ nope: 1 }, "x")).toEqual([]);
  });
});

describe("همین برند", () => {
  it("برند لاتین با نقطه و فاصله‌ی متفاوت", () => {
    const m = brandMatcher("U.S. Polo Assn.");
    expect(m("کفش US POLO مردانه")).toBe(true);
    expect(m("U.S.Polo Assn. کیف")).toBe(true);
    expect(m("پولوشرت ساده مردانه")).toBe(false);
  });

  it("اسم فارسی برند، با یا بی‌فاصله", () => {
    expect(brandMatcher("U.S. Polo Assn.")("کفش یو اس پولو قهوه ای")).toBe(true);
    expect(brandMatcher("Pierre Cardin")("ست پیژامه پیرکاردین مشکی")).toBe(true);
    expect(brandMatcher("Pierre Cardin")("سویشرت دورس کلاه‌دار")).toBe(false);
  });

  it("برند یک‌کلمه‌ای فقط کلمه‌ی کامل", () => {
    const m = brandMatcher("Kip");
    expect(m("پیراهن Kip مردانه")).toBe(true);
    expect(m("Skipper shirt")).toBe(false);
  });

  it("همان نوع کالا: کلمه‌ی فارسی جست‌وجو در اسمش هست", () => {
    const offers = parseTorob(
      { results: [
        { price: 3_000_000, name1: "سویشرت مردانه پیرکاردین", web_client_absolute_url: "/p/1/" },
        { price: 36_000_000, name1: "ساعت مچی پیرکاردین", web_client_absolute_url: "/p/2/" },
      ] },
      "Pierre Cardin سویشرت",
      "Pierre Cardin",
    );
    expect(offers.map((o) => [o.sameBrand, o.sameKind])).toEqual([[true, true], [true, false]]);
  });

  it("برند از روی متن جست‌وجو هم پیدا می‌شود", () => {
    const offers = parseTorob(
      { results: [
        { price: 3_000_000, name1: "سویشرت پیر کاردین مشکی", shop_text: "در الف", web_client_absolute_url: "/p/1/" },
        { price: 900_000, name1: "سویشرت دورس سه نخ", shop_text: "در ب", web_client_absolute_url: "/p/2/" },
      ] },
      "پیر کاردین سویشرت",
    );
    expect(offers.map((o) => o.sameBrand)).toEqual([true, false]);
  });
});

describe("خلاصه‌ی قیمت‌های ایران", () => {
  it("ارزان‌ترین، وسط و سود تو اگر به همان قیمت بفروشی", () => {
    expect(summarize([17_955_000, 23_220_000, 20_000_000], 13_558_000)).toEqual({
      count: 3,
      lowest: 17_955_000,
      median: 20_000_000,
      profitAtLowest: 4_397_000,
    });
  });

  it("تعداد زوج: میانگین دو وسطی", () => {
    expect(summarize([10, 20, 30, 40], 5)!.median).toBe(25);
  });

  it("بدون قیمت: چیزی نیست", () => {
    expect(summarize([], 1)).toBeUndefined();
  });
});
