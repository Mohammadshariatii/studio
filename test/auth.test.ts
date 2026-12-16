import { describe, expect, it } from "vitest";
import { createAuth, isAllowedRequest, isLoopback, isLocalNetwork, SESSION_DAYS } from "../src/web/auth.ts";
import { UserError } from "../src/core/errors.ts";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-09T10:00:00Z").getTime();

describe("ورود با رمز برای گوشی", () => {
  it("تا رمز تعیین نشده، هیچ ورودی پذیرفته نیست", () => {
    const auth = createAuth(":memory:");
    expect(auth.isPasswordSet()).toBe(false);
    expect(auth.login("هرچی", "192.168.1.20", now)).toEqual({ ok: false, reason: "no-password" });
  });

  it("با رمز درست نشست ۳۰ روزه می‌گیرد؛ با رمز غلط نه", () => {
    const auth = createAuth(":memory:");
    auth.setPassword("گل‌سرخ۱۴۰۵");
    expect(auth.login("غلط", "192.168.1.20", now)).toEqual({ ok: false, reason: "wrong" });
    const r = auth.login("گل‌سرخ۱۴۰۵", "192.168.1.20", now);
    if (!r.ok) throw new Error("login failed");
    expect(SESSION_DAYS).toBe(30);
    expect(auth.checkSession(r.cookie, now + 29 * day)).toBe(true);
    expect(auth.checkSession(r.cookie, now + 31 * day)).toBe(false);
    expect(auth.checkSession(r.cookie.replace(/.$/, "x"), now)).toBe(false);
    expect(auth.checkSession(undefined, now)).toBe(false);
  });

  it("رمز کوتاه‌تر از ۶ حرف پذیرفته نیست", () => {
    expect(() => createAuth(":memory:").setPassword("12345")).toThrow(UserError);
  });

  it("رمز در پایگاه داده خام ذخیره نمی‌شود و بعد از بستن و باز کردن هم کار می‌کند", async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { DatabaseSync } = await import("node:sqlite");
    const path = join(mkdtempSync(join(tmpdir(), "auth-")), "studio.sqlite");
    const first = createAuth(path);
    first.setPassword("رمز-خیلی-خوب");
    const r = first.login("رمز-خیلی-خوب", "192.168.1.20", now);
    first.close();
    const raw = new DatabaseSync(path);
    const all = JSON.stringify(raw.prepare("SELECT * FROM auth").all());
    raw.close();
    expect(all).not.toContain("رمز-خیلی-خوب");
    const again = createAuth(path);
    expect(again.isPasswordSet()).toBe(true);
    expect(r.ok && again.checkSession(r.cookie, now)).toBe(true);
  });

  it("عوض کردن رمز همه‌ی گوشی‌های واردشده را بیرون می‌کند", () => {
    const auth = createAuth(":memory:");
    auth.setPassword("رمز-اول-۱");
    const r = auth.login("رمز-اول-۱", "192.168.1.20", now);
    auth.setPassword("رمز-دوم-۲");
    expect(r.ok && auth.checkSession(r.cookie, now)).toBe(false);
  });

  it("بعد از ۵ رمز غلط از یک دستگاه، تا ۱۵ دقیقه حتی رمز درست هم پذیرفته نیست", () => {
    const auth = createAuth(":memory:");
    auth.setPassword("رمز-درست");
    for (let i = 0; i < 5; i++) auth.login("غلط", "192.168.1.20", now);
    expect(auth.login("رمز-درست", "192.168.1.20", now + 60_000)).toEqual({ ok: false, reason: "too-many" });
    // دستگاه دیگر قفل نیست.
    expect(auth.login("رمز-درست", "192.168.1.30", now).ok).toBe(true);
    expect(auth.login("رمز-درست", "192.168.1.20", now + 16 * 60_000).ok).toBe(true);
  });
});

describe("فقط شبکه‌ی خانه", () => {
  it.each([
    ["127.0.0.1", true, true],
    ["::1", true, true],
    ["::ffff:127.0.0.1", true, true],
    ["192.168.1.20", false, true],
    ["::ffff:192.168.1.20", false, true],
    ["10.0.0.7", false, true],
    ["172.20.3.4", false, true],
    ["fe80::1", false, true],
    ["8.8.8.8", false, false],
    ["172.32.0.1", false, false],
    ["::ffff:5.6.7.8", false, false],
    [undefined, false, false],
  ])("%s ← خود مک: %s، شبکه‌ی خانه: %s", (addr, loop, local) => {
    expect(isLoopback(addr)).toBe(loop);
    expect(isLocalNetwork(addr)).toBe(local);
  });
});

describe("فقط صفحه‌های خود استودیو می‌توانند به آن فرمان بدهند", () => {
  const get = (host: string) => ({ method: "GET", host });
  it.each([
    ["localhost:4173", true],
    ["127.0.0.1:4173", true],
    ["[::1]:4173", true],
    ["192.168.1.57:4173", true],
    ["Niushas-MacBook.local:4173", true],
    ["evil.example:4173", false], // DNS rebinding: اسم بیگانه که به 127.0.0.1 اشاره می‌کند
    ["8.8.8.8:4173", false],
    ["", false],
  ])("میزبان %s ← %s", (host, ok) => {
    expect(isAllowedRequest(get(host))).toBe(ok);
  });

  it("فرم از سایت دیگر رد می‌شود؛ از خود استودیو پذیرفته می‌شود", () => {
    const post = { method: "POST", host: "localhost:4173" };
    expect(isAllowedRequest({ ...post, origin: "http://localhost:4173" })).toBe(true);
    expect(isAllowedRequest(post)).toBe(true); // بی Origin (مثلاً curl یا مرورگر قدیمی)
    expect(isAllowedRequest({ ...post, origin: "http://evil.example" })).toBe(false);
    expect(isAllowedRequest({ ...post, origin: "null" })).toBe(false);
    expect(isAllowedRequest({ ...post, referer: "https://evil.example/x" })).toBe(false);
    expect(isAllowedRequest({ ...post, referer: "http://localhost:4173/products" })).toBe(true);
    expect(isAllowedRequest({ ...post, secFetchSite: "cross-site" })).toBe(false);
  });

  it("نسخه‌ی نمایشی روی اینترنت: فقط آدرس عمومی خودش هم پذیرفته می‌شود", () => {
    const pub = { publicHost: "studio-demo.onrender.com" };
    expect(isAllowedRequest({ method: "GET", host: "studio-demo.onrender.com" }, pub)).toBe(true);
    expect(isAllowedRequest({ method: "GET", host: "evil.example" }, pub)).toBe(false);
    expect(isAllowedRequest({ method: "GET", host: "studio-demo.onrender.com" })).toBe(false);
    const post = { method: "POST", host: "studio-demo.onrender.com" };
    expect(isAllowedRequest({ ...post, origin: "https://studio-demo.onrender.com" }, pub)).toBe(true);
    expect(isAllowedRequest({ ...post, origin: "https://evil.example" }, pub)).toBe(false);
  });

  it("بعد از ۲۰ رمز غلط در یک ساعت، از هر دستگاهی تا یک ساعت ورود بسته است", () => {
    const auth = createAuth(":memory:");
    auth.setPassword("رمز-درست");
    for (let i = 0; i < 20; i++) auth.login("غلط", `fd00::${i}`, now + i * 1000);
    expect(auth.login("رمز-درست", "192.168.1.99", now + 60_000)).toEqual({ ok: false, reason: "too-many" });
    expect(auth.login("رمز-درست", "192.168.1.99", now + 61 * 60_000).ok).toBe(true);
  });
});
