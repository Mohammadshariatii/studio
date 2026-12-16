import { DatabaseSync } from "node:sqlite";
import { isSaleRounding } from "./model.ts";
import type {
  Order,
  OrderStatus,
  ProductExtra,
  Category,
  MarginTier,
  PricingSettings,
  PurchaseRoute,
  RouteRate,
  SaleRounding,
  ShippingTariff,
  StoredProduct,
  StudioStore,
} from "./model.ts";
import { seedCategories, seedRouteRates, seedRoutes, seedSettings } from "./seed.ts";

const SCHEMA_V1 = `
CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  default_weight_grams INTEGER,
  sort INTEGER NOT NULL
);
CREATE TABLE routes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  active INTEGER NOT NULL,
  round_down_to INTEGER NOT NULL
);
CREATE TABLE tariffs (
  route_id TEXT NOT NULL REFERENCES routes(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  kind TEXT NOT NULL CHECK (kind IN ('per-kg', 'per-item', 'quote')),
  toman INTEGER,
  PRIMARY KEY (route_id, category_id)
);
CREATE TABLE route_rates (
  route_id TEXT NOT NULL REFERENCES routes(id),
  date TEXT NOT NULL,
  toman INTEGER NOT NULL,
  PRIMARY KEY (route_id, date)
);
`;

