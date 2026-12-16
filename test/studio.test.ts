import { describe, expect, it } from "vitest";
import { createStudio } from "../src/core/studio.ts";
import { createMemoryStore } from "../src/core/memory-store.ts";
import { createSqliteStore } from "../src/core/sqlite-store.ts";
import { UserError } from "../src/core/errors.ts";
import { roundDownSalePrice } from "../src/core/pricing.ts";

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

  describe("ارزش سفارش دارد؟ (نظر استودیو)", () => {
    const verdict = (input: Parameters<ReturnType<typeof studio>["priceProduct"]>[0], s = studio()) =>
      intermediary(s.priceProduct(input)).verdict;

    it("حراج بزرگ برند با سود خوب: سبز", () => {
      // سویشرت U.S. Polo: ۶۹۲٫۵۳ لیر، قبل ۱٬۸۹۹٫۹۵؛ فروش ۶٬۹۹۰٬۰۰۰ در برابر ۱۲٬۳۳۰٬۰۰۰ = ۴۳٪ آف.
      const v = verdict({ sourcePrice: "692.53", categoryId: "knit", originalPrice: "1899.95", discounted: true });
      expect(v.level).toBe("good");
      expect(v.title).toBe("ارزش سفارش و پست حراج دارد");
      expect(v.reasons.join(" ")).toContain("۴۳٪");
    });

    it("تخفیف کوچک که برای مشتری آف نمی‌ماند: زرد، «قابل فروش، ولی حراج نیست»", () => {
      const v = verdict({ sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "2299", discounted: true });
      expect(v.level).toBe("ok");
      expect(v.title).toBe("قابل فروش، ولی حراج نیست");
      expect(v.reasons.join(" ")).toContain("کمتر از ۵٪");
    });

    it("وقتی با کف سود از قیمت اصلی کالا گران‌تر می‌شود: قرمز", () => {
      const v = verdict({ sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "1900" });
      expect(v.level).toBe("bad");
      expect(v.title).toBe("نمی‌صرفد");
    });

    it("کالای عادی بدون تخفیف: زرد، با سود و سهم کرایه", () => {
      const v = verdict({ sourcePrice: "1989.06", categoryId: "shoes" });
      expect(v.level).toBe("ok");
      expect(v.title).toBe("قابل فروش");
      expect(v.reasons.join(" ")).toMatch(/سود تو/);
    });

    it("کرایه‌ی تخمینی یا نرخ قدیمی: «اول چک کن»", () => {
      expect(verdict({ sourcePrice: "1500", categoryId: "cosmetics" }).level).toBe("check");
      const stale = studio(() => new Date("2026-12-08T09:00:00+03:30"));
      const v = verdict({ sourcePrice: "692.53", categoryId: "knit", originalPrice: "1899.95", discounted: true }, stale);
      expect(v.level).toBe("check");
      expect(v.title).toBe("اول نرخ امروز را وارد کن");
    });

    it("حراج بزرگ بدون تیک «تخفیف خورده»: یادآوری که سود بیشتری می‌شود گرفت", () => {
      const v = verdict({ sourcePrice: "692.53", categoryId: "knit", originalPrice: "1899.95" });
      expect(v.reasons.join(" ")).toContain("تیک «تخفیف خورده»");
      const ticked = verdict({ sourcePrice: "692.53", categoryId: "knit", originalPrice: "1899.95", discounted: true });
      expect(ticked.reasons.join(" ")).not.toContain("تیک «تخفیف خورده»");
    });

    it("قیمت موقت و کرایه‌ی سنگین در دلیل‌ها می‌آیند", () => {
      const flash = verdict({ sourcePrice: "692.53", categoryId: "knit", originalPrice: "1899.95", discounted: true, flash: true });
      expect(flash.reasons.join(" ")).toContain("قیمت موقت");
      // تیشرت ارزان: کرایه ۱۳۰ هزار روی ۷۳۰ هزار مبلغ کالا = بیش از ۱۵٪ قیمت روش.
      const cheap = verdict({ sourcePrice: "112.5", categoryId: "tshirt" });
      expect(cheap.reasons.join(" ")).toContain("کرایه");
      expect(cheap.reasons.join(" ")).toContain("گران‌تر از رقبا");
    });
  });

  describe("کالاهای مشابه همان صفحه", () => {
    const card = (title: string, sourcePrice: string, extra: Record<string, unknown> = {}) => ({
      title,
      link: `https://www.trendyol.com/brand/${title.replace(/ /g, "-")}-p-1`,
      sourcePrice,
      categoryId: "knit",
      ...extra,
    });

    it("هر کالا قیمت فروش، سود و نظر استودیو می‌گیرد و بهترین‌ها اول می‌آیند", () => {
      const list = studio().compareSimilar([
        card("full price", "1500"),
        card("big sale", "692.53", { originalPrice: "1899.95", brand: "U.S. Polo Assn." }),
        card("tiny sale", "1839.2", { originalPrice: "1900", categoryId: "shoes" }),
      ]);
      expect(list.map((x) => x.title)).toEqual(["big sale", "full price", "tiny sale"]);
      const best = list[0]!;
      // تخفیف ≥ ۲۰٪ است، پس خودش «تخفیف خورده» حساب می‌شود؛ همان ۶٬۹۹۰٬۰۰۰ و ۴۳٪ آف.
      expect(best.salePrice).toBe(6_990_000);
      expect(best.percentOff).toBe(43);
      expect(best.verdict.level).toBe("good");
      expect(best.profit).toBeGreaterThan(0);
      expect(best.brand).toBe("U.S. Polo Assn.");
      expect(list[2]!.verdict.level).toBe("bad");
    });

    it("کالای بی‌دسته یا با قیمت خراب کنار گذاشته می‌شود، نه اینکه کل فهرست خطا بدهد", () => {
      const list = studio().compareSimilar([
        card("no category", "500", { categoryId: undefined }),
        card("bad price", "abc"),
        card("ok", "900"),
      ]);
      expect(list.map((x) => x.title)).toEqual(["ok"]);
    });
  });

  describe("کالاهای ذخیره‌شده", () => {
    const route = "intermediary-tr";
    const shoes = { sourcePrice: "1989.06", categoryId: "shoes" };
    // ساعت قابل جلو بردن تا ترتیب «جدیدترین اول» معلوم باشد.
    function setup() {
      let now = today().getTime();
      const s = createStudio({ store: makeStore(), clock: () => new Date(now) });
      return { s, later: (minutes: number) => (now += minutes * 60_000) };
    }

    it("کالا با قیمت همان لحظه ذخیره می‌شود و فهرست جدیدترین را اول نشان می‌دهد", () => {
      const { s, later } = setup();
      s.saveProduct({ input: shoes, title: "U.S. Polo Belo", link: "https://t/1", note: "سایز ۴۱" });
      later(5);
      s.saveProduct({ input: { sourcePrice: "300", categoryId: "tshirt" }, title: "تیشرت", link: "", note: "" });
      const list = s.listProducts();
      expect(list.map((p) => p.title)).toEqual(["تیشرت", "U.S. Polo Belo"]);
      const belo = list[1]!;
      expect(belo.note).toBe("سایز ۴۱");
      expect(belo.saved.find((x) => x.routeId === route)).toMatchObject({
        routeRate: 6490,
        routePrice: 13_558_000,
        salePrice: 15_990_000, // 13,558,000 × 1.17 = 15,862,860 → رُند بالا 15,990,000
      });
    });

    it("عکس‌ها، برند و نشانه‌های صفحه با کالا ذخیره می‌شوند (برای استوری)", () => {
      const { s } = setup();
      const extra = { brand: "Puma", images: "https://cdn.dsmcdn.com/a.jpg https://cdn.dsmcdn.com/b.jpg", facts: '{"fit":"large"}' };
      s.saveProduct({ input: shoes, title: "کفش", link: "", note: "", extra });
      expect(s.listProducts()[0]!.extra).toEqual(extra);
      s.saveProduct({ input: shoes, title: "بی‌عکس", link: "", note: "" });
      expect(s.listProducts()[0]!.extra).toEqual({});
    });

    it("باز کردن دوباره‌ی همان کالا با افزونه، عکس‌ها و نشانه‌های کالای ذخیره‌شده را تازه می‌کند", () => {
      const { s } = setup();
      const link = "https://www.trendyol.com/puma/speedcat-p-777";
      s.saveProduct({ input: shoes, title: "کفش", link, note: "سایز ۴۱", bestSizes: "42" });
      const before = s.listProducts()[0]!;
      s.refreshExtra(`${link}?boutiqueId=61`, { brand: "Puma", images: "https://cdn.dsmcdn.com/a.jpg", facts: "{}" });
      const after = s.listProducts()[0]!;
      expect(after.extra).toEqual({ brand: "Puma", images: "https://cdn.dsmcdn.com/a.jpg", facts: "{}" });
      expect({ ...after, extra: before.extra }).toEqual(before);
      // بدون عکس، چیزی پاک نمی‌شود.
      s.refreshExtra(link, { brand: "", images: "", facts: "" });
      expect(s.listProducts()[0]!.extra.images).toBe("https://cdn.dsmcdn.com/a.jpg");
    });

    it("سایز پرفروش با کالا ذخیره می‌شود و با ویرایش اسم می‌ماند", () => {
      const { s } = setup();
      s.saveProduct({ input: shoes, title: "سویشرت", link: "", note: "", bestSizes: "L، XL" });
      const [p] = s.listProducts();
      expect(p!.bestSizes).toBe("L، XL");
      s.updateProduct(p!.id, { input: shoes, title: "سویشرت مشکی", link: "", note: "", bestSizes: "L، XL" });
      expect(s.listProducts()[0]).toMatchObject({ title: "سویشرت مشکی", bestSizes: "L، XL", savedAt: p!.savedAt });
      s.saveProduct({ input: shoes, title: "بی‌سایز", link: "", note: "" });
      expect(s.listProducts()[0]!.bestSizes).toBe("");
    });

    it("«با نرخ امروز» با نرخ تازه حساب می‌شود و قیمت ذخیره‌شده عوض نمی‌شود", () => {
      const { s } = setup();
      s.saveProduct({ input: shoes, title: "Belo", link: "", note: "" });
      s.setRouteRate(route, "7000");
      const [belo] = s.listProducts();
      const saved = belo!.saved.find((x) => x.routeId === route)!;
      const now = belo!.today.find((x) => x.routeId === route)!;
      expect(saved.routeRate).toBe(6490);
      expect(saved.salePrice).toBe(15_990_000);
      expect(now.routeRate).toBe(7000);
      expect(now.salePrice).toBe(17_490_000); // 1,989.06 × 7,000 + 650,000 = 14,573,420 → 14,573,000 × 1.17
    });

    it("جست‌وجو در عنوان و یادداشت، و فیلتر دسته", () => {
      const { s } = setup();
      s.saveProduct({ input: shoes, title: "U.S. Polo Belo", link: "", note: "مشکی" });
      s.saveProduct({ input: { sourcePrice: "300", categoryId: "tshirt" }, title: "Tudors تیشرت", link: "", note: "سفید" });
      expect(s.listProducts({ query: "polo" }).map((p) => p.title)).toEqual(["U.S. Polo Belo"]);
      expect(s.listProducts({ query: "سفید" }).map((p) => p.title)).toEqual(["Tudors تیشرت"]);
      expect(s.listProducts({ categoryId: "shoes" }).map((p) => p.title)).toEqual(["U.S. Polo Belo"]);
    });

    it("ویرایش با حساب دوباره همان کالا را به‌روز می‌کند؛ حذف پاکش می‌کند", () => {
      const { s } = setup();
      const id = s.saveProduct({ input: shoes, title: "Belo", link: "", note: "" });
      s.setRouteRate(route, "7000");
      s.updateProduct(id, { input: { ...shoes, sourcePrice: "1000" }, title: "Belo ۴۲", link: "", note: "" });
      const [p] = s.listProducts();
      expect(p!.id).toBe(id);
      expect(p!.title).toBe("Belo ۴۲");
      expect(p!.input.sourcePrice).toBe("1000");
      expect(p!.saved.find((x) => x.routeId === route)!.routeRate).toBe(7000);
      expect(s.getProduct(id)?.title).toBe("Belo ۴۲");
      s.deleteProduct(id);
      expect(s.listProducts()).toEqual([]);
      expect(s.getProduct(id)).toBeUndefined();
    });

    it("ویرایش فقط اسم یا یادداشت، تاریخ و قیمت ذخیره‌شده را نگه می‌دارد (قیمتی که به مشتری گفته شده)", () => {
      const { s } = setup();
      const id = s.saveProduct({ input: shoes, title: "Belo", link: "", note: "" });
      const before = s.getProduct(id)!;
      s.setRouteRate(route, "7000");
      s.updateProduct(id, { input: shoes, title: "Belo", link: "", note: "سایز ۴۱" });
      const after = s.getProduct(id)!;
      expect(after.note).toBe("سایز ۴۱");
      expect(after.savedAt).toBe(before.savedAt);
      expect(after.saved).toEqual(before.saved);
    });

    it("لینک کالا فقط http یا https پذیرفته می‌شود", () => {
      const { s } = setup();
      const bad = { input: shoes, title: "x", link: "javascript:alert(1)", note: "" };
      expect(() => s.saveProduct(bad)).toThrow(UserError);
      expect(s.saveProduct({ ...bad, link: "https://www.trendyol.com/x-p-1" })).toBeGreaterThan(0);
      expect(s.saveProduct({ ...bad, link: "" })).toBeGreaterThan(0);
    });

    it("کالایی که حساب نمی‌شود ذخیره هم نمی‌شود", () => {
      const { s } = setup();
      expect(() => s.saveProduct({ input: { sourcePrice: "abc", categoryId: "shoes" }, title: "", link: "", note: "" })).toThrow(UserError);
      expect(s.listProducts()).toEqual([]);
    });
  });

  it("وزن‌های پیش‌فرض طبق پژوهش و وزن‌های واقعی واسطه؛ کاپشن دو دسته است", () => {
    const weights = Object.fromEntries(
      studio().listCategories().map((c) => [c.name, c.defaultWeightGrams]),
    );
    expect(weights).toMatchObject({
      "تیشرت": 200,
      "بافت و ژاکت": 500,
      "جین و شلوار": 600,
      "گرمکن و شلوار اسلش": 450,
      "کاپشن سبک": 600,
      "کاپشن پفی و پالتو": 1000,
      "بوت و نیم‌بوت": 1000,
      "کیف": 500,
    });
    const ids = studio().listCategories().map((c) => c.id);
    expect(ids.indexOf("puffer")).toBe(ids.indexOf("jacket") + 1);
    const r = intermediary(studio().priceProduct({ sourcePrice: "1000", categoryId: "puffer" }));
    expect(r.shippingFee).toBe(650_000);
  });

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

    it("کیف با کرایه‌ی کیلویی و وزن پیش‌فرض ۰.۵ کیلو قیمت می‌خورد", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1000", categoryId: "bag" }));
      expect(r.shippingFee).toBe(325_000);
      expect(r.routePrice).toBe(6_815_000); // 6,490,000 + 325,000
    });

    it("دسته‌ی استعلامی کرایه‌ی تخمینی می‌گیرد: کیلویی ۶۵۰ هزار با وزن پیش‌فرض، و هشدار نارنجی", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1500", categoryId: "cosmetics" }));
      expect(r.shippingEstimated).toBe(true);
      expect(r.awaitingShippingQuote).toBe(false);
      expect(r.shippingFee).toBe(97_500); // ۰٫۱۵ کیلو
      expect(r.routePrice).toBe(9_832_000); // 9,735,000 + 97,500
      expect(r.sale).not.toBeNull();
      expect(r.warnings).toContainEqual(
        expect.objectContaining({ kind: "estimated-shipping", severity: "orange" }),
      );
    });

    it("وزن عطر از روی حجم حدس زده می‌شود: ۱۰۰ میل ≈ ۰٫۴ کیلو با شیشه و جعبه", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "1500", categoryId: "perfume", volumeMl: "۱۰۰" }),
      );
      expect(r.shippingFee).toBe(260_000);
      const small = intermediary(
        studio().priceProduct({ sourcePrice: "1500", categoryId: "perfume", volumeMl: "50" }),
      );
      expect(small.shippingFee).toBe(178_750); // ۰٫۲۷۵ کیلو
    });

    it("حجم فقط وزن عطر و ادکلن را عوض می‌کند؛ کرم ۵۰ میل همان وزن پیش‌فرض آرایشی است", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "1500", categoryId: "cosmetics", volumeMl: "50" }),
      );
      expect(r.shippingFee).toBe(97_500);
    });

    it("وزن نوشته‌شده بر حدس از روی حجم مقدم است", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "1500", categoryId: "perfume", volumeMl: "100", weightKg: "0.6" }),
      );
      expect(r.shippingFee).toBe(390_000);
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

  describe("نرخ بازار لیر (tgju)", () => {
    const route = "intermediary-tr";
    function withClock(start: string) {
      let now = new Date(start);
      const s = studio(() => now);
      return { s, at: (iso: string) => (now = new Date(iso)) };
    }

    it("نرخ بازار کنار نرخ واسطه می‌آید، با فاصله‌ی درصدی", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      const st = s.routeRateStatus()[0]!;
      expect(st.market).toEqual({ toman: 5610, day: "2026-12-05", fetchedAt: "2026-12-05T06:30:00.000Z", gapPercent: 16 });
    });

    it("بازار تکان نخورده: نرخ واسطه‌ی سه روز پیش هشدار ندارد", () => {
      const { s, at } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      at("2026-12-08T10:00:00+03:30");
      s.recordMarketRate(5650); // +۰٫۷٪
      expect(s.routeRateStatus()[0]!.warning).toBeUndefined();
      expect(s.priceProduct({ sourcePrice: "1000", categoryId: "shoes" }).routes[0]!.warnings).toEqual([]);
    });

    it("بازار ۲٪ یا بیشتر جابه‌جا شده: هشدار که نرخ واسطه را دوباره بپرس", () => {
      const { s, at } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      at("2026-12-08T10:00:00+03:30");
      s.recordMarketRate(5800); // +۳٫۴٪
      const w = s.routeRateStatus()[0]!.warning;
      expect(w).toEqual(expect.objectContaining({ kind: "market-moved", movePercent: 3.4 }));
      expect(w!.message).toContain("۳٫۴٪ بالا رفته");
      expect(s.priceProduct({ sourcePrice: "1000", categoryId: "shoes" }).routes[0]!.warnings[0]!.kind).toBe("market-moved");
    });

    it("پایین آمدن بازار هم گفته می‌شود", () => {
      const { s, at } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      at("2026-12-06T10:00:00+03:30");
      s.recordMarketRate(5440); // −۳٪
      expect(s.routeRateStatus()[0]!.warning!.message).toContain("۳٪ پایین آمده");
    });

    it("نرخ تازه‌ی واسطه هشدار را برمی‌دارد", () => {
      const { s, at } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      at("2026-12-08T10:00:00+03:30");
      s.recordMarketRate(5800);
      s.setRouteRate(route, "6700");
      expect(s.routeRateStatus()[0]!.warning).toBeUndefined();
    });

    it("نرخ بازارِ روز ثبت نرخ واسطه نیست: همان هشدار سن نرخ", () => {
      const { s } = withClock("2026-12-08T10:00:00+03:30");
      s.recordMarketRate(5610);
      expect(s.routeRateStatus()[0]!.warning).toEqual(expect.objectContaining({ kind: "stale-route-rate", ageDays: 3 }));
    });

    it("قیمت روش با لیر بازار هم حساب می‌شود (همان کرایه و رُند)", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      const r = s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }).routes[0]!;
      expect(r.routePrice).toBe(13_558_000);
      // ۱٬۹۸۹٫۰۶ × ۵٬۶۱۰ = ۱۱٬۱۵۸٬۶۲۶٫۶ + ۶۵۰٬۰۰۰ → ۱۱٬۸۰۸٬۰۰۰
      expect(r.atMarket).toEqual(
        expect.objectContaining({ rate: 5610, day: "2026-12-05", goodsToman: 11_158_626, routePrice: 11_808_000 }),
      );
    });

    it("با لیر بازار، تمام‌شده و قیمت فروش و سود هم حساب می‌شوند", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      const r = s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }).routes[0]!;
      const m = r.atMarket!.sale!;
      // همان هزینه‌ی جانبی ثابت، روی قیمت روش ارزان‌تر.
      expect(m.sideCosts.fixed).toBe(r.sale!.sideCosts.fixed);
      expect(m.landedCost).toBeLessThan(r.sale!.landedCost);
      expect(m.salePrice).toBeLessThan(r.sale!.salePrice);
      expect(m.profit).toBe(m.salePrice - m.landedCost);
    });

    it("کالای ذخیره‌شده و کالاهای حراج هم قیمت لیر بازار دارند", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      const id = s.saveProduct({ input: { sourcePrice: "1989.06", categoryId: "shoes" }, title: "کفش", link: "", note: "" });
      const view = s.getProduct(id)!;
      expect(view.todayMarket).toEqual([expect.objectContaining({ routeId: route, rate: 5610 })]);
      expect(view.todayMarket[0]!.salePrice!).toBeLessThan(view.today[0]!.salePrice!);
      const [offer] = s.compareSimilar([{ title: "کفش", link: "https://www.trendyol.com/x-p-1", sourcePrice: "1989.06", categoryId: "shoes" }]);
      expect(offer!.market).toEqual(expect.objectContaining({ rate: 5610 }));
      expect(offer!.market!.salePrice!).toBeLessThan(offer!.salePrice!);
    });

    it("سهم واسطه از نرخ (کارمزد پنهان) را هسته حساب می‌کند", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      s.recordMarketRate(5610);
      const r = s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }).routes[0]!;
      // ۱۳٬۵۵۸٬۰۰۰ − ۱۱٬۸۰۸٬۰۰۰
      expect(r.atMarket!.hiddenMarkup).toBe(1_750_000);
    });

    it("بدون نرخ بازار، مقایسه‌ای هم نیست", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      expect(s.priceProduct({ sourcePrice: "1000", categoryId: "shoes" }).routes[0]!.atMarket).toBeNull();
    });

    it("نرخ بازار صفر یا منفی ثبت نمی‌شود", () => {
      const { s } = withClock("2026-12-05T10:00:00+03:30");
      expect(() => s.recordMarketRate(0)).toThrow(UserError);
      expect(s.routeRateStatus()[0]!.market).toBeUndefined();
    });
  });

  describe("حاشیه‌ی سود و قیمت فروش", () => {
    it("بدون سود دسته‌ای، درصد سود از پله‌ی قیمت تمام‌شده می‌آید: بالای ۸ میلیون ۱۷٪", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.sale?.landedCost).toBe(13_558_000);
      expect(r.sale?.salePrice).toBe(15_990_000); // 13,558,000 + 2,304,860 = 15,862,860 → 15,990,000
      expect(r.sale?.profit).toBe(2_432_000);
      expect(r.sale?.roundingGain).toBe(127_140);
      expect(r.sale?.margin).toEqual({
        source: "tier",
        percentBp: 1700,
        fixedToman: 0,
        discountExtraBp: 0,
        floorApplied: false,
        tier: { fromToman: 8_000_000, upToToman: null, percentBp: 1700 },
      });
      expect(r.sale?.realMarginPercent).toBeCloseTo(15.21, 2); // 2,432,000 ÷ 15,990,000
    });

    it("ژاکت Tudors (قیمت تمام‌شده‌ی ۳ تا ۸ میلیون) با پله‌ی ۲۲٪", () => {
      const r = intermediary(studio().priceProduct({ sourcePrice: "908.46", categoryId: "knit" }));
      expect(r.sale?.margin.percentBp).toBe(2200);
      expect(r.sale?.salePrice).toBe(7_990_000); // 6,220,000 + 1,368,400 = 7,588,400
    });

    // ۳۶۲٫۱۰ لیر × ۶٬۴۹۰ + ۶۵۰٬۰۰۰ = ۳٬۰۰۰٬۰۲۹ → قیمت روش دقیقاً ۳٬۰۰۰٬۰۰۰
    it("مرز پله جزو پله‌ی پایین است", () => {
      const s = studio();
      s.updateSettings({ minProfitToman: "0" });
      const atEdge = intermediary(s.priceProduct({ sourcePrice: "362.10", categoryId: "shoes" }));
      expect(atEdge.sale?.landedCost).toBe(3_000_000);
      expect(atEdge.sale?.margin.percentBp).toBe(3000);
      const above = intermediary(s.priceProduct({ sourcePrice: "362.30", categoryId: "shoes" }));
      expect(above.sale?.landedCost).toBe(3_001_000);
      expect(above.sale?.margin.percentBp).toBe(2200);
    });

    // تیشرت ۳۰۰ لیری: ۱٬۹۴۷٬۰۰۰ + کرایه‌ی ۲۰۰ گرم ۱۳۰٬۰۰۰ = ۲٬۰۷۷٬۰۰۰
    const cheapTshirt = { sourcePrice: "300", categoryId: "tshirt", weightKg: "0.2" };

    it("کف سود: اگر سود درصدی کمتر از ۱٫۲ میلیون باشد، کف سود جایش را می‌گیرد", () => {
      const r = intermediary(studio().priceProduct(cheapTshirt));
      expect(r.sale?.landedCost).toBe(2_077_000);
      // ۳۰٪ = ۶۲۳٬۱۰۰ < ۱٬۲۰۰٬۰۰۰ → ۳٬۲۷۷٬۰۰۰ → ۳٬۴۹۰٬۰۰۰
      expect(r.sale?.salePrice).toBe(3_490_000);
      expect(r.sale?.margin.floorApplied).toBe(true);
      expect(r.sale?.profit).toBeGreaterThanOrEqual(1_200_000);
    });

    it("کف سود در تنظیمات قابل تغییر است (مثلاً ۱٫۵ میلیون)", () => {
      const s = studio();
      expect(s.getSettings().minProfitToman).toBe(1_200_000);
      s.updateSettings({ minProfitToman: "۱٬۵۰۰٬۰۰۰" });
      expect(intermediary(s.priceProduct(cheapTshirt)).sale?.salePrice).toBe(3_990_000); // 3,577,000
    });

    it("کالای تخفیف‌خورده (برند در حراج) ۱۵ واحد درصد سود بیشتر می‌گیرد", () => {
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "1989.06", categoryId: "shoes", discounted: true }),
      );
      expect(r.sale?.margin).toMatchObject({ percentBp: 1700, discountExtraBp: 1500 });
      expect(r.sale?.salePrice).toBe(17_990_000); // 13,558,000 × 1.32 = 17,896,560
    });

    it("برای پست، قیمت قبل همان مبلغ کالا بدون تخفیف است (قیمت خط‌خورده × نرخ) و درصد آف رو به پایین", () => {
      const shoes = { sourcePrice: "1989.06", categoryId: "shoes", discounted: true };
      const r = intermediary(studio().priceProduct({ ...shoes, originalPrice: "4000" }));
      // قبل: ۴٬۰۰۰ × ۶٬۴۹۰ = ۲۵٬۹۶۰٬۰۰۰. الان ۱۷٬۹۹۰٬۰۰۰؛ آف ۳۰٫۷٪ که ۳۰ گفته می‌شود تا ادعا بزرگ‌تر از واقعیت نباشد.
      expect(r.beforeDiscount).toEqual({ price: 25_960_000, percentOff: 30 });
      // آف کمتر از ۵٪ ارزش پست ندارد: Converse ۱۴٬۹۲۰٬۰۰۰ ← ۱۴٬۴۹۰٬۰۰۰ فقط ۲٪ است.
      const converse = { sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "2299" };
      expect(intermediary(studio().priceProduct(converse)).beforeDiscount).toBeNull();
      // بدون قیمت قبل، یا وقتی قیمت قبل بالاتر نیست، چیزی برای پست نیست.
      expect(intermediary(studio().priceProduct(shoes)).beforeDiscount).toBeNull();
      expect(intermediary(studio().priceProduct({ ...shoes, originalPrice: "1989.06" })).beforeDiscount).toBeNull();
    });

    it("قیمت فروش از مبلغ کالا بدون تخفیف (قیمت خط‌خورده × نرخ) بالاتر نمی‌رود", () => {
      // Converse با ۲۰٪ تخفیف: مبلغ بی‌تخفیف ۲٬۲۹۹ × ۶٬۴۹۰ = ۱۴٬۹۲۰٬۵۱۰؛ سقف رُند ۱۴٬۴۹۰٬۰۰۰.
      // چه تیک تخفیف بخورد (۱۶٬۹۹۰٬۰۰۰) چه نه (۱۴٬۹۹۰٬۰۰۰)، قیمت به سقف پایین می‌آید.
      const converse = { sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "2299" };
      for (const discounted of [true, false]) {
        const r = intermediary(studio().priceProduct({ ...converse, discounted }));
        expect(r.sale?.salePrice).toBe(14_490_000);
        expect(r.sale?.profit).toBe(14_490_000 - 12_586_000);
        expect(r.sale?.cappedAtOriginal).toBe(true);
        expect(r.warnings.map((w) => w.kind)).not.toContain("above-original");
      }
      // حراج بزرگ به سقف نمی‌رسد.
      const big = intermediary(studio().priceProduct({ ...converse, discounted: true, originalPrice: "5000" }));
      expect(big.sale?.salePrice).toBe(16_990_000);
      expect(big.sale?.cappedAtOriginal).toBe(false);
      // بدون قیمت قبل، سقفی نیست.
      expect(intermediary(studio().priceProduct({ sourcePrice: "1839.2", categoryId: "shoes" })).sale?.cappedAtOriginal).toBe(false);
    });

    it("سود دلخواه خود کاربر سقف ندارد؛ فقط می‌گوید از قیمت بی‌تخفیف بالاتر رفت", () => {
      const converse = { sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "2299" };
      const r = intermediary(studio().priceProduct({ ...converse, marginPercent: "100" }));
      expect(r.sale?.salePrice).toBeGreaterThan(14_490_000);
      expect(r.sale?.cappedAtOriginal).toBe(false);
      expect(r.warnings.map((w) => w.kind)).toContain("own-margin-above-original");
      expect(r.beforeDiscount).toBeNull();
      // سود دلخواه کم که زیر سقف می‌ماند هشداری ندارد.
      const low = intermediary(studio().priceProduct({ ...converse, marginPercent: "5" }));
      expect(low.warnings.map((w) => w.kind)).not.toContain("own-margin-above-original");
    });

    it("اگر زیر مبلغ بی‌تخفیف، کف سود نمی‌ماند، کف سود حفظ می‌شود و هشدار می‌دهد", () => {
      // تخفیف خیلی کم: ۱٬۹۰۰ × ۶٬۴۹۰ = ۱۲٬۳۳۱٬۰۰۰ (سقف ۱۱٬۹۹۰٬۰۰۰) ولی تمام‌شده ۱۲٬۵۸۶٬۰۰۰ است.
      // کف سود ۱٫۲ میلیون: ۱۳٬۷۸۶٬۰۰۰ رُند بالا ۱۳٬۹۹۰٬۰۰۰.
      const r = intermediary(
        studio().priceProduct({ sourcePrice: "1839.2", categoryId: "shoes", originalPrice: "1900" }),
      );
      expect(r.sale?.salePrice).toBe(13_990_000);
      expect(r.warnings.map((w) => w.kind)).toContain("above-original");
    });

    it("مبلغ کالا بدون تخفیف هم جدا نشان داده می‌شود (قیمت خط‌خورده × نرخ، بدون کرایه)", () => {
      const shoes = { sourcePrice: "1989.06", categoryId: "shoes" };
      const r = intermediary(studio().priceProduct({ ...shoes, originalPrice: "4000" }));
      expect(r.goodsToman).toBe(12_908_999); // ۱٬۹۸۹٫۰۶ × ۶٬۴۹۰ = ۱۲٬۹۰۸٬۹۹۹٫۴
      expect(r.originalGoodsToman).toBe(25_960_000); // ۴٬۰۰۰ × ۶٬۴۹۰
      expect(intermediary(studio().priceProduct(shoes)).originalGoodsToman).toBeNull();
    });

    it("قیمت، وزن و حجم صفر یا منفی پذیرفته نیست (اشتباه تایپی نباید کرایه را حذف کند)", () => {
      const s = studio();
      expect(() => s.priceProduct({ sourcePrice: "0", categoryId: "shoes" })).toThrow(UserError);
      expect(() => s.priceProduct({ sourcePrice: "300", categoryId: "tshirt", weightKg: "0" })).toThrow(UserError);
      expect(() => s.priceProduct({ sourcePrice: "3000", categoryId: "perfume", volumeMl: "0" })).toThrow(UserError);
    });

    it("درصدهای تنظیمات بیش از ۲۰۰٪ پذیرفته نیستند", () => {
      expect(() => studio().updateSettings({ discountExtraPercent: "500" })).toThrow(UserError);
      expect(() => studio().updateSettings({ riskReservePercent: "300" })).toThrow(UserError);
    });

    it("رُند رو به پایین زیر ۴۹۰ هزار، صفر است نه منفی", () => {
      expect(roundDownSalePrice(300_000, "490-990")).toBe(0);
      expect(roundDownSalePrice(14_920_510, "490-990")).toBe(14_490_000);
      expect(roundDownSalePrice(14_995_000, "990")).toBe(14_990_000);
    });

    it("سود بیشتر از نصف قیمت تمام‌شده هشدار «احتمالاً گران‌تر از رقبا» می‌دهد", () => {
      const kinds = (input: Parameters<ReturnType<typeof studio>["priceProduct"]>[0]) =>
        intermediary(studio().priceProduct(input)).warnings.map((w) => w.kind);
      expect(kinds(cheapTshirt)).toContain("high-markup");
      // کالای حراجی: سود بالا طبیعی است.
      expect(kinds({ ...cheapTshirt, discounted: true })).not.toContain("high-markup");
      expect(kinds({ sourcePrice: "1989.06", categoryId: "shoes" })).not.toContain("high-markup");
    });

    it("پله‌ها و سود اضافه‌ی تخفیف در تنظیمات قابل تغییرند", () => {
      const s = studio();
      s.updateSettings({
        marginTiers: [
          { upToToman: "۵٬۰۰۰٬۰۰۰", percent: "25" },
          { upToToman: "", percent: "15" },
        ],
        discountExtraPercent: "10",
      });
      expect(s.getSettings().marginTiers).toEqual([
        { upToToman: 5_000_000, percentBp: 2500 },
        { upToToman: null, percentBp: 1500 },
      ]);
      const r = intermediary(
        s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes", discounted: true }),
      );
      expect(r.sale?.margin).toMatchObject({ percentBp: 1500, discountExtraBp: 1000 });
    });

    it("پله‌های نامرتب یا پله‌ی آخرِ سقف‌دار خطای کاربر است", () => {
      const s = studio();
      expect(() =>
        s.updateSettings({
          marginTiers: [
            { upToToman: "8000000", percent: "20" },
            { upToToman: "3000000", percent: "30" },
            { upToToman: "", percent: "17" },
          ],
        }),
      ).toThrow(UserError);
      expect(() =>
        s.updateSettings({ marginTiers: [{ upToToman: "3000000", percent: "30" }] }),
      ).toThrow(UserError);
      expect(() =>
        s.updateSettings({
          marginTiers: [
            { upToToman: "0", percent: "30" },
            { upToToman: "", percent: "17" },
          ],
        }),
      ).toThrow(UserError);
    });

    // ۸۹۹٫۸۵ لیر × ۶٬۴۹۰ = ۵٬۸۴۰٬۰۲۶٫۵ + کرایه‌ی جفتی ۶۵۰٬۰۰۰ → قیمت روش دقیقاً ۶٬۴۹۰٬۰۰۰
    const onBoundary = { sourcePrice: "899.85", categoryId: "shoes", marginPercent: "0", marginFixedToman: "0" };

    it("سود اختصاصی کالا جای پیش‌فرض دسته را می‌گیرد؛ مبلغ دقیقاً روی مرز رُند نمی‌شود", () => {
      const r = intermediary(studio().priceProduct(onBoundary));
      expect(r.sale?.landedCost).toBe(6_490_000);
      expect(r.sale?.margin).toMatchObject({ source: "product", percentBp: 0, fixedToman: 0, floorApplied: false });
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
      expect(r.sale?.salePrice).toBe(16_990_000); // 14,235,900 × 1.17 = 16,656,003
    });

    it("سود دسته جای پله‌ها را می‌گیرد و با خالی کردنش، پله‌ها برمی‌گردند", () => {
      const s = studio();
      s.setCategoryMargin("shoes", { percent: "30", fixedToman: "100000" });
      const r = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(r.sale?.salePrice).toBe(17_990_000); // 13,558,000 + 4,067,400 + 100,000 = 17,725,400
      expect(r.sale?.margin.source).toBe("category");
      expect(s.listCategories().find((c) => c.id === "shoes")!.margin).toEqual({
        percentBp: 3000,
        fixedToman: 100_000,
      });

      s.setCategoryMargin("shoes", { percent: "", fixedToman: "" });
      expect(s.listCategories().find((c) => c.id === "shoes")!.margin).toBeUndefined();
      const back = intermediary(s.priceProduct({ sourcePrice: "1989.06", categoryId: "shoes" }));
      expect(back.sale?.margin.source).toBe("tier");
    });

    it("کف سود روی سود دسته هم هست، ولی سود اختصاصی کالا را دست نمی‌زند", () => {
      const s = studio();
      s.setCategoryMargin("tshirt", { percent: "10", fixedToman: "" });
      expect(intermediary(s.priceProduct(cheapTshirt)).sale?.margin.floorApplied).toBe(true);
      const own = intermediary(s.priceProduct({ ...cheapTshirt, marginPercent: "10" }));
      expect(own.sale?.margin.floorApplied).toBe(false);
      expect(own.sale?.salePrice).toBe(2_490_000); // 2,077,000 + 207,700
    });

  });

  describe("مشخصات صفحه‌ی فروش (برای استوری)", () => {
    it("اول خالی است؛ ذخیره و کوتاه می‌شود", () => {
      const s = studio();
      expect(s.getShop()).toEqual({ pageName: "", instagram: "", contact: "", city: "" });
      s.saveShop({ pageName: "  ناز شاپ ", instagram: "@naz.shop", contact: "x".repeat(200), city: "مشهد" });
      const shop = s.getShop();
      expect(shop.pageName).toBe("ناز شاپ");
      expect(shop.contact).toHaveLength(60);
      expect(shop.city).toBe("مشهد");
    });
  });

  describe("سابقه‌ی قیمت هر کالا (برای تخفیف واقعی)", () => {
    const link = "https://www.trendyol.com/pierre-cardin/siyah-sweatshirt-p-1206491489?boutiqueId=61";
    const at = (iso: string) => () => new Date(iso);

    it("قیمت روزهای قبل برمی‌گردد، نه امروز؛ هر روز یک قیمت (آخرین)", () => {
      const store = makeStore();
      createStudio({ store, clock: at("2026-12-01T10:00:00+03:30") }).notePrice(link, "1299.9");
      const d3 = createStudio({ store, clock: at("2026-12-03T10:00:00+03:30") });
      d3.notePrice(link, "1100");
      d3.notePrice("https://www.trendyol.com/pierre-cardin/siyah-sweatshirt-p-1206491489", "999.5");
      const d5 = createStudio({ store, clock: at("2026-12-05T10:00:00+03:30") });
      expect(d5.priceHistory(link)).toEqual([
        { daysAgo: 2, price: 999.5 },
        { daysAgo: 4, price: 1299.9 },
      ]);
      d5.notePrice(link, "919.6");
      expect(d5.priceHistory(link)).toHaveLength(2);
    });

    it("لینک بدون شناسه‌ی کالا یا قیمت خراب ثبت نمی‌شود", () => {
      const s = studio();
      s.notePrice("https://www.trendyol.com/sr?q=x", "100");
      s.notePrice(link, "abc");
      expect(s.priceHistory(link)).toEqual([]);
      expect(s.priceHistory("https://www.trendyol.com/sr?q=x")).toEqual([]);
    });
  });

  describe("استعلام واسطه و کرایه‌ی دستی", () => {
    const at = (iso: string) => () => new Date(iso);
    const belo = { input: { sourcePrice: "1989.06", categoryId: "shoes" }, title: "Belo", link: "", note: "" };
    const tudors = { input: { sourcePrice: "908.46", categoryId: "knit" }, title: "Tudors", link: "", note: "" };

    it("استعلام‌های Belo و Tudors با فرمول جور است (✓)", () => {
      const s = studio();
      s.recordQuote(s.saveProduct(belo), { amount: "13558000" });
      s.recordQuote(s.saveProduct(tudors), { amount: "۶٬۲۲۰٬۰۰۰", shippingFee: "325000" });
      const list = s.listQuotes();
      expect(list.map((q) => [q.productTitle, q.status, q.expected])).toEqual([
        ["Tudors", "ok", 6_220_000],
        ["Belo", "ok", 13_558_000],
      ]);
    });

    it("فاصله‌ی بیش از ۱٬۰۰۰ تومان: انحراف از فرمول، با مقدار و جهت", () => {
      const s = studio();
      s.recordQuote(s.saveProduct(belo), { amount: "13600000" });
      expect(s.listQuotes()[0]).toMatchObject({ status: "off", gap: 42_000 });
    });

    it("با نرخ واسطه‌ی روز استعلام حساب می‌شود، نه نرخ امروز", () => {
      const store = makeStore();
      const first = createStudio({ store, clock: at("2026-12-05T10:00:00+03:30") });
      const id = first.saveProduct(belo);
      const s = createStudio({ store, clock: at("2026-12-08T10:00:00+03:30") });
      s.setRouteRate("intermediary-tr", "7000");
      s.recordQuote(id, { amount: "13558000", day: "2026-12-05" });
      expect(s.listQuotes()[0]).toMatchObject({ status: "ok", day: "2026-12-05" });
    });

    it("ورودی اشتباه پیام می‌شود؛ حذف استعلام", () => {
      const s = studio();
      const id = s.saveProduct(belo);
      expect(() => s.recordQuote(999, { amount: "1000" })).toThrow(UserError);
      expect(() => s.recordQuote(id, { amount: "0" })).toThrow(UserError);
      expect(() => s.recordQuote(id, { amount: "1000", day: "2027-01-01" })).toThrow(UserError);
      const q = s.recordQuote(id, { amount: "13558000" });
      s.deleteQuote(q);
      expect(s.listQuotes()).toEqual([]);
    });

    it("کرایه‌ای که واسطه گفته جای کرایه‌ی تعرفه را می‌گیرد؛ دسته‌ی استعلامی هم قیمت قطعی می‌گیرد", () => {
      const s = studio();
      const r = intermediary(s.priceProduct({ sourcePrice: "1500", categoryId: "perfume", shippingFeeToman: "400000" }));
      expect(r.shippingFee).toBe(400_000);
      expect(r.shippingEstimated).toBe(false);
      expect(r.warnings.some((w) => w.kind === "estimated-shipping")).toBe(false);
      expect(r.routePrice).toBe(Math.floor((1500 * 6490 + 400_000) / 1000) * 1000);
      expect(() => s.priceProduct({ sourcePrice: "1500", categoryId: "perfume", shippingFeeToman: "-5" })).toThrow(UserError);
    });
  });

  describe("پیشنهاد وزن هر دسته از وزن‌های واقعی", () => {
    const knit = (w: string) => ({ input: { sourcePrice: "900", categoryId: "knit", weightKg: w }, title: "ژاکت", link: "", note: "" });

    it("با دست‌کم دو وزن واقعی که با پیش‌فرض فرق دارند، میانگین پیشنهاد می‌شود و با تأیید جایگزین", () => {
      const s = studio();
      s.saveProduct(knit("0.7"));
      expect(s.weightSuggestions()).toEqual([]);
      s.saveProduct(knit("0.8"));
      s.saveProduct({ input: { sourcePrice: "900", categoryId: "knit" }, title: "بی‌وزن", link: "", note: "" });
      expect(s.weightSuggestions()).toEqual([
        { categoryId: "knit", categoryName: "بافت و ژاکت", currentGrams: 500, averageGrams: 750, samples: 2 },
      ]);
      s.applyWeightSuggestion("knit");
      expect(s.listCategories().find((c) => c.id === "knit")!.defaultWeightGrams).toBe(750);
      expect(s.weightSuggestions()).toEqual([]);
    });

    it("میانگین نزدیک پیش‌فرض (کمتر از ۱۰٪ فرق) پیشنهاد نمی‌شود", () => {
      const s = studio();
      s.saveProduct(knit("0.5"));
      s.saveProduct(knit("0.52"));
      expect(s.weightSuggestions()).toEqual([]);
      expect(() => s.applyWeightSuggestion("knit")).toThrow(UserError);
    });
  });

  describe("سفارش‌ها", () => {
    const at = (iso: string) => () => new Date(iso);
    const shoes = { sourcePrice: "1989.06", categoryId: "shoes" };
    const order = (over: Record<string, unknown> = {}) => ({
      title: "U.S. Polo Belo",
      link: "https://www.trendyol.com/us-polo/belo-p-1",
      categoryId: "shoes",
      customer: "سارا",
      contact: "@sara",
      size: "38",
      color: "مشکی",
      quantity: "1",
      salePrice: "15990000",
      landedCost: 14_200_000,
      deposit: "5000000",
      note: "",
      ...over,
    });

    it("پیش‌نویس سفارش: قیمت فروش و تمام‌شده‌ی همین لحظه", () => {
      const draft = studio().orderDraft(shoes);
      expect(draft.salePrice).toBe(15_990_000);
      expect(draft.landedCost).toBe(13_558_000);
      expect(() => studio().orderDraft({ sourcePrice: "0", categoryId: "shoes" })).toThrow(UserError);
    });

    it("ثبت، فهرست (جدیدترین اول) و مانده‌ی هر سفارش", () => {
      const store = makeStore();
      createStudio({ store, clock: at("2026-12-05T10:00:00+03:30") }).createOrder(order());
      const s = createStudio({ store, clock: at("2026-12-06T10:00:00+03:30") });
      s.createOrder(order({ customer: "مریم", quantity: "۲", salePrice: "۱۵٬۹۹۰٬۰۰۰", deposit: "" }));
      const list = s.listOrders();
      expect(list.map((o) => o.customer)).toEqual(["مریم", "سارا"]);
      expect(list[0]).toMatchObject({ quantity: 2, salePrice: 15_990_000, deposit: 0, remaining: 31_980_000, status: "new" });
      expect(list[1]).toMatchObject({ remaining: 10_990_000 });
    });

    it("اسم مشتری لازم است؛ تعداد و مبلغ باید درست باشند", () => {
      const s = studio();
      expect(() => s.createOrder(order({ customer: " " }))).toThrow(UserError);
      expect(() => s.createOrder(order({ quantity: "0" }))).toThrow(UserError);
      expect(() => s.createOrder(order({ salePrice: "abc" }))).toThrow(UserError);
      expect(() => s.createOrder(order({ link: "javascript:alert(1)" }))).toThrow(UserError);
    });

    it("وضعیت عوض می‌شود؛ وضعیت ناشناخته نه", () => {
      const s = studio();
      const id = s.createOrder(order());
      s.setOrderStatus(id, "arrived");
      expect(s.listOrders()[0]!.status).toBe("arrived");
      expect(() => s.setOrderStatus(id, "lost")).toThrow(UserError);
      s.deleteOrder(id);
      expect(s.listOrders()).toEqual([]);
    });

    it("پیام واسطه فقط برای سفارش‌های تازه؛ بعد از «ارسال شد» همه «سفارش به واسطه» می‌شوند", () => {
      const s = studio();
      const a = s.createOrder(order());
      s.createOrder(order({ title: "Puma Speedcat", link: "https://www.trendyol.com/puma/x-p-2", size: "41", color: "قرمز", quantity: "2" }));
      const c = s.createOrder(order({ title: "قدیمی" }));
      s.setOrderStatus(c, "delivered");
      const msg = s.intermediaryMessage();
      expect(msg.ids).toHaveLength(2);
      expect(msg.text).toContain("https://www.trendyol.com/puma/x-p-2");
      expect(msg.text).toContain("سایز: 41 | رنگ: قرمز | تعداد: ۲");
      expect(msg.text).not.toContain("قدیمی");
      s.markOrdered(msg.ids);
      expect(s.listOrders().find((o) => o.id === a)!.status).toBe("ordered");
      expect(s.intermediaryMessage().ids).toEqual([]);
    });

    it("جمع ماه شمسی جاری: سفارش‌های لغونشده", () => {
      const store = makeStore();
      // ۳۰ آبان ۱۴۰۵ (ماه قبل) و ۱۴ و ۱۵ آذر.
      createStudio({ store, clock: at("2026-11-21T10:00:00+03:30") }).createOrder(order());
      const s = createStudio({ store, clock: at("2026-12-06T10:00:00+03:30") });
      s.createOrder(order());
      const x = s.createOrder(order({ quantity: "2", deposit: "" }));
      const gone = s.createOrder(order());
      s.setOrderStatus(gone, "cancelled");
      s.setOrderStatus(x, "delivered");
      expect(s.monthSummary()).toEqual({
        month: "آذر ۱۴۰۵",
        orders: 2,
        sales: 15_990_000 * 3,
        profit: (15_990_000 - 14_200_000) * 3,
        received: 5_000_000,
        remaining: 15_990_000 * 3 - 5_000_000,
      });
    });

    it("پیام آماده برای مشتری، مناسب وضعیت سفارش", () => {
      const s = studio();
      s.saveShop({ pageName: "ناز شاپ", instagram: "", contact: "", city: "مشهد" });
      const id = s.createOrder(order({ quantity: "2" }));
      const fresh = s.customerMessage(id);
      expect(fresh).toContain("سارا عزیز");
      expect(fresh).toContain("ثبت شد");
      expect(fresh).toContain("سایز 38");
      expect(fresh).toContain("مانده: ۲۶٬۹۸۰٬۰۰۰ تومان");
      expect(fresh).toContain("ناز شاپ");
      s.setOrderStatus(id, "arrived");
      expect(s.customerMessage(id)).toContain("رسید");
      expect(s.customerMessage(id)).toContain("مشهد");
      s.recordPayment(id, "");
      expect(s.customerMessage(id)).not.toContain("مانده");
      s.setOrderStatus(id, "cancelled");
      expect(s.customerMessage(id)).toContain("لغو");
      expect(() => s.customerMessage(999)).toThrow(UserError);
    });

    it("مشتری‌ها: سفارش‌های هر مشتری با هم (با آیدی، یا اسم اگر آیدی نیست)", () => {
      const store = makeStore();
      createStudio({ store, clock: at("2026-12-01T10:00:00+03:30") }).createOrder(order({ size: "38" }));
      const s = createStudio({ store, clock: at("2026-12-05T10:00:00+03:30") });
      s.createOrder(order({ customer: "سارا جان", contact: "@Sara", size: "39", deposit: "" }));
      const gone = s.createOrder(order({ size: "40" }));
      s.setOrderStatus(gone, "cancelled");
      s.createOrder(order({ customer: "مریم", contact: "" }));
      const list = s.customers();
      expect(list).toHaveLength(2);
      const sara = list.find((c) => c.contact === "@sara" || c.contact === "@Sara")!;
      expect(sara).toMatchObject({ orders: 2, spent: 15_990_000 * 2, remaining: 15_990_000 * 2 - 5_000_000, sizes: ["39", "38"] });
      expect(s.listOrders({ customer: sara.key })).toHaveLength(3);
      expect(s.listOrders({ customer: list.find((c) => c.name === "مریم")!.key })).toHaveLength(1);
    });

    it("بقیه‌ی پول: همه یا بخشی؛ بیشتر از مانده نه", () => {
      const s = studio();
      const id = s.createOrder(order({ quantity: "2" })); // ۳۱٬۹۸۰٬۰۰۰ − ۵٬۰۰۰٬۰۰۰
      s.recordPayment(id, "۶٬۰۰۰٬۰۰۰");
      expect(s.listOrders()[0]).toMatchObject({ paid: 6_000_000, remaining: 20_980_000 });
      expect(() => s.recordPayment(id, "30000000")).toThrow(UserError);
      expect(() => s.recordPayment(id, "0")).toThrow(UserError);
      s.recordPayment(id, "");
      expect(s.listOrders()[0]).toMatchObject({ paid: 26_980_000, remaining: 0 });
      expect(() => s.recordPayment(id, "")).toThrow(UserError);
      expect(s.monthSummary()).toMatchObject({ received: 31_980_000, remaining: 0 });
    });
  });
});
