// پشتیبان روزانه‌ی پایگاه داده (ticket ۱۲ فاز ۱).
// با ابزار پشتیبان خود SQLite ساخته می‌شود، نه کپی ساده‌ی فایل: کپی فایل وسط نوشتن، یا بدون فایل WAL، خراب درمی‌آید.
// هر نسخه اول در یک فایل موقت ساخته و سالم بودنش چک می‌شود، بعد به اسم نهایی‌اش می‌رود.

import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const KEEP = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const PREFIX = "studio-";
const SUFFIX = ".sqlite";

/** «2026-12-10T08:00:00.000Z» ← «studio-2026-12-10T08-00-00-000Z.sqlite» (دونقطه در اسم فایل مک دردسر دارد). */
const fileNameFor = (d: Date) => `${PREFIX}${d.toISOString().replace(/[:.]/g, "-")}${SUFFIX}`;

function dateOf(fileName: string): Date | undefined {
  const m = /^studio-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.sqlite$/.exec(fileName);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : undefined;
}

/** نسخه‌های پشتیبان، قدیمی‌ترین اول. */
function listBackups(backupDir: string): { file: string; date: Date }[] {
  if (!existsSync(backupDir)) return [];
  return readdirSync(backupDir)
    .map((file) => ({ file, date: dateOf(file) }))
    .filter((b): b is { file: string; date: Date } => b.date !== undefined)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function createBackups(deps: { dbPath: string; backupDir: string; clock: () => Date }) {
  const { dbPath, backupDir, clock } = deps;
  return {
    backupDir,

    async backupNow(): Promise<Date> {
      mkdirSync(backupDir, { recursive: true });
      const at = clock();
      const finalPath = join(backupDir, fileNameFor(at));
      const tmpPath = `${finalPath}.tmp`;
      const source = new DatabaseSync(dbPath);
      try {
        await backup(source, tmpPath);
      } finally {
        source.close();
      }
      const check = new DatabaseSync(tmpPath);
      const ok = (check.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check;
      check.close();
      if (ok !== "ok") {
        rmSync(tmpPath, { force: true });
        throw new Error(`پشتیبان سالم نبود: ${ok}`);
      }
      renameSync(tmpPath, finalPath);
      for (const old of listBackups(backupDir).slice(0, -KEEP)) rmSync(join(backupDir, old.file), { force: true });
      return at;
    },

    lastBackupAt: (): Date | undefined => listBackups(backupDir).at(-1)?.date,

    /** هیچ پشتیبانی نیست، یا آخرینش بیش از ۲۴ ساعت پیش است. */
    isDue(): boolean {
      const last = listBackups(backupDir).at(-1)?.date;
      return !last || clock().getTime() - last.getTime() >= DAY_MS;
    },
  };
}

/**
 * اگر پایگاه داده نیست ولی پشتیبان هست، جدیدترین پشتیبان را برمی‌گرداند و تاریخش را می‌دهد.
 * بدون این، سرور بی‌صدا یک پایگاه داده‌ی خالی با داده‌ی اولیه می‌ساخت.
 */
export function restoreIfMissing(dbPath: string, backupDir: string): Date | undefined {
  if (existsSync(dbPath)) return undefined;
  const newest = listBackups(backupDir).at(-1);
  if (!newest) return undefined;
  copyFileSync(join(backupDir, newest.file), dbPath);
  return newest.date;
}
