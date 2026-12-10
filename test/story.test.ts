import { describe, expect, it } from "vitest";
import { buildStory, emptyShop } from "../src/core/story.ts";

const base = {
  brand: "Pierre Cardin",
  title: "Pierre Cardin Siyah Slim Fit Basic Sweatshirt 50333998-VR046",
  categoryName: "بافت و ژاکت",
  salePrice: 7_990_000,
  facts: {
    sizes: [
      { size: "S", inStock: false },
      { size: "M", inStock: true },
      { size: "L", inStock: true },
    ],
    fit: "large" as const,
    cut: "Slim Fit",
    colors: [{ name: "Siyah", price: 919.6 }, { name: "Bordo", price: 919.6 }],
  },
  shop: emptyShop,
};

describe("استوری تک‌کالا", () => {
  it("اسم کوتاه بدون برند و کد کالا، و سایزهای موجود", () => {
    const s = buildStory(base);
    expect(s.brand).toBe("Pierre Cardin");
    expect(s.name).toBe("Siyah Slim Fit Basic Sweatshirt");
    expect(s.sizes).toBe("M، L");
    expect(s.salePrice).toBe("۷٬۹۹۰٬۰۰۰");
    expect(s.before).toBeUndefined();
  });

  it("تخفیف واقعی: قیمت قبل و درصد", () => {
    const s = buildStory({ ...base, before: { price: 14_920_000, percentOff: 46 } });
    expect(s.before).toEqual({ price: "۱۴٬۹۲۰٬۰۰۰", percentOff: "۴۶" });
    expect(s.caption).toContain("۴۶٪ تخفیف واقعی");
    expect(s.caption).toContain("۱۴٬۹۲۰٬۰۰۰");
  });

  it("بدون مشخصات صفحه، پایین استوری خالی است و کپشن «دایرکت» می‌گوید", () => {
    const s = buildStory(base);
    expect(s.footer).toEqual([]);
    expect(s.delivery).toBe("قیمت نهایی، با کرایه");
    expect(s.caption).toContain("برای سفارش دایرکت بده");
  });

  it("با مشخصات صفحه: شهر تحویل، آیدی و راه سفارش", () => {
    const shop = { pageName: "ناز شاپ", instagram: "@naz.shop", contact: "تلگرام @naz_order", city: "مشهد" };
    const s = buildStory({ ...base, shop });
    expect(s.delivery).toBe("قیمت نهایی، تحویل در مشهد");
    expect(s.footer).toEqual(["@naz.shop", "تلگرام @naz_order"]);
    expect(s.caption).toContain("برای سفارش: تلگرام @naz_order");
    expect(s.caption).toContain("#مشهد");
    expect(s.telegram).toContain("@naz.shop");
    expect(s.telegram).not.toContain("#");
  });

  it("کپشن: قیمت، سایز، راهنمای اندازه، دوخت، رنگ‌ها و هشتگ‌ها", () => {
    const c = buildStory(base).caption;
    expect(c).toContain("Pierre Cardin | Siyah Slim Fit Basic Sweatshirt");
    expect(c).toContain("قیمت: ۷٬۹۹۰٬۰۰۰ تومان");
    expect(c).toContain("سایز M، L موجوده");
    expect(c).toContain("یه سایز بزرگ‌تر بردار");
    expect(c).toContain("Slim Fit");
    expect(c).toContain("رنگای دیگه‌شم داریم");
    expect(c).toContain("#PierreCardin");
    expect(c).toContain("#خرید_از_ترکیه");
    expect(c).toContain("#بافت_و_ژاکت");
  });

  it("فقط عکس‌های Trendyol پذیرفته می‌شوند، تا ۸ تا", () => {
    const ok = "https://cdn.dsmcdn.com/ty1965/prod/a/1_org_zoom.jpg";
    const s = buildStory({ ...base, images: [ok, "javascript:alert(1)", ...Array(10).fill(ok.replace("1_", "2_"))] });
    expect(s.images[0]).toBe(ok);
    expect(s.images).toHaveLength(2);
  });

  it("سایز کفش کوتاه می‌شود: «۳۷ تا ۴۷»، با ۴۲,۵ و ۴۲.۵ یکی", () => {
    const sizes = ["37", "38", "38,5", "42,5", "47", "42.5"].map((size) => ({ size, inStock: true }));
    expect(buildStory({ ...base, facts: { sizes } }).sizes).toBe("37 تا 47");
    const many = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL"].map((size) => ({ size, inStock: true }));
    expect(buildStory({ ...base, facts: { sizes: many } }).sizes).toBe("XS تا 4XL");
  });

  it("مشخصات کوتاه برای روی استوری", () => {
    expect(buildStory(base).details).toEqual(["یه سایز بزرگ‌تر بردار", "مدل Slim Fit", "رنگای دیگه هم داریم"]);
  });
});
