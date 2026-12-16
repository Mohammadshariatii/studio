import { describe, expect, it } from "vitest";
import { createStudio } from "../src/core/studio.ts";
import { createMemoryStore } from "../src/core/memory-store.ts";
import { draftOf, emptyDraft, readDraft } from "../src/web/draft.ts";
import { createWorkbench } from "../src/web/workbench.ts";
import { renderPage } from "../src/web/page.ts";

const LINK = "https://www.trendyol.com/us-polo-assn/belo-p-123";

function bench(start = "2026-12-05T10:00:00+03:30") {
  let now = new Date(start);
  const studio = createStudio({ store: createMemoryStore(), clock: () => now });
  const wb = createWorkbench({ studio, status: () => ({}), lastFind: () => undefined });
  return { wb, studio, at: (iso: string) => (now = new Date(iso)) };
}

const shoe = (more: Record<string, string> = {}) =>
  readDraft(new URLSearchParams({ link: LINK, sourcePrice: "1989.06", categoryId: "shoes", title: "کفش Belo", brand: "U.S. Polo Assn.", ...more }));

describe("پیش‌نویس کالا", () => {
  it("از فرم خوانده می‌شود؛ تیک‌ها و اسم قدیمی «image»", () => {
    const d = readDraft("sourcePrice=100&categoryId=knit&discounted=on&flash=1&image=a.jpg");
    expect(d).toEqual(expect.objectContaining({ sourcePrice: "100", categoryId: "knit", discounted: true, flash: true, images: "a.jpg", link: "" }));
  });

  it("ذخیره و باز کردن دوباره همان پیش‌نویس را برمی‌گرداند", () => {
    const { wb, studio } = bench();
    const draft = shoe({ weightKg: "1.2", originalPrice: "3999", discounted: "on", note: "مشکی ۴۱", bestSizes: "41", images: "a.jpg b.jpg" });
    expect(wb.save(draft)).toEqual({ saved: true });
    const [p] = studio.listProducts();
    expect(draftOf(studio.getProduct(p!.id)!)).toEqual({ ...draft, productId: String(p!.id) });
  });
});

