import { describe, expect, it } from "vitest";
import { createStudio } from "../src/core/studio.ts";
import { createMemoryStore } from "../src/core/memory-store.ts";
import { draftOf, emptyDraft, readDraft } from "../src/web/draft.ts";
import { createWorkbench } from "../src/web/workbench.ts";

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
