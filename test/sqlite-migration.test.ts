import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteStore } from "../src/core/sqlite-store.ts";
import { createStudio } from "../src/core/studio.ts";
import { seedCategories } from "../src/core/seed.ts";

describe("migration پایگاه داده", () => {
  it("پایگاه داده‌ای که پیش از دسته‌ی کیف ساخته شده، کیف را درست بعد از بوت می‌گیرد", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();

    // پایگاه داده را به حالت نسخه‌ی ۱ (پیش از کیف) برمی‌گردانیم.
    const raw = new DatabaseSync(path);
    raw.exec(`
      DELETE FROM tariffs WHERE category_id = 'bag';
      DELETE FROM categories WHERE id = 'bag';
      UPDATE categories SET sort = sort - 1 WHERE sort > 6;
      PRAGMA user_version = 1;
    `);
    raw.close();

    const store = createSqliteStore(path);
    const fresh = createSqliteStore(":memory:");
    expect(store.listCategories()).toEqual(fresh.listCategories());

    const studio = createStudio({ store, clock: () => new Date("2026-12-05T10:00:00+03:30") });
    const [r] = studio.priceProduct({ sourcePrice: "1000", categoryId: "bag" }).routes;
    expect(r!.routePrice).toBe(6_815_000);
  });

  it("وزن پیش‌فرض بوت در پایگاه داده‌ی قدیمی از ۱.۵ به ۱ کیلو می‌رسد", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec("UPDATE categories SET default_weight_grams = 1500 WHERE id = 'boots'; PRAGMA user_version = 3;");
    raw.close();
    const boots = createSqliteStore(path).listCategories().find((c) => c.id === "boots");
    expect(boots?.defaultWeightGrams).toBe(1000);
  });

  it("نسخه‌ی ۶: وزن‌های تازه و کاپشن دوتایی، بدون دست زدن به چیزی که کاربر عوض کرده", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();

    // پایگاه داده را به حالت نسخه‌ی ۵ برمی‌گردانیم.
    const raw = new DatabaseSync(path);
    raw.exec(`
      DELETE FROM tariffs WHERE category_id = 'puffer';
      DELETE FROM categories WHERE id = 'puffer';
      UPDATE categories SET sort = sort - 1 WHERE sort > 3;
      UPDATE categories SET name = 'کاپشن', default_weight_grams = 1200 WHERE id = 'jacket';
      UPDATE categories SET default_weight_grams = 250 WHERE id = 'tshirt';
      UPDATE categories SET default_weight_grams = 800 WHERE id = 'jeans';
      UPDATE categories SET default_weight_grams = 600 WHERE id = 'bag';
      ALTER TABLE categories DROP COLUMN override_margin_bp;
      ALTER TABLE categories DROP COLUMN override_margin_fixed_toman;
      UPDATE categories SET margin_bp = 2000, margin_fixed_toman = 0;
      UPDATE categories SET margin_bp = 3000 WHERE id = 'watch';
      PRAGMA user_version = 5;
    `);
    raw.close();

    const migrated = createSqliteStore(path).listCategories();
    const fresh = createSqliteStore(":memory:").listCategories();
    expect(migrated.map((c) => c.id)).toEqual(fresh.map((c) => c.id));
    const byId = (id: string) => migrated.find((c) => c.id === id)!;
    expect(byId("tshirt").defaultWeightGrams).toBe(200);
    expect(byId("bag").defaultWeightGrams).toBe(500);
    expect(byId("jeans").defaultWeightGrams).toBe(800); // کاربر عوضش کرده بود
    expect(byId("jacket")).toMatchObject({ name: "کاپشن سبک", defaultWeightGrams: 600 });
    expect(byId("puffer")).toMatchObject({ name: "کاپشن پفی و پالتو", defaultWeightGrams: 1000 });
    expect(byId("shoes").margin).toBeUndefined(); // همان ۲۰٪ موقت بود، پس پله‌ها
    expect(byId("watch").margin).toEqual({ percentBp: 3000, fixedToman: 0 }); // کاربر عوضش کرده بود

    const studio = createStudio({
      store: createSqliteStore(path),
      clock: () => new Date("2026-12-05T10:00:00+03:30"),
    });
    const [r] = studio.priceProduct({ sourcePrice: "1000", categoryId: "puffer" }).routes;
    expect(r!.shippingFee).toBe(650_000);
  });

  it("نسخه‌ی ۱۰: دسته‌ی «گرمکن و شلوار اسلش» بعد از جین، و اسم «جین و شلوار»", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`
      DELETE FROM tariffs WHERE category_id = 'sweatpants';
      DELETE FROM categories WHERE id = 'sweatpants';
      UPDATE categories SET name = 'جین' WHERE id = 'jeans';
      PRAGMA user_version = 9;
    `);
    raw.close();

    const migrated = createSqliteStore(path).listCategories();
    const fresh = createSqliteStore(":memory:").listCategories();
    expect(migrated.map((c) => c.id)).toEqual(fresh.map((c) => c.id));
    expect(migrated.find((c) => c.id === "jeans")!.name).toBe("جین و شلوار");
    expect(migrated.find((c) => c.id === "sweatpants")).toMatchObject({ name: "گرمکن و شلوار اسلش", defaultWeightGrams: 450 });
    const studio = createStudio({ store: createSqliteStore(path), clock: () => new Date("2026-12-05T10:00:00+03:30") });
    const [r] = studio.priceProduct({ sourcePrice: "838.33", categoryId: "sweatpants" }).routes;
    expect(r!.shippingFee).toBe(292_500); // ۰٫۴۵ کیلو × ۶۵۰ هزار
  });

  it("اسمی که کاربر خودش برای جین گذاشته عوض نمی‌شود", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`DELETE FROM tariffs WHERE category_id = 'sweatpants'; DELETE FROM categories WHERE id = 'sweatpants'; UPDATE categories SET name = 'شلوار جین من' WHERE id = 'jeans'; PRAGMA user_version = 9;`);
    raw.close();
    expect(createSqliteStore(path).listCategories().find((c) => c.id === "jeans")!.name).toBe("شلوار جین من");
  });

  it("پایگاه داده‌ی تازه دسته‌ها را به ترتیب داده‌ی اولیه دارد", () => {
    const fresh = createSqliteStore(":memory:").listCategories();
    expect(fresh.map((c) => c.id)).toEqual(seedCategories.map((c) => c.id));
  });

  it("کاپشنی که کاربر وزنش را عوض کرده، اسم «کاپشن سبک» نمی‌گیرد", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`
      UPDATE categories SET name = 'کاپشن', default_weight_grams = 1500 WHERE id = 'jacket';
      PRAGMA user_version = 5;
    `);
    raw.close();
    const jacket = createSqliteStore(path).listCategories().find((c) => c.id === "jacket");
    expect(jacket).toMatchObject({ name: "کاپشن", defaultWeightGrams: 1500 });
  });

  it("پله‌های خراب در پایگاه داده صفحه را نمی‌خوابانند؛ پله‌های پیش‌فرض به کار می‌روند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`INSERT INTO settings (key, value) VALUES ('margin_tiers', '[{"upToToman":5}]')`);
    raw.close();
    const tiers = createSqliteStore(path).getSettings().marginTiers;
    expect(tiers.at(-1)).toEqual({ upToToman: null, percentBp: 1700 });
  });

  it("کالاهای ذخیره‌شده بعد از بستن و باز کردن برنامه می‌مانند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    const clock = () => new Date("2026-12-05T10:00:00+03:30");
    const first = createSqliteStore(path);
    createStudio({ store: first, clock }).saveProduct({
      input: { sourcePrice: "1989.06", categoryId: "shoes" },
      title: "Belo",
      link: "https://t/1",
      note: "۴۱",
    });
    first.close();
    const [p] = createStudio({ store: createSqliteStore(path), clock }).listProducts();
    expect(p).toMatchObject({ title: "Belo", link: "https://t/1", note: "۴۱" });
    expect(p!.saved[0]!.salePrice).toBe(15_990_000);
  });

  it("نسخه‌ی ۸: سود اضافه‌ی تخفیف از ۵٪ پیش‌فرض به ۱۵٪ می‌رسد؛ عددی که کاربر عوض کرده می‌ماند", () => {
    const old = (value: string) => {
      const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
      createSqliteStore(path).close();
      const raw = new DatabaseSync(path);
      raw.exec(`INSERT INTO settings (key, value) VALUES ('discount_extra_bp', '${value}')
        ON CONFLICT (key) DO UPDATE SET value = excluded.value; PRAGMA user_version = 7;`);
      raw.close();
      return createSqliteStore(path).getSettings().discountExtraBp;
    };
    expect(old("500")).toBe(1500);
    expect(old("1000")).toBe(1000);
    expect(createSqliteStore(":memory:").getSettings().discountExtraBp).toBe(1500);
  });

  it("نسخه‌ی ۷: دسته‌های استعلامی پایگاه داده‌ی قدیمی کرایه‌ی تخمینی و وزن حدودی می‌گیرند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`
      UPDATE tariffs SET toman = NULL WHERE kind = 'quote';
      UPDATE categories SET default_weight_grams = NULL WHERE id IN ('perfume', 'cosmetics');
      UPDATE categories SET default_weight_grams = 300 WHERE id = 'watch';
      PRAGMA user_version = 6;
    `);
    raw.close();
    const store = createSqliteStore(path);
    const byId = (id: string) => store.listCategories().find((c) => c.id === id)!;
    expect(byId("perfume").defaultWeightGrams).toBe(400);
    expect(byId("watch").defaultWeightGrams).toBe(300); // کاربر عوضش کرده بود
    expect(store.listRoutes()[0]!.tariffs["perfume"]).toEqual({ kind: "quote", estimateTomanPerKg: 650_000 });
  });

  it("دسته‌ی استعلامی بدون کرایه‌ی تخمینی، قیمت روش و قیمت فروش ندارد و منتظر استعلام است", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec("UPDATE tariffs SET toman = NULL WHERE category_id = 'perfume'");
    raw.close();
    const studio = createStudio({
      store: createSqliteStore(path),
      clock: () => new Date("2026-12-05T10:00:00+03:30"),
    });
    const [r] = studio.priceProduct({ sourcePrice: "1500", categoryId: "perfume" }).routes;
    expect(r!.awaitingShippingQuote).toBe(true);
    expect(r!.routePrice).toBeNull();
    expect(r!.sale).toBeNull();
  });

  it("نسخه‌ی ۱۱: جدول سابقه‌ی قیمت کالاها", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec("DROP TABLE price_seen; PRAGMA user_version = 10;");
    raw.close();
    const store = createSqliteStore(path);
    store.recordPriceSeen("123", "2026-12-01", 91960);
    expect(store.listPriceSeen("123", 10)).toEqual([{ day: "2026-12-01", priceKurus: 91960 }]);
  });

  it("نسخه‌ی ۱۲: کالاهای قدیمی سایز پرفروش خالی می‌گیرند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`
      CREATE TABLE p2 AS SELECT id, saved_at, category_id, title, link, note, input, saved FROM products;
      DROP TABLE products; ALTER TABLE p2 RENAME TO products;
      INSERT INTO products VALUES (1, '2026-12-01T10:00:00Z', 'knit', 'قدیمی', '', '', '{"sourcePrice":"100","categoryId":"knit"}', '[]');
      PRAGMA user_version = 11;
    `);
    raw.close();
    expect(createSqliteStore(path).listProducts()[0]).toMatchObject({ title: "قدیمی", bestSizes: "" });
  });

  it("نسخه‌ی ۱۳: کالاهای قدیمی «extra» خالی می‌گیرند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec(`
      CREATE TABLE p2 AS SELECT id, saved_at, category_id, title, link, note, best_sizes, input, saved FROM products;
      DROP TABLE products; ALTER TABLE p2 RENAME TO products;
      INSERT INTO products VALUES (1, '2026-12-01T10:00:00Z', 'knit', 'قدیمی', '', '', '', '{"sourcePrice":"100","categoryId":"knit"}', '[]');
      PRAGMA user_version = 12;
    `);
    raw.close();
    expect(createSqliteStore(path).listProducts()[0]).toMatchObject({ title: "قدیمی", extra: {} });
  });

  it("نسخه‌ی ۱۴: جدول سفارش‌ها", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    createSqliteStore(path).close();
    const raw = new DatabaseSync(path);
    raw.exec("DROP TABLE orders; PRAGMA user_version = 13;");
    raw.close();
    expect(createSqliteStore(path).listOrders()).toEqual([]);
  });

  it("نسخه‌ی ۱۶: سفارش‌های قدیمی «بعداً داده» صفر می‌گیرند و استعلام‌ها جدول دارند", () => {
    const path = join(mkdtempSync(join(tmpdir(), "studio-")), "studio.sqlite");
    const clock = () => new Date("2026-12-05T10:00:00+03:30");
    const first = createSqliteStore(path);
    createStudio({ store: first, clock }).createOrder({ customer: "سارا", salePrice: "1000000", landedCost: 800_000, deposit: "200000" });
    first.close();
    const raw = new DatabaseSync(path);
    raw.exec("ALTER TABLE orders DROP COLUMN paid; DROP TABLE quotes; PRAGMA user_version = 15;");
    raw.close();

    const studio = createStudio({ store: createSqliteStore(path), clock });
    expect(studio.listOrders()[0]).toMatchObject({ paid: 0, remaining: 800_000 });
    studio.recordPayment(studio.listOrders()[0]!.id, "");
    expect(studio.listOrders()[0]!.remaining).toBe(0);
  });
});