describe("میز کار", () => {
  it("فرم فرستاده‌شده حساب می‌شود (همان قیمت واسطه)", () => {
    const { wb } = bench();
    const state = wb.open({ kind: "form", draft: shoe() })!;
    expect(state.routes?.[0]?.routePrice).toBe(13_558_000);
    expect(state.error).toBeUndefined();
  });

  it("ورودی اشتباه پیام می‌شود، نه خطای سرور", () => {
    const { wb } = bench();
    const state = wb.open({ kind: "form", draft: shoe({ sourcePrice: "abc" }) })!;
    expect(state.routes).toBeUndefined();
    expect(state.error).toBeTruthy();
  });

  it("صفحه‌ی خالی: پیش‌نویس خالی بدون حساب", () => {
    const { wb } = bench();
    const state = wb.open({ kind: "blank" })!;
    expect(state.values).toEqual(emptyDraft());
    expect(state.routes).toBeUndefined();
  });

  it("کالای ذخیره‌شده با نرخ امروز باز می‌شود؛ کالای نبوده: هیچ", () => {
    const { wb, studio } = bench();
    wb.save(shoe());
    const id = studio.listProducts()[0]!.id;
    const state = wb.open({ kind: "edit", productId: id })!;
    expect(state.values.productId).toBe(String(id));
    expect(state.routes?.[0]?.routePrice).toBe(13_558_000);
    expect(wb.open({ kind: "edit", productId: 999 })).toBeUndefined();
  });

  it("ذخیره با ورودی اشتباه: همان فرم با پیام", () => {
    const { wb, studio } = bench();
    const r = wb.save(shoe({ sourcePrice: "" }));
    expect(r.saved).toBe(false);
    if (!r.saved) {
      expect(r.page.error).toBeTruthy();
      expect(r.page.values.title).toBe("کفش Belo");
    }
    expect(studio.listProducts()).toHaveLength(0);
  });

  describe("ورود از افزونه", () => {
    const ext = (more: Record<string, string> = {}) =>
      new URLSearchParams({ link: LINK, sourcePrice: "1989.06", categoryId: "shoes", ...more });

    it("پیام افزونه نشان داده می‌شود ولی یادداشت کالا نمی‌شود", () => {
      const { wb } = bench();
      const state = wb.open({ kind: "extension", params: ext({ note: "سایز خوانده نشد" }) })!;
      expect(state.note).toBe("سایز خوانده نشد");
      expect(state.values.note).toBe("");
      expect(state.routes?.[0]?.routePrice).toBe(13_558_000);
    });

    it("بدون دسته‌ی حدس‌زده حساب نمی‌شود", () => {
      const { wb } = bench();
      const state = wb.open({ kind: "extension", params: ext({ categoryId: "" }) })!;
      expect(state.routes).toBeUndefined();
      expect(state.values.categoryId).toBe("");
    });

    it("قیمت صفحه ثبت می‌شود و بار بعد «قبلاً ارزان‌تر بود» را می‌گوید", () => {
      const { wb, studio, at } = bench();
      wb.open({ kind: "extension", params: ext({ sourcePrice: "1500" }) });
      expect(studio.priceHistory(LINK)).toEqual([]);
      at("2026-12-09T10:00:00+03:30");
      const state = wb.open({ kind: "extension", params: ext() })!;
      expect(state.insights).toEqual(expect.arrayContaining([expect.objectContaining({ topic: "discount", tone: "warn" })]));
    });
  });

  describe("استوری", () => {
    it("بدون کالا: فهرست کالاها برای انتخاب؛ کالای نبوده: هیچ", () => {
      const { wb } = bench();
      wb.save(shoe());
      expect(wb.storyOf(undefined)).toEqual(expect.objectContaining({ page: "story", storyPick: [expect.objectContaining({ title: "کفش Belo" })] }));
      expect(wb.storyOf(999)).toBeUndefined();
    });

    it("قیمت خط‌خورده فقط با تیک «تخفیف خورده» وقتی سابقه‌ای نیست", () => {
      const { wb } = bench();
      expect(wb.story(shoe({ originalPrice: "3999", discounted: "on" })).story?.before).toBeDefined();
      expect(wb.story(shoe({ originalPrice: "3999" })).story?.before).toBeUndefined();
    });

    it("تخفیف ظاهری (قبلاً ارزان‌تر بود): بدون قیمت خط‌خورده، حتی با تیک", () => {
      const { wb, at } = bench();
      wb.open({ kind: "extension", params: new URLSearchParams({ link: LINK, sourcePrice: "1500", categoryId: "shoes" }) });
      at("2026-12-09T10:00:00+03:30");
      const state = wb.story(shoe({ originalPrice: "3999", discounted: "on" }));
      expect(state.page).toBe("story");
      expect(state.story?.before).toBeUndefined();
    });

    it("بدون قیمت فروش به قیمت‌گذاری برمی‌گردد با پیام", () => {
      const { wb } = bench();
      const state = wb.story(shoe({ sourcePrice: "abc" }));
      expect(state.page).toBeUndefined();
      expect(state.error).toBeTruthy();
    });
  });
});

