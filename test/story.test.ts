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
    ],
    fit: "large" as const,
    cut: "Slim Fit",
    colors: [{ name: "Siyah", price: 919.6 }, { name: "Bordo", price: 919.6 }],
  },
  shop: emptyShop,
};
const shop = { pageName: "ناز شاپ", instagram: "@naz.shop", contact: "تلگرام @naz_order", city: "مشهد" };

describe("استوری تک‌کالا", () => {
  it("اسم کوتاه بدون برند و کد کالا", () => {
    const s = buildStory(base);
    expect(s.brand).toBe("Pierre Cardin");
    expect(s.name).toBe("Siyah Slim Fit Basic Sweatshirt");
    expect(s.salePrice).toBe("۷٬۹۹۰٬۰۰۰");
    expect(s.before).toBeUndefined();
  });

  it("موجودی، سایز و رنگ را با دایرکت می‌پرسند؛ سایزها فهرست نمی‌شوند", () => {
    const s = buildStory(base);
    expect(s.ask).toBe("موجودی، سایز و رنگ: دایرکت");
    expect(s.details).toEqual(["یه سایز بزرگ‌تر بردار", "مدل Slim Fit"]);
    for (const c of s.captions) {
      expect(c.text).not.toContain("سایز M");
      expect(c.text).toContain("برای استعلام موجودی، سایزبندی و رنگبندی");
    }
  });

  it("سه نمونه کپشن: دوستانه، کوتاه و حراجی", () => {
    const s = buildStory({ ...base, before: { price: 14_920_000, percentOff: 46 } });
    expect(s.captions.map((c) => c.label)).toEqual(["دوستانه", "کوتاه", "حراجی"]);
    const [friendly, short, sale] = s.captions.map((c) => c.text);
    expect(friendly).toContain("😍 Pierre Cardin | Siyah Slim Fit Basic Sweatshirt");
    expect(friendly).toContain("۴۶٪ تخفیف واقعی خورده");
    expect(friendly).toContain("یه کوچولو کوچیک کار شده");
    expect(friendly).toContain("مدلش Slim Fit");
    expect(short!.split("\n").length).toBeLessThan(friendly!.split("\n").length);
    expect(short).toContain("۷٬۹۹۰٬۰۰۰ تومان");
    expect(sale).toContain("۴۶٪ تخفیف واقعی");
    expect(sale).toContain("۱۴٬۹۲۰٬۰۰۰");
    for (const t of [friendly, short, sale]) {
      expect(t).toContain("#PierreCardin");
      expect(t).toContain("#خرید_از_ترکیه");
      expect(t).toContain("#بافت_و_ژاکت");
    }
  });

  it("بدون تخفیف، کپشن حراجی ادعای تخفیف نمی‌کند", () => {
    const sale = buildStory(base).captions[2]!.text;
    expect(sale).not.toContain("تخفیف");
    expect(sale).toContain("۷٬۹۹۰٬۰۰۰");
  });

  it("بدون مشخصات صفحه، پایین استوری خالی است و «دایرکت بده» می‌گوید", () => {
    const s = buildStory(base);
    expect(s.footer).toEqual([]);
    expect(s.delivery).toBe("قیمت نهایی، با کرایه");
    expect(s.captions[0]!.text).toContain("دایرکت بده");
  });

  it("با مشخصات صفحه: شهر تحویل، آیدی و راه سفارش", () => {
    const s = buildStory({ ...base, shop });
    expect(s.delivery).toBe("قیمت نهایی، تحویل در مشهد");
    expect(s.footer).toEqual(["@naz.shop", "تلگرام @naz_order"]);
    expect(s.captions[0]!.text).toContain("تلگرام @naz_order");
    expect(s.captions[0]!.text).toContain("#مشهد");
    expect(s.telegram).toContain("@naz.shop");
    expect(s.telegram).not.toContain("#");
  });

  it("فقط عکس‌های Trendyol پذیرفته می‌شوند، تا ۸ تا", () => {
    const ok = "https://cdn.dsmcdn.com/ty1965/prod/a/1_org_zoom.jpg";
    const s = buildStory({ ...base, images: [ok, "javascript:alert(1)", ...Array(10).fill(ok.replace("1_", "2_"))] });
    expect(s.images[0]).toBe(ok);
    expect(s.images).toHaveLength(2);
  });

  it("عکس‌هایی که افزونه به استودیو داده («/img/…») هم پذیرفته می‌شوند", () => {
    const local = `/img/${"a".repeat(64)}.jpg`;
    expect(buildStory({ ...base, images: [local, "/img/../x.jpg"] }).images).toEqual([local]);
  });

  it("متن‌های انگلیسی برای تم مینیمال", () => {
    const s = buildStory({ ...base, shop, before: { price: 14_920_000, percentOff: 46 } });
    expect(s.en).toEqual({
      salePrice: "7,990,000",
      before: { price: "14,920,000", percentOff: "46" },
      ask: "DM for stock, sizes & colors",
      delivery: "Final price · Shipping included",
      details: ["Runs small · Size up", "Slim Fit"],
    });
  });

  it("رنگ‌های کالا با اسم فارسی و انگلیسی و رنگ دایره", () => {
    const names = ["Siyah", "Bordo", "Lacivert", "Gri Melanj", "Koyu Yeşil", "Açık Mavi", "Siyah-Beyaz", "Çok Renkli", "Petrol", "Koyu Yesil"];
    const s = buildStory({ ...base, facts: { colors: names.map((name) => ({ name, price: 1 })) } });
    expect(s.colors.map((c) => c.fa)).toEqual(["مشکی", "زرشکی", "سرمه‌ای", "طوسی ملانژ", "سبز تیره", "آبی روشن", "مشکی و سفید", "چندرنگ", "سبز نفتی", "سبز تیره"]);
    expect(s.colors.map((c) => c.en)).toEqual(["Black", "Burgundy", "Navy", "Grey Melange", "Dark Green", "Light Blue", "Black & White", "Multicolor", "Petrol", "Dark Green"]);
    expect(s.colors[0]!.hex).toBe("#111111");
    expect(s.colors[6]).toMatchObject({ hex: "#111111", hex2: "#FFFFFF" });
    expect(s.colors[7]!.hex).toBe("multi");
    for (const c of s.colors) expect(c.hex).toBeTruthy();
    expect(buildStory({ ...base, facts: { colors: [{ name: "Siyah", price: 1 }] } }).colors).toEqual([]);
  });

  it("رنگ ناشناخته هم دایره دارد", () => {
    const s = buildStory({ ...base, facts: { colors: [{ name: "Zümrüt", price: 1 }, { name: "Siyah", price: 1 }] } });
    expect(s.colors[0]!.hex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("اسم‌های دوکلمه‌ای رایج", () => {
    const names = ["Zümrüt", "Bebe Mavisi", "Kırık Beyaz", "Siyah"];
    const s = buildStory({ ...base, facts: { colors: names.map((name) => ({ name, price: 1 })) } });
    expect(s.colors.map((c) => c.en)).toEqual(["Emerald", "Baby Blue", "Off-White", "Black"]);
    expect(s.colors.map((c) => c.fa)).toEqual(["زمردی", "آبی نوزادی", "شیری", "مشکی"]);
  });
});
