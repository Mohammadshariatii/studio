import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createBackups, restoreIfMissing } from "../src/core/backup.ts";

const HOUR = 60 * 60 * 1000;

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "backup-"));
  const dbPath = join(dir, "studio.sqlite");
  const backupDir = join(dir, "backups");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL; CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('کفش Belo');");
  let now = new Date("2026-12-10T08:00:00Z").getTime();
  const backups = createBackups({ dbPath, backupDir, clock: () => new Date(now) });
  return { db, dbPath, backupDir, backups, advance: (ms: number) => (now += ms) };
}

describe("پشتیبان روزانه", () => {
  it("یک نسخه‌ی سالم و کامل می‌سازد، حتی وقتی داده هنوز در فایل WAL است", async () => {
    const { backupDir, backups } = setup();
    await backups.backupNow();
    const files = readdirSync(backupDir);
    expect(files).toHaveLength(1);
    const copy = new DatabaseSync(join(backupDir, files[0]!));
    expect(copy.prepare("SELECT v FROM t").get()).toEqual({ v: "کفش Belo" });
    copy.close();
  });

  it("فقط ۳۰ نسخه‌ی آخر می‌ماند", async () => {
    const { backupDir, backups, advance } = setup();
    for (let i = 0; i < 32; i++) {
      await backups.backupNow();
      advance(24 * HOUR);
    }
    const files = readdirSync(backupDir).sort();
    expect(files).toHaveLength(30);
    expect(files[0]).toContain("2026-12-12"); // دو روز اول پاک شده‌اند
  });

  it("وقت پشتیبان: اگر هیچ نیست یا آخرین بیش از ۲۴ ساعت پیش است", async () => {
    const { backups, advance } = setup();
    expect(backups.isDue()).toBe(true);
    expect(backups.lastBackupAt()).toBeUndefined();
    await backups.backupNow();
    expect(backups.isDue()).toBe(false);
    expect(backups.lastBackupAt()?.toISOString()).toBe("2026-12-10T08:00:00.000Z");
    advance(23 * HOUR);
    expect(backups.isDue()).toBe(false);
    advance(2 * HOUR);
    expect(backups.isDue()).toBe(true);
  });
});

describe("برگرداندن از پشتیبان", () => {
  it("اگر پایگاه داده نیست، جدیدترین پشتیبان برمی‌گردد؛ اگر هست، دست نمی‌خورد", async () => {
    const { db, dbPath, backupDir, backups, advance } = setup();
    await backups.backupNow();
    advance(24 * HOUR);
    db.exec("INSERT INTO t VALUES ('ژاکت Tudors')");
    await backups.backupNow();
    db.close();

    expect(restoreIfMissing(dbPath, backupDir)).toBeUndefined();

    const fresh = join(mkdtempSync(join(tmpdir(), "restore-")), "studio.sqlite");
    const restored = restoreIfMissing(fresh, backupDir);
    expect(restored?.toISOString()).toBe("2026-12-11T08:00:00.000Z");
    const back = new DatabaseSync(fresh);
    expect(back.prepare("SELECT count(*) AS n FROM t").get()).toEqual({ n: 2 });
    back.close();
  });

  it("بدون پشتیبان، چیزی برنمی‌گردد", () => {
    const fresh = join(mkdtempSync(join(tmpdir(), "restore-")), "studio.sqlite");
    expect(restoreIfMissing(fresh, join(tmpdir(), "no-such-backups"))).toBeUndefined();
    expect(existsSync(fresh)).toBe(false);
  });
});
