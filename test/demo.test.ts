import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteStore } from "../src/core/sqlite-store.ts";
import { createStudio } from "../src/core/studio.ts";
import { seedDemo } from "../src/web/demo.ts";

// نسخه‌ی نمایشی برای استاد: هر بار با داده‌ی نمونه روشن می‌شود و تاریخ‌هایش «امروز» است.
describe("نسخه‌ی نمایشی", () => {
  function makeSample(day: Date) {
    const from = mkdtempSync(join(tmpdir(), "demo-src-"));
    const studio = createStudio({ store: createSqliteStore(join(from, "studio.sqlite")), clock: () => day });
    studio.setRouteRate("intermediary-tr", "6490");
    studio.createOrder({ customer: "مشتری نمونه", salePrice: "15990000", landedCost: 13_558_000, deposit: "5000000" });
    mkdirSync(join(from, "images"));
    writeFileSync(join(from, "images", "a.jpg"), "x");
    return from;
  }

  it("داده‌ی نمونه با عکس‌ها کپی می‌شود و تاریخ‌ها به امروز جابه‌جا می‌شوند", () => {
    const from = makeSample(new Date("2026-12-16T12:00:00Z")); // ۲۵ آذر ۱۴۰۵
    const to = join(mkdtempSync(join(tmpdir(), "demo-dst-")), "data");
    const today = new Date("2027-02-10T09:00:00Z"); // ۲۱ بهمن ۱۴۰۵
    seedDemo({ from, to, now: today });

    expect(existsSync(join(to, "images", "a.jpg"))).toBe(true);
    const studio = createStudio({ store: createSqliteStore(join(to, "studio.sqlite")), clock: () => today });
    expect(studio.routeRateStatus()[0]).toMatchObject({ ageDays: 0 });
    const month = studio.monthSummary();
    expect(month.orders).toBe(1);
    expect(month.month).toContain("بهمن");
  });

  it("پایگاه داده‌ی نمونه دست نمی‌خورد", () => {
    const from = makeSample(new Date("2026-12-16T12:00:00Z"));
    seedDemo({ from, to: join(mkdtempSync(join(tmpdir(), "demo-dst-")), "data"), now: new Date("2027-02-10T09:00:00Z") });
    const original = createStudio({ store: createSqliteStore(join(from, "studio.sqlite")), clock: () => new Date("2027-02-10T09:00:00Z") });
    expect(original.monthSummary().orders).toBe(0);
  });
});
