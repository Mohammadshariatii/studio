// ورود با رمز برای گوشی (ticket ۱۰). خود مک بی‌رمز است؛ فقط دستگاه‌های شبکه‌ی خانه رمز می‌خواهند.
// رمز با scrypt و نمک تصادفی ذخیره می‌شود. نشست یک cookie امضاشده است: «زمان پایان.امضا».
// عوض کردن رمز کلید امضا را هم عوض می‌کند، پس همه‌ی گوشی‌ها بیرون می‌روند.

import { DatabaseSync } from "node:sqlite";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { UserError } from "../core/errors.ts";

export const SESSION_DAYS = 30;
export const SESSION_COOKIE = "studio_session";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
// شمارنده‌ی کلی: دستگاهی که هر بار آدرس تازه می‌گیرد (IPv6) از قفل هر دستگاه رد نشود.
const MAX_FAILS_ALL = 20;
const WINDOW_ALL_MS = 60 * 60 * 1000;

export type LoginResult = { ok: true; cookie: string } | { ok: false; reason: "no-password" | "wrong" | "too-many" };

export function createAuth(path: string) {
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE IF NOT EXISTS auth (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const get = (key: string) =>
    db.prepare("SELECT value FROM auth WHERE key = ?").get(key)?.value as string | undefined;
  const put = db.prepare(
    "INSERT INTO auth (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  );
  // تلاش‌های غلط فقط در حافظه؛ با روشن و خاموش شدن سرور پاک می‌شوند.
  const fails = new Map<string, { count: number; until: number }>();
  let failTimes: number[] = [];
  let lockedAllUntil = 0;

  const sign = (expires: number) =>
    createHmac("sha256", Buffer.from(get("session_secret") ?? "", "hex")).update(String(expires)).digest("base64url");

  function passwordMatches(password: string): boolean {
    const stored = get("password_hash");
    if (!stored) return false;
    const [salt, hash] = stored.split(":");
    const candidate = scryptSync(password.normalize("NFC"), Buffer.from(salt!, "hex"), 32);
    return timingSafeEqual(candidate, Buffer.from(hash!, "hex"));
  }

  return {
    isPasswordSet: () => get("password_hash") !== undefined,

    /** رمز تازه؛ همه‌ی نشست‌های قبلی باطل می‌شوند. */
    setPassword(password: string) {
      if ([...password.trim()].length < 6) throw new UserError("رمز باید دست‌کم ۶ حرف باشد.");
      const salt = randomBytes(16);
      const hash = scryptSync(password.normalize("NFC"), salt, 32);
      db.exec("BEGIN");
      try {
        put.run("password_hash", `${salt.toString("hex")}:${hash.toString("hex")}`);
        put.run("session_secret", randomBytes(32).toString("hex"));
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },

    /** ورود از یک دستگاه؛ بعد از ۵ رمز غلط آن دستگاه ۱۵ دقیقه قفل می‌شود. */
    login(password: string, device: string, now: number): LoginResult {
      if (!get("password_hash")) return { ok: false, reason: "no-password" };
      if (now < lockedAllUntil) return { ok: false, reason: "too-many" };
      const f = fails.get(device);
      if (f && f.count >= MAX_FAILS && now < f.until) return { ok: false, reason: "too-many" };
      if (!passwordMatches(password)) {
        const count = f && now < f.until ? f.count + 1 : 1;
        fails.set(device, { count, until: now + LOCK_MS });
        failTimes = [...failTimes.filter((t) => now - t < WINDOW_ALL_MS), now];
        if (failTimes.length >= MAX_FAILS_ALL) {
          lockedAllUntil = now + WINDOW_ALL_MS;
          failTimes = [];
        }
        return { ok: false, reason: "wrong" };
      }
      fails.delete(device);
      const expires = now + SESSION_DAYS * DAY_MS;
      return { ok: true, cookie: `${expires}.${sign(expires)}` };
    },

    checkSession(cookie: string | undefined, now: number): boolean {
      if (!cookie || !get("session_secret")) return false;
      const [rawExpires, signature] = cookie.split(".");
      const expires = Number(rawExpires);
      if (!Number.isFinite(expires) || now >= expires || !signature) return false;
      const expected = Buffer.from(sign(expires));
      const given = Buffer.from(signature);
      return expected.length === given.length && timingSafeEqual(expected, given);
    },

    close: () => db.close(),
  };
}

const unmap = (addr: string) => addr.replace(/^::ffff:/i, "");

/** درخواست از خود مک. */
export function isLoopback(addr: string | undefined): boolean {
  if (!addr) return false;
  const a = unmap(addr);
  return a === "::1" || a.startsWith("127.");
}

/** خود مک یا شبکه‌ی خانه (آدرس‌های خصوصی). اینترنت پذیرفته نیست. */
export function isLocalNetwork(addr: string | undefined): boolean {
  if (!addr) return false;
  if (isLoopback(addr)) return true;
  const a = unmap(addr).toLowerCase();
  if (/^(10\.|192\.168\.)/.test(a)) return true;
  const m = /^172\.(\d+)\./.exec(a);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  return /^(fe80:|fc|fd)/.test(a); // IPv6 محلی
}

/** اسم میزبانی که خود استودیو با آن باز می‌شود: خود مک، IP شبکه‌ی خانه، یا اسم .local مک. */
function isOwnHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".local")) return true;
  return /^[0-9.]+$/.test(h) || h.includes(":") ? isLocalNetwork(h) : false;
}

function hostOf(urlText: string): string | undefined {
  try {
    return new URL(urlText).host.toLowerCase();
  } catch {
    return undefined;
  }
}

/**
 * جلوی دو حمله از صفحه‌های بیگانه در مرورگر مک را می‌گیرد:
 * - DNS rebinding: اسم بیگانه‌ای که به خود مک اشاره می‌کند (Host نامعتبر).
 * - فرم پنهان سایت دیگر (CSRF): POST با Origin یا Referer یا Sec-Fetch-Site بیگانه.
 */
export function isAllowedRequest(r: {
  method: string;
  host?: string;
  origin?: string;
  referer?: string;
  secFetchSite?: string;
}, opts: { publicHost?: string } = {}): boolean {
  const host = (r.host ?? "").toLowerCase();
  if (!host) return false;
  const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.replace(/:\d+$/, "");
  // publicHost فقط در نسخه‌ی نمایشی روی اینترنت داده می‌شود (آدرس عمومی خود همان نسخه).
  if (!isOwnHostname(hostname) && hostname !== opts.publicHost?.toLowerCase()) return false;
  if (r.method === "GET" || r.method === "HEAD") return true;
  if (r.secFetchSite === "cross-site") return false;
  if (r.origin !== undefined) return hostOf(r.origin) === host;
  if (r.referer !== undefined) return hostOf(r.referer) === host;
  return true;
}