/** ذخیره‌سازی SQLite. با path برابر ":memory:" برای تست هم کار می‌کند. */
export function createSqliteStore(path: string): StudioStore & { close(): void } {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  migrate(db);

  return {
    getSettings(): PricingSettings {
      const rows = db.prepare("SELECT key, value FROM settings").all();
      const get = (key: string) => rows.find((r) => r.key === key)?.value;
      return {
        fixedSideCostToman: Number(get("fixed_side_cost_toman") ?? seedSettings.fixedSideCostToman),
        riskReserveBp: Number(get("risk_reserve_bp") ?? seedSettings.riskReserveBp),
        saleRounding: isSaleRounding(get("sale_rounding"))
          ? (get("sale_rounding") as SaleRounding)
          : seedSettings.saleRounding,
        marginTiers: readTiers(get("margin_tiers")),
        minProfitToman: Number(get("min_profit_toman") ?? seedSettings.minProfitToman),
        discountExtraBp: Number(get("discount_extra_bp") ?? seedSettings.discountExtraBp),
      };
    },
    saveSettings(s) {
      const put = db.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      );
      db.exec("BEGIN");
      try {
        put.run("fixed_side_cost_toman", String(s.fixedSideCostToman));
        put.run("risk_reserve_bp", String(s.riskReserveBp));
        put.run("sale_rounding", s.saleRounding);
        put.run("margin_tiers", JSON.stringify(s.marginTiers));
        put.run("min_profit_toman", String(s.minProfitToman));
        put.run("discount_extra_bp", String(s.discountExtraBp));
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    saveCategoryMargin(categoryId, margin) {
      db.prepare(
        "UPDATE categories SET override_margin_bp = ?, override_margin_fixed_toman = ? WHERE id = ?",
      ).run(margin?.percentBp ?? null, margin?.fixedToman ?? null, categoryId);
    },
    listCategories(): Category[] {
      return db
        .prepare(
          "SELECT id, name, default_weight_grams, override_margin_bp, override_margin_fixed_toman FROM categories ORDER BY sort",
        )
        .all()
        .map((r) => ({
          id: String(r.id),
          name: String(r.name),
          ...(r.default_weight_grams == null
            ? {}
            : { defaultWeightGrams: Number(r.default_weight_grams) }),
          ...(r.override_margin_bp == null
            ? {}
            : {
                margin: {
                  percentBp: Number(r.override_margin_bp),
                  fixedToman: Number(r.override_margin_fixed_toman),
                },
              }),
        }));
    },
    listRoutes(): PurchaseRoute[] {
      const tariffRows = db.prepare("SELECT route_id, category_id, kind, toman FROM tariffs").all();
      return db
        .prepare("SELECT id, name, currency, active, round_down_to FROM routes ORDER BY rowid")
        .all()
        .map((r) => {
          const tariffs: Record<string, ShippingTariff> = {};
          for (const t of tariffRows.filter((t) => t.route_id === r.id)) {
            tariffs[String(t.category_id)] = toTariff(String(t.kind), t.toman == null ? null : Number(t.toman));
          }
          return {
            id: String(r.id),
            name: String(r.name),
            currency: "TRY",
            active: r.active === 1,
            roundDownTo: Number(r.round_down_to),
            tariffs,
          };
        });
    },
    latestRouteRate(routeId, onOrBefore): RouteRate | undefined {
      const r = db
        .prepare(
          "SELECT route_id, date, toman FROM route_rates WHERE route_id = ? AND date <= ? ORDER BY date DESC LIMIT 1",
        )
        .get(routeId, onOrBefore);
      return r && rowToRouteRate(r);
    },
    listRouteRates(routeId, limit): RouteRate[] {
      return db
        .prepare(
          "SELECT route_id, date, toman FROM route_rates WHERE route_id = ? ORDER BY date DESC LIMIT ?",
        )
        .all(routeId, limit)
        .map(rowToRouteRate);
    },
    saveRouteRate(rate) {
      db.prepare(
        "INSERT INTO route_rates (route_id, date, toman) VALUES (?, ?, ?) ON CONFLICT (route_id, date) DO UPDATE SET toman = excluded.toman",
      ).run(rate.routeId, rate.date, rate.toman);
    },
    insertProduct(p) {
      const r = db
        .prepare(
          "INSERT INTO products (saved_at, category_id, title, link, note, best_sizes, extra, input, saved) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(p.savedAt, p.categoryId, p.title, p.link, p.note, p.bestSizes, JSON.stringify(p.extra), JSON.stringify(p.input), JSON.stringify(p.saved));
      return Number(r.lastInsertRowid);
    },
    replaceProduct(p) {
      db.prepare(
        "UPDATE products SET saved_at = ?, category_id = ?, title = ?, link = ?, note = ?, best_sizes = ?, extra = ?, input = ?, saved = ? WHERE id = ?",
      ).run(p.savedAt, p.categoryId, p.title, p.link, p.note, p.bestSizes, JSON.stringify(p.extra), JSON.stringify(p.input), JSON.stringify(p.saved), p.id);
    },
    deleteProduct(id) {
      db.prepare("DELETE FROM products WHERE id = ?").run(id);
    },
    getProduct(id) {
      const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      return row ? rowToProduct(row) : undefined;
    },
    listProducts() {
      return db.prepare("SELECT * FROM products ORDER BY saved_at DESC, id DESC").all().map(rowToProduct);
    },
    insertOrder(o) {
      const r = db
        .prepare(
          `INSERT INTO orders (created_at, title, link, category_id, customer, contact, size, color, quantity, sale_price, landed_cost, deposit, status, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(o.createdAt, o.title, o.link, o.categoryId, o.customer, o.contact, o.size, o.color, o.quantity, o.salePrice, o.landedCost, o.deposit, o.status, o.note);
      return Number(r.lastInsertRowid);
    },
    listOrders() {
      return db.prepare("SELECT * FROM orders ORDER BY created_at DESC, id DESC").all().map((r) => ({
        id: Number(r.id),
        createdAt: String(r.created_at),
        title: String(r.title),
        link: String(r.link),
        categoryId: String(r.category_id),
        customer: String(r.customer),
        contact: String(r.contact),
        size: String(r.size),
        color: String(r.color),
        quantity: Number(r.quantity),
        salePrice: Number(r.sale_price),
        landedCost: Number(r.landed_cost),
        deposit: Number(r.deposit),
        paid: Number(r.paid ?? 0),
        status: String(r.status) as OrderStatus,
        note: String(r.note),
      }));
    },
    setOrderStatus(id, status) {
      db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, id);
    },
    insertQuote(q) {
      const r = db
        .prepare("INSERT INTO quotes (product_id, route_id, day, amount, shipping_fee, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(q.productId, q.routeId, q.day, q.amount, q.shippingFee, q.createdAt);
      return Number(r.lastInsertRowid);
    },
    listQuotes() {
      return db.prepare("SELECT * FROM quotes ORDER BY day DESC, id DESC").all().map((r) => ({
        id: Number(r.id),
        productId: Number(r.product_id),
        routeId: String(r.route_id),
        day: String(r.day),
        amount: Number(r.amount),
        shippingFee: r.shipping_fee == null ? null : Number(r.shipping_fee),
        createdAt: String(r.created_at),
      }));
    },
    deleteQuote(id) {
      db.prepare("DELETE FROM quotes WHERE id = ?").run(id);
    },
    saveCategoryWeight(categoryId, grams) {
      db.prepare("UPDATE categories SET default_weight_grams = ? WHERE id = ?").run(grams, categoryId);
    },
    addOrderPayment(id, amount) {
      db.prepare("UPDATE orders SET paid = paid + ? WHERE id = ?").run(amount, id);
    },
    deleteOrder(id) {
      db.prepare("DELETE FROM orders WHERE id = ?").run(id);
    },
    getShop() {
      const get = (k: string) => db.prepare("SELECT value FROM settings WHERE key = ?").get(k)?.value;
      return {
        pageName: String(get("shop_page_name") ?? ""),
        instagram: String(get("shop_instagram") ?? ""),
        contact: String(get("shop_contact") ?? ""),
        city: String(get("shop_city") ?? ""),
      };
    },
    saveShop(shop) {
      const put = db.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      );
      db.exec("BEGIN");
      try {
        put.run("shop_page_name", shop.pageName);
        put.run("shop_instagram", shop.instagram);
        put.run("shop_contact", shop.contact);
        put.run("shop_city", shop.city);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    saveMarketRate(rate) {
      db.prepare(
        `INSERT INTO market_rates (day, toman, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT (day) DO UPDATE SET toman = excluded.toman, fetched_at = excluded.fetched_at`,
      ).run(rate.day, rate.toman, rate.fetchedAt);
    },
    listMarketRates(limit) {
      return db
        .prepare("SELECT day, toman, fetched_at FROM market_rates ORDER BY day DESC LIMIT ?")
        .all(limit)
        .map((r) => ({ day: String(r.day), toman: Number(r.toman), fetchedAt: String(r.fetched_at) }));
    },
    recordPriceSeen(key, day, priceKurus) {
      db.prepare(
        `INSERT INTO price_seen (product_key, day, price_kurus) VALUES (?, ?, ?)
         ON CONFLICT (product_key, day) DO UPDATE SET price_kurus = excluded.price_kurus`,
      ).run(key, day, priceKurus);
    },
    listPriceSeen(key, limit) {
      return db
        .prepare("SELECT day, price_kurus FROM price_seen WHERE product_key = ? ORDER BY day DESC LIMIT ?")
        .all(key, limit)
        .map((r) => ({ day: String(r.day), priceKurus: Number(r.price_kurus) }));
    },
    close: () => db.close(),
  };
}

/** پله‌های ذخیره‌شده؛ اگر نیست یا خراب است، پله‌های پیش‌فرض. */
function readTiers(raw: unknown): MarginTier[] {
  try {
    const tiers: unknown = JSON.parse(String(raw));
    const ok =
      Array.isArray(tiers) &&
      tiers.length > 0 &&
      tiers.every(
        (t, i) =>
          Number.isInteger(t?.percentBp) &&
          (i === tiers.length - 1 ? t.upToToman === null : Number.isInteger(t.upToToman)),
      );
    if (ok) return tiers as MarginTier[];
  } catch {}
  return structuredClone(seedSettings.marginTiers);
}

function rowToRouteRate(r: Record<string, unknown>): RouteRate {
  return { routeId: String(r.route_id), date: String(r.date), toman: Number(r.toman) };
}

/** برای «quote»، toman مبلغ کیلویی کرایه‌ی تخمینی است؛ null یعنی تخمینی ندارد. */
function toTariff(kind: string, toman: number | null): ShippingTariff {
  if (kind === "per-kg") return { kind, tomanPerKg: toman ?? 0 };
  if (kind === "per-item") return { kind, tomanPerItem: toman ?? 0 };
  return toman === null ? { kind: "quote" } : { kind: "quote", estimateTomanPerKg: toman };
}

/** آخرین نسخه‌ی ساختار پایگاه داده؛ اگر فایل قدیمی‌تر است، سرور پیش از مهاجرت پشتیبان می‌گیرد. */
export const SCHEMA_VERSION = 16;

function migrate(db: DatabaseSync) {
  migrateToV1(db);
  migrateToV2(db);
  migrateToV3(db);
  migrateToV4(db);
  migrateToV5(db);
  migrateToV6(db);
  migrateToV7(db);
  migrateToV8(db);
  migrateToV9(db);
  migrateToV10(db);
  migrateToV11(db);
  migrateToV12(db);
  migrateToV13(db);
  migrateToV14(db);
  migrateToV15(db);
  migrateToV16(db);
}

function rowToProduct(row: Record<string, unknown>): StoredProduct {
  return {
    id: Number(row.id),
    savedAt: String(row.saved_at),
    categoryId: String(row.category_id),
    title: String(row.title),
    link: String(row.link),
    note: String(row.note),
    bestSizes: String(row.best_sizes ?? ""),
    extra: readExtra(row.extra),
    input: JSON.parse(String(row.input)),
    saved: JSON.parse(String(row.saved)),
  };
}

/** نسخه‌ی ۱۴ (۲۱ آذر ۱۴۰۵): سفارش‌های مشتری‌ها (ticket ۱۸). */
function migrateToV14(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 14) return;
  db.exec(`
    BEGIN;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      title TEXT NOT NULL,
      link TEXT NOT NULL,
      category_id TEXT NOT NULL,
      customer TEXT NOT NULL,
      contact TEXT NOT NULL,
      size TEXT NOT NULL,
      color TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      sale_price INTEGER NOT NULL,
      landed_cost INTEGER NOT NULL,
      deposit INTEGER NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL
    );
    PRAGMA user_version = 14;
    COMMIT;
  `);
}

/** نسخه‌ی ۱۵ (۲۵ آذر ۱۴۰۵): نرخ لیر بازار آزاد هر روز (tgju)، برای مقایسه با نرخ واسطه. */
function migrateToV15(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 15) return;
  db.exec(`
    BEGIN;
    CREATE TABLE IF NOT EXISTS market_rates (
      day TEXT PRIMARY KEY,
      toman INTEGER NOT NULL,
      fetched_at TEXT NOT NULL
    );
    PRAGMA user_version = 15;
    COMMIT;
  `);
}

/**
 * نسخه‌ی ۱۶ (۲۵ آذر ۱۴۰۵): پول گرفته‌شده بعد از پیش‌پرداخت در هر سفارش، و استعلام‌های واسطه (ticket ۰۶).
 */
function migrateToV16(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 16) return;
  const hasPaid = db.prepare("PRAGMA table_info(orders)").all().some((c) => c.name === "paid");
  db.exec(`
    BEGIN;
    ${hasPaid ? "" : "ALTER TABLE orders ADD COLUMN paid INTEGER NOT NULL DEFAULT 0;"}
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      route_id TEXT NOT NULL,
      day TEXT NOT NULL,
      amount INTEGER NOT NULL,
      shipping_fee INTEGER,
      created_at TEXT NOT NULL
    );
    PRAGMA user_version = 16;
    COMMIT;
  `);
}

/** نسخه‌ی ۱۳ (۲۱ آذر ۱۴۰۵): برند، عکس‌ها و نشانه‌های صفحه با کالا، برای ساخت استوری از «کالاها». */
function migrateToV13(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 13) return;
  const columns = db.prepare("PRAGMA table_info(products)").all().map((c) => c.name);
  db.exec("BEGIN");
  try {
    if (!columns.includes("extra")) db.exec("ALTER TABLE products ADD COLUMN extra TEXT NOT NULL DEFAULT '{}'");
    db.exec("PRAGMA user_version = 13");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** extra خراب یا قدیمی، خالی خوانده می‌شود. */
function readExtra(raw: unknown): ProductExtra {
  try {
    const v: unknown = JSON.parse(String(raw ?? "{}"));
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const o = v as Record<string, unknown>;
    const out: ProductExtra = {};
    for (const k of ["brand", "images", "facts"] as const) if (typeof o[k] === "string") out[k] = o[k] as string;
    return out;
  } catch {
    return {};
  }
}

/** نسخه‌ی ۱۲ (۲۰ آذر ۱۴۰۵): سایز پرفروش هر کالای ذخیره‌شده. */
function migrateToV12(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 12) return;
  const columns = db.prepare("PRAGMA table_info(products)").all().map((c) => c.name);
  db.exec("BEGIN");
  try {
    if (!columns.includes("best_sizes")) db.exec("ALTER TABLE products ADD COLUMN best_sizes TEXT NOT NULL DEFAULT ''");
    db.exec("PRAGMA user_version = 12");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** نسخه‌ی ۱۱ (۲۰ آذر ۱۴۰۵): قیمتی که هر روز برای هر کالای Trendyol دیده شد (تخفیف واقعی یا ظاهری). */
function migrateToV11(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 11) return;
  db.exec(`
    BEGIN;
    CREATE TABLE IF NOT EXISTS price_seen (
      product_key TEXT NOT NULL,
      day TEXT NOT NULL,
      price_kurus INTEGER NOT NULL,
      PRIMARY KEY (product_key, day)
    );
    PRAGMA user_version = 11;
    COMMIT;
  `);
}

/**
 * نسخه‌ی ۱۰ (۱۹ آذر ۱۴۰۵): «Eşofman Altı» گرمکن است، نه جین.
 * - دسته‌ی تازه‌ی «گرمکن و شلوار اسلش» درست بعد از جین.
 * - اسم «جین» می‌شود «جین و شلوار» (شلوار پارچه‌ای هم همین‌جاست)، فقط اگر کاربر اسمش را عوض نکرده.
 */
function migrateToV10(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 10) return;
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE categories SET name = 'جین و شلوار' WHERE id = 'jeans' AND name = 'جین'").run();
    db.prepare(
      `INSERT OR IGNORE INTO categories (id, name, default_weight_grams, sort)
       VALUES ('sweatpants', 'گرمکن و شلوار اسلش', 450, 0)`,
    ).run();
    if (db.prepare("SELECT 1 FROM routes WHERE id = 'intermediary-tr'").get()) {
      db.prepare(
        "INSERT OR IGNORE INTO tariffs (route_id, category_id, kind, toman) VALUES ('intermediary-tr', 'sweatpants', 'per-kg', 650000)",
      ).run();
    }
    const ids = db
      .prepare("SELECT id FROM categories WHERE id != 'sweatpants' ORDER BY sort")
      .all()
      .map((r) => String(r.id));
    const at = ids.indexOf("jeans");
    ids.splice(at < 0 ? ids.length : at + 1, 0, "sweatpants");
    const setSort = db.prepare("UPDATE categories SET sort = ? WHERE id = ?");
    ids.forEach((id, i) => setSort.run(i, id));
    db.exec("PRAGMA user_version = 10");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** نسخه‌ی ۹ (۱۸ آذر ۱۴۰۵): کالاهای ذخیره‌شده (ticket ۰۵). */
function migrateToV9(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 9) return;
  db.exec(`
    BEGIN;
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      saved_at TEXT NOT NULL,
      category_id TEXT NOT NULL,
      title TEXT NOT NULL,
      link TEXT NOT NULL,
      note TEXT NOT NULL,
      input TEXT NOT NULL,
      saved TEXT NOT NULL
    );
    PRAGMA user_version = 9;
    COMMIT;
  `);
}

/**
 * نسخه‌ی ۸ (۱۸ آذر ۱۴۰۵): سود اضافه‌ی کالای تخفیف‌خورده (برند در حراج) از ۵٪ به ۱۵٪؛
 * فقط اگر کاربر عدد پیش‌فرض قبلی را عوض نکرده باشد.
 */
function migrateToV8(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 8) return;
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE settings SET value = '1500' WHERE key = 'discount_extra_bp' AND value = '500'").run();
    db.exec("PRAGMA user_version = 8");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * نسخه‌ی ۷ (۱۷ آذر ۱۴۰۵): کرایه‌ی تخمینی برای دسته‌های استعلامی واسطه (کیلویی ۶۵۰ هزار)
 * و وزن حدودی این دسته‌ها؛ فقط جایی که هنوز خالی است.
 */
function migrateToV7(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 7) return;
  db.exec("BEGIN");
  try {
    db.prepare(
      "UPDATE tariffs SET toman = 650000 WHERE route_id = 'intermediary-tr' AND kind = 'quote' AND toman IS NULL",
    ).run();
    const setWeight = db.prepare(
      "UPDATE categories SET default_weight_grams = ? WHERE id = ? AND default_weight_grams IS NULL",
    );
    for (const c of seedCategories) {
      if (["perfume", "cologne", "watch", "cosmetics", "accessory"].includes(c.id)) {
        setWeight.run(c.defaultWeightGrams!, c.id);
      }
    }
    db.exec("PRAGMA user_version = 7");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * نسخه‌ی ۶ (۱۷ آذر ۱۴۰۵):
 * - وزن‌های تازه‌ی پژوهش، فقط جایی که هنوز وزن قبلی داده‌ی اولیه مانده.
 * - «کاپشن» دو دسته می‌شود: «کاپشن سبک» و «کاپشن پفی و پالتو».
 * - سود دسته اختیاری می‌شود. ستون‌های قدیمی margin_* (NOT NULL) دیگر خوانده نمی‌شوند.
 *   سود قدیمی فقط اگر کاربر از ۲۰٪ موقت عوضش کرده بود، سود مخصوص دسته می‌ماند.
 */
function migrateToV6(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 6) return;
  const columns = db.prepare("PRAGMA table_info(categories)").all().map((c) => c.name);
  db.exec("BEGIN");
  try {
    if (!columns.includes("override_margin_bp")) {
      db.exec(`
        ALTER TABLE categories ADD COLUMN override_margin_bp INTEGER;
        ALTER TABLE categories ADD COLUMN override_margin_fixed_toman INTEGER;
        UPDATE categories SET override_margin_bp = margin_bp, override_margin_fixed_toman = margin_fixed_toman
          WHERE NOT (margin_bp = 2000 AND margin_fixed_toman = 0);
      `);
    }
    const setWeight = db.prepare(
      "UPDATE categories SET default_weight_grams = ? WHERE id = ? AND default_weight_grams = ?",
    );
    // اسم «کاپشن سبک» فقط اگر وزن هنوز ۱٫۲ کیلوی قبلی است؛ وگرنه کاربر خودش دسته را تنظیم کرده.
    db.prepare(
      "UPDATE categories SET name = 'کاپشن سبک' WHERE id = 'jacket' AND name = 'کاپشن' AND default_weight_grams = 1200",
    ).run();
    setWeight.run(200, "tshirt", 250);
    setWeight.run(600, "jeans", 700);
    setWeight.run(500, "bag", 600);
    setWeight.run(600, "jacket", 1200);

    db.prepare(
      `INSERT OR IGNORE INTO categories (id, name, default_weight_grams, sort)
       VALUES ('puffer', 'کاپشن پفی و پالتو', 1000, 0)`,
    ).run();
    if (db.prepare("SELECT 1 FROM routes WHERE id = 'intermediary-tr'").get()) {
      db.prepare(
        "INSERT OR IGNORE INTO tariffs (route_id, category_id, kind, toman) VALUES ('intermediary-tr', 'puffer', 'per-kg', 650000)",
      ).run();
    }
    // کاپشن پفی درست بعد از کاپشن سبک؛ ترتیب بقیه همان می‌ماند.
    const ids = db
      .prepare("SELECT id FROM categories WHERE id != 'puffer' ORDER BY sort")
      .all()
      .map((r) => String(r.id));
    const at = ids.indexOf("jacket");
    ids.splice(at < 0 ? ids.length : at + 1, 0, "puffer");
    const setSort = db.prepare("UPDATE categories SET sort = ? WHERE id = ?");
    ids.forEach((id, i) => setSort.run(i, id));

    db.exec("PRAGMA user_version = 6");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** نسخه‌ی ۵: حاشیه‌ی سود پیش‌فرض هر دسته (موقتاً ۲۰٪، از نسخه‌ی ۶ خوانده نمی‌شود) و جدول تنظیمات. */
function migrateToV5(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 5) return;
  const columns = db.prepare("PRAGMA table_info(categories)").all().map((c) => c.name);
  db.exec("BEGIN");
  try {
    if (!columns.includes("margin_bp")) {
      db.exec("ALTER TABLE categories ADD COLUMN margin_bp INTEGER NOT NULL DEFAULT 2000");
    }
    if (!columns.includes("margin_fixed_toman")) {
      db.exec("ALTER TABLE categories ADD COLUMN margin_fixed_toman INTEGER NOT NULL DEFAULT 0");
    }
    db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    db.exec("PRAGMA user_version = 5");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** نسخه‌ی ۴: وزن پیش‌فرض بوت از تخمین اولیه‌ی ۱.۵ کیلو به ۱ کیلو؛ اگر کاربر عوضش کرده، دست نمی‌خورد. */
function migrateToV4(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 4) return;
  db.exec(`
    BEGIN;
    UPDATE categories SET default_weight_grams = 1000 WHERE id = 'boots' AND default_weight_grams = 1500;
    PRAGMA user_version = 4;
    COMMIT;
  `);
}

/**
 * نسخه‌ی ۳: ترتیب دسته‌های اولیه را یکی می‌کند. نسخه‌ی ۲ کیف را ته فهرست گذاشته بود،
 * در حالی که پایگاه داده‌ی تازه آن را بعد از بوت دارد. دسته‌هایی که کاربر بعداً بسازد، بعد از این‌ها می‌آیند.
 */
function migrateToV3(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 3) return;
  const order = [
    "tshirt", "knit", "jeans", "jacket", "shoes", "boots", "bag",
    "perfume", "cologne", "watch", "cosmetics", "accessory",
  ];
  db.exec("BEGIN");
  try {
    const others = db
      .prepare(`SELECT id FROM categories WHERE id NOT IN (${order.map(() => "?").join(",")}) ORDER BY sort`)
      .all(...order);
    const setSort = db.prepare("UPDATE categories SET sort = ? WHERE id = ?");
    [...order, ...others.map((r) => String(r.id))].forEach((id, i) => setSort.run(i, id));
    db.exec("PRAGMA user_version = 3");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** نسخه‌ی ۲: دسته‌ی کیف (۱۷ آذر ۱۴۰۵)، برای پایگاه داده‌هایی که پیش از آن ساخته شده‌اند. */
function migrateToV2(db: DatabaseSync) {
  if (Number(db.prepare("PRAGMA user_version").get()!.user_version) >= 2) return;
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT OR IGNORE INTO categories (id, name, default_weight_grams, sort)
       VALUES ('bag', 'کیف', 600, (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
    ).run();
    if (db.prepare("SELECT 1 FROM routes WHERE id = 'intermediary-tr'").get()) {
      db.prepare(
        "INSERT OR IGNORE INTO tariffs (route_id, category_id, kind, toman) VALUES ('intermediary-tr', 'bag', 'per-kg', 650000)",
      ).run();
    }
    db.exec("PRAGMA user_version = 2");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

function migrateToV1(db: DatabaseSync) {
  const version = Number(db.prepare("PRAGMA user_version").get()!.user_version);
  if (version >= 1) return;
  db.exec("BEGIN");
  try {
    db.exec(SCHEMA_V1);
    const cat = db.prepare(
      "INSERT INTO categories (id, name, default_weight_grams, sort) VALUES (?, ?, ?, ?)",
    );
    seedCategories.forEach((c, i) => cat.run(c.id, c.name, c.defaultWeightGrams ?? null, i));
    const route = db.prepare(
      "INSERT INTO routes (id, name, currency, active, round_down_to) VALUES (?, ?, ?, ?, ?)",
    );
    const tariff = db.prepare(
      "INSERT INTO tariffs (route_id, category_id, kind, toman) VALUES (?, ?, ?, ?)",
    );
    for (const r of seedRoutes) {
      route.run(r.id, r.name, r.currency, r.active ? 1 : 0, r.roundDownTo);
      for (const [categoryId, t] of Object.entries(r.tariffs)) {
        const toman =
          t.kind === "per-kg" ? t.tomanPerKg : t.kind === "per-item" ? t.tomanPerItem : (t.estimateTomanPerKg ?? null);
        tariff.run(r.id, categoryId, t.kind, toman);
      }
    }
    const rate = db.prepare("INSERT INTO route_rates (route_id, date, toman) VALUES (?, ?, ?)");
    for (const r of seedRouteRates) rate.run(r.routeId, r.date, r.toman);
    db.exec("PRAGMA user_version = 1");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
