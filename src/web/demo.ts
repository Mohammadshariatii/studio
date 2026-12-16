import { cpSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { tehranDate } from "../core/dates.ts";

/**
 * نسخه‌ی نمایشی (برای کسی که فقط می‌خواهد استودیو را ببیند و امتحان کند):
 * داده‌ی نمونه‌ی from (پایگاه داده و عکس‌ها) را در to کپی می‌کند و همه‌ی تاریخ‌ها را
 * چند روز جلو می‌برد تا آخرین روز نمونه «امروز» شود؛ وگرنه نرخ کهنه و جمع ماه خالی دیده می‌شود.
 * to هر بار از نو ساخته می‌شود؛ from دست نمی‌خورد.
 */
export function seedDemo({ from, to, now }: { from: string; to: string; now: Date }): void {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  // VACUUM INTO یک کپی کامل می‌سازد، حتی اگر بخشی از داده هنوز در فایل WAL باشد.
  const source = new DatabaseSync(join(from, "studio.sqlite"), { readOnly: true });
  try {
    source.prepare("VACUUM INTO ?").run(join(to, "studio.sqlite"));
  } finally {
    source.close();
  }
  cpSync(join(from, "images"), join(to, "images"), { recursive: true });

  const db = new DatabaseSync(join(to, "studio.sqlite"));
  try {
    const last = (db.prepare("SELECT max(date) AS d FROM route_rates").get() as { d: string | null }).d;
    if (!last) return;
    const days = Math.round((Date.parse(tehranDate(now)) - Date.parse(last)) / 86_400_000);
    if (days === 0) return;
    const shift = `'${days >= 0 ? "+" : ""}${days} days'`;
    const day = (col: string) => `${col} = date(${col}, ${shift})`;
    const instant = (col: string) => `${col} = strftime('%Y-%m-%dT%H:%M:%fZ', ${col}, ${shift})`;
    db.exec(`
      UPDATE route_rates SET ${day("date")};
      UPDATE market_rates SET ${day("day")}, ${instant("fetched_at")};
      UPDATE price_seen SET ${day("day")};
      UPDATE products SET ${instant("saved_at")};
      UPDATE orders SET ${instant("created_at")};
      UPDATE quotes SET ${day("day")}, ${instant("created_at")};
    `);
  } finally {
    db.close();
  }
}
