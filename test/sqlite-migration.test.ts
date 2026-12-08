import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteStore } from "../src/core/sqlite-store.ts";
import { createStudio } from "../src/core/studio.ts";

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
    expect(r!.routePrice).toBe(6_880_000);
  });
});