describe("سفارش‌ها", () => {
  const orderParams = (form: Record<string, string>, more: Record<string, string> = {}) =>
    new URLSearchParams({ ...form, customer: "سارا", contact: "۰۹۱۲", size: "41", color: "مشکی", quantity: "1", deposit: "5000000", ...more });

  it("فرم سفارش از کالای ذخیره‌شده با قیمت فروش و تمام‌شده‌ی همین لحظه پر می‌شود", () => {
    const { wb, studio } = bench();
    wb.save(shoe());
    const id = studio.listProducts()[0]!.id;
    const state = wb.orderForm({ kind: "product", productId: id })!;
    expect(state.page).toBe("orders");
    const f = state.orders!.form!;
    expect(f).toEqual(expect.objectContaining({ title: "کفش Belo", link: LINK, categoryId: "shoes" }));
    expect(Number(f.salePrice)).toBeGreaterThan(13_558_000);
    expect(f.landedCost).toBeGreaterThanOrEqual(13_558_000);
    expect(wb.orderForm({ kind: "product", productId: 999 })).toBeUndefined();
  });

  it("فرم سفارش از صفحه‌ی قیمت‌گذاری؛ بدون قیمت فروش، همان صفحه با پیام", () => {
    const { wb } = bench();
    expect(wb.orderForm({ kind: "draft", draft: shoe() })!.orders!.form!.title).toBe("کفش Belo");
    const bad = wb.orderForm({ kind: "draft", draft: shoe({ sourcePrice: "abc" }) })!;
    expect(bad.page).toBeUndefined();
    expect(bad.error).toBeTruthy();
  });

  it("ثبت سفارش، فهرست با مانده، پیام واسطه و جمع ماه", () => {
    const { wb } = bench();
    const f = wb.orderForm({ kind: "draft", draft: shoe() })!.orders!.form!;
    const params = orderParams({ title: f.title, link: f.link, categoryId: f.categoryId, salePrice: "15000000", landedCost: String(f.landedCost) });
    expect(wb.placeOrder(params)).toEqual({ saved: true });
    const o = wb.orders().orders!;
    expect(o.list).toHaveLength(1);
    expect(o.list[0]!.remaining).toBe(10_000_000);
    expect(o.message.text).toContain(LINK);
    expect(o.month.profit).toBe(15_000_000 - f.landedCost);
    expect(o.form).toBeUndefined();
  });

  it("ثبت با خطا: همان فرم با پیام، بدون گم شدن نوشته‌ها", () => {
    const { wb } = bench();
    const r = wb.placeOrder(orderParams({ title: "کفش", salePrice: "15000000", landedCost: "13000000" }, { customer: "" }));
    expect(r.saved).toBe(false);
    if (!r.saved) {
      expect(r.page.orders!.error).toBeTruthy();
      expect(r.page.orders!.form).toEqual(expect.objectContaining({ title: "کفش", size: "41", landedCost: 13_000_000 }));
    }
    expect(wb.orders().orders!.list).toHaveLength(0);
  });
});

describe("مشتری‌ها و پیام مشتری", () => {
  const place = (wb: ReturnType<typeof bench>["wb"], customer: string, contact: string) =>
    wb.placeOrder(new URLSearchParams({ title: "Belo", customer, contact, size: "41", salePrice: "15000000", landedCost: "13000000" }));

  it("هر سفارش پیام آماده‌ی مشتری دارد", () => {
    const { wb } = bench();
    place(wb, "سارا", "@sara");
    expect(wb.orders().orders!.list[0]!.message).toContain("سارا عزیز");
  });

  it("زبانه‌ی مشتری‌ها و سفارش‌های یک مشتری", () => {
    const { wb } = bench();
    place(wb, "سارا", "@sara");
    place(wb, "سارا", "@sara");
    place(wb, "مریم", "");
    const view = wb.orders({}, { view: "customers" }).orders!;
    expect(view.view).toBe("customers");
    expect(view.customers!.map((c) => c.orders).sort()).toEqual([1, 2]);
    const sara = view.customers!.find((c) => c.name === "سارا")!;
    const only = wb.orders({}, { customer: sara.key }).orders!;
    expect(only.list).toHaveLength(2);
    expect(only.customer).toEqual({ key: sara.key, name: "سارا" });
    expect(wb.orders().orders!.names).toEqual(expect.arrayContaining(["سارا", "مریم"]));
  });
});

describe("نسخه‌ی نمایشی", () => {
  it("بالای هر صفحه می‌گوید داده‌ها نمونه‌اند؛ تنظیمات بخش پشتیبان و دسترسی گوشی ندارد", () => {
    const studio = createStudio({ store: createMemoryStore(), clock: () => new Date("2026-12-05T10:00:00+03:30") });
    const wb = createWorkbench({ studio, status: () => ({ demo: true }), lastFind: () => undefined });
    const main = renderPage(wb.open({ kind: "blank" })!);
    expect(main).toContain("نسخه‌ی نمایشی");
    const settings = renderPage({ ...wb.base(), page: "settings", phone: { passwordSet: false } });
    expect(settings).toContain("نسخه‌ی نمایشی");
    expect(settings).not.toContain("دسترسی از گوشی");
    expect(settings).not.toContain("پشتیبان");
  });

  it("نسخه‌ی معمولی این نوشته را ندارد", () => {
    const { wb } = bench();
    expect(renderPage(wb.open({ kind: "blank" })!)).not.toContain("نسخه‌ی نمایشی");
  });
});
