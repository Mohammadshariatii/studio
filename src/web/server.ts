import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { createBackups, restoreIfMissing } from "../core/backup.ts";
import { saleSearchUrl, type SaleFind } from "../core/similar.ts";
import { createImageStore } from "../core/images.ts";
import { fetchMarketRate } from "../core/market-rate.ts";
import { brandMatcher, createIranMarket } from "../core/iran-market.ts";
import { createRequire } from "node:module";
import { createStudio, type SettingsInput } from "../core/studio.ts";
import { createSqliteStore, SCHEMA_VERSION } from "../core/sqlite-store.ts";
import { UserError } from "../core/errors.ts";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import { renderIranOffers, renderPage, renderResults, type PageState, type PhoneAccessView } from "./page.ts";
import { readDraft } from "./draft.ts";
import { createWorkbench } from "./workbench.ts";
import { seedDemo } from "./demo.ts";
import { createAuth, isAllowedRequest, isLocalNetwork, isLoopback, SESSION_COOKIE, SESSION_DAYS } from "./auth.ts";

// نسخه‌ی نمایشی (STUDIO_DEMO=on): روی اینترنت، برای کسی که فقط می‌خواهد استودیو را امتحان کند.
// هر بار با داده‌ی نمونه‌ی پوشه‌ی demo/ از نو شروع می‌شود؛ رمز، پشتیبان و دسترسی گوشی ندارد.
// داده‌ی واقعی کاربر هیچ‌وقت در این حالت خوانده نمی‌شود.
// «npm run demo» همین را با --demo روشن می‌کند (روی ویندوز هم، بی‌نیاز به متغیر محیطی).
const demo = process.env.STUDIO_DEMO === "on" || process.argv.includes("--demo");
/** آدرس عمومی نسخه‌ی نمایشی (Render خودش RENDER_EXTERNAL_HOSTNAME را می‌گذارد). */
const publicHost = demo ? (process.env.STUDIO_PUBLIC_HOST ?? process.env.RENDER_EXTERNAL_HOSTNAME) : undefined;

// پایگاه داده‌ی اصلی بیرون از iCloud است (همگام‌سازی فایلِ در حال نوشتن خرابش می‌کند)؛
// فقط پشتیبان‌ها به iCloud Drive می‌روند.
const dataDir = demo
  ? join(tmpdir(), "studio-demo")
  : (process.env.STUDIO_DATA_DIR ?? join(homedir(), "Library/Application Support/studio"));
if (demo) seedDemo({ from: fileURLToPath(new URL("../../demo", import.meta.url)), to: dataDir, now: new Date() });
mkdirSync(dataDir, { recursive: true });
const dbPath = join(dataDir, "studio.sqlite");
const images = createImageStore(join(dataDir, "images"));
/** آخرین فرم «پیدا کردن حراج» (برای فیلتر اول فهرستی که افزونه می‌آورد). */
let lastFind: SaleFind | undefined;
const iCloudDir = join(homedir(), "Library/Mobile Documents/com~apple~CloudDocs");
const backupDir = demo
  ? join(dataDir, "backups")
  : (process.env.STUDIO_BACKUP_DIR ?? (existsSync(iCloudDir) ? join(iCloudDir, "Studio Backups") : join(dataDir, "backups")));

const restoredFrom = demo ? undefined : restoreIfMissing(dbPath, backupDir);
const backups = createBackups({ dbPath, backupDir, clock: () => new Date() });
let backupError: string | undefined;
async function backupIfDue(force = false) {
  if (demo || !existsSync(dbPath) || (!force && !backups.isDue())) return;
  try {
    await backups.backupNow();
    backupError = undefined;
  } catch (e) {
    backupError = e instanceof Error ? e.message : String(e);
    console.error("پشتیبان نشد:", e);
  }
}
// پیش از مهاجرت ساختار، یک نسخه از داده‌ی واقعی گرفته می‌شود.
if (existsSync(dbPath)) {
  const probe = new DatabaseSync(dbPath);
  const version = Number((probe.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
  probe.close();
  if (version < SCHEMA_VERSION) await backupIfDue(true);
}

const studio = createStudio({
  store: createSqliteStore(dbPath),
  clock: () => new Date(),
});

const auth = createAuth(dbPath);
const workbench = createWorkbench({
  studio,
  status: () => ({ ...(demo ? { demo } : { backup: backupState() }), ...(marketError ? { marketError } : {}) }),
  lastFind: () => lastFind,
});
const baseState = workbench.base;

// فروشگاه‌های ایران: هر سایت جدا جست‌وجو و جوابش نگه داشته می‌شود (قانونش در iran-market).
const iranMarket = createIranMarket();

// نرخ لیر بازار (tgju): هنگام روشن شدن و هر ساعت. سرورهای آزمایشی با STUDIO_MARKET_FETCH=off خاموشش می‌کنند.
let marketError: string | undefined;
async function refreshMarketRate() {
  try {
    studio.recordMarketRate(await fetchMarketRate());
    marketError = undefined;
  } catch (e) {
    marketError = e instanceof Error ? e.message : String(e);
    console.error("نرخ بازار گرفته نشد:", marketError);
  }
}
if (process.env.STUDIO_MARKET_FETCH !== "off") {
  void refreshMarketRate();
  setInterval(() => void refreshMarketRate(), 60 * 60 * 1000).unref();
}

// پشتیبان جبرانی هنگام روشن شدن، و هر ساعت چک که اگر ۲۴ ساعت گذشته، پشتیبان بگیرد.
await backupIfDue();
setInterval(() => void backupIfDue(), 60 * 60 * 1000).unref();

const fontsDir = join(
  dirname(createRequire(import.meta.url).resolve("vazirmatn/package.json")),
  "fonts/webfonts",
);
// فونت متغیر: همه‌ی وزن‌ها در یک فایل.
const FONTS: Record<string, string> = { "Vazirmatn-Variable.woff2": "Vazirmatn[wght].woff2" };

// روی همه‌ی کارت‌های شبکه گوش می‌دهد، ولی هر درخواستی که از شبکه‌ی خانه نیست رد می‌شود.
// خود مک بی‌رمز است؛ گوشی و هر دستگاه دیگر شبکه‌ی خانه رمز می‌خواهد (ticket ۱۰).
const HOST = "::";
const PORT = Number(process.env.PORT ?? 4173);

// آدرسی که افزونه با کالاهای یک صفحه (تا ۱۵۰ کارت) می‌سازد از سقف پیش‌فرض ۱۶ کیلوبایت بلندتر می‌شود.
createServer({ maxHeaderSize: 256 * 1024 }, async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const addr = req.socket.remoteAddress;
    if (!demo && !isLocalNetwork(addr)) {
      res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }).end("فقط از شبکه‌ی خانه");
      return;
    }
    const header = (name: string) => {
      const v = req.headers[name];
      return Array.isArray(v) ? v[0] : v;
    };
    // افزونه (فقط روی همین مک) عکس‌های کالا را از مرورگر خود کاربر می‌فرستد؛ استودیو خودش از Trendyol نمی‌گیرد.
    if (req.method === "POST" && url.pathname === "/images" && isLoopback(addr) && (header("origin") ?? "").startsWith("chrome-extension://")) {
      const saved = images.save(await readBytes(req));
      res.writeHead(saved ? 200 : 400, { "content-type": "application/json" }).end(JSON.stringify(saved ? { url: saved } : { error: "not an image" }));
      return;
    }

    if (
      !isAllowedRequest({
        method: req.method ?? "GET",
        host: header("host"),
        origin: header("origin"),
        referer: header("referer"),
        secFetchSite: header("sec-fetch-site"),
      }, { publicHost })
    ) {
      res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }).end("درخواست از یک صفحه‌ی دیگر پذیرفته نیست.");
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/img/")) {
      const img = images.read(url.pathname);
      if (!img) return notFound(res);
      res.writeHead(200, { "content-type": img.type, "cache-control": "max-age=31536000, immutable" });
      return res.end(img.bytes);
    }

    if (req.method === "GET" && url.pathname.startsWith("/fonts/")) {
      const name = url.pathname.slice("/fonts/".length);
      const file = FONTS[name];
      if (!file) return notFound(res);
      res.writeHead(200, { "content-type": "font/woff2", "cache-control": "max-age=31536000" });
      return res.end(readFileSync(join(fontsDir, file)));
    }

    // نسخه‌ی نمایشی رمز ندارد (داده‌اش نمونه است)، ولی رمز هم نمی‌شود رویش گذاشت.
    if (demo && url.pathname === "/password") return notFound(res);
    if (!demo && !isLoopback(addr)) {
      if (req.method === "POST" && url.pathname === "/login") {
        const form = new URLSearchParams(await readBody(req));
        const r = auth.login(form.get("password") ?? "", addr!, Date.now());
        if (r.ok) {
          res.writeHead(303, {
            location: "/",
            "set-cookie": `${SESSION_COOKIE}=${r.cookie}; Max-Age=${SESSION_DAYS * 24 * 60 * 60}; Path=/; HttpOnly; SameSite=Strict`,
          }).end();
          return;
        }
        const messages = {
          "no-password": "هنوز رمزی گذاشته نشده.",
          wrong: "رمز درست نیست.",
          "too-many": "چند بار رمز غلط زده شد؛ ۱۵ دقیقه دیگر دوباره امتحان کن.",
        } as const;
        return sendLogin(res, messages[r.reason]);
      }
      if (!auth.checkSession(readCookie(req, SESSION_COOKIE), Date.now())) return sendLogin(res);
      // رمز را فقط روی خود مک می‌شود گذاشت یا عوض کرد.
      if (url.pathname === "/password") return notFound(res);
    }

    if (req.method === "POST" && url.pathname === "/password") {
      const form = new URLSearchParams(await readBody(req));
      try {
        auth.setPassword(form.get("password") ?? "");
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, await settingsState({ ok: false, text: e.message }));
      }
      res.writeHead(303, { location: "/settings?phone=1#phone" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/market-rate") {
      await readBody(req);
      await refreshMarketRate();
      res.writeHead(303, { location: "/#rates" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/rate") {
      const form = new URLSearchParams(await readBody(req));
      try {
        studio.setRouteRate(form.get("routeId") ?? "", form.get("toman") ?? "");
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, { ...baseState(), rateError: e.message });
      }
      res.writeHead(303, { location: "/" }).end();
      return;
    }

    if (req.method === "POST" && (url.pathname === "/settings" || url.pathname === "/category-margin")) {
      const form = new URLSearchParams(await readBody(req));
      try {
        if (url.pathname === "/settings") {
          const rounding = form.get("saleRounding");
          studio.updateSettings({
            fixedSideCostToman: form.get("fixedSideCostToman") ?? "",
            riskReservePercent: form.get("riskReservePercent") ?? "",
            ...(rounding === null ? {} : { saleRounding: rounding }),
            minProfitToman: form.get("minProfitToman") ?? "",
            discountExtraPercent: form.get("discountExtraPercent") ?? "",
            ...readTiers(form),
          });
        } else {
          studio.setCategoryMargin(form.get("categoryId") ?? "", {
            percent: form.get("percent") ?? "",
            fixedToman: form.get("fixedToman") ?? "",
          });
        }
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, {
          ...(await settingsState()),
          settingsMessage: { ok: false, text: e.message },
        });
      }
      res.writeHead(303, { location: "/settings?saved=1" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/category-weight") {
      const form = new URLSearchParams(await readBody(req));
      try {
        studio.applyWeightSuggestion(form.get("categoryId") ?? "");
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, { ...(await settingsState()), settingsMessage: { ok: false, text: e.message } });
      }
      res.writeHead(303, { location: "/settings?saved=1#settings" }).end();
      return;
    }

    if (req.method === "POST" && (url.pathname === "/quotes" || url.pathname === "/quotes/delete")) {
      const form = new URLSearchParams(await readBody(req));
      const productId = Number(form.get("productId"));
      try {
        if (url.pathname === "/quotes") {
          studio.recordQuote(productId, { amount: form.get("amount") ?? "", shippingFee: form.get("shippingFee") ?? "" });
        } else studio.deleteQuote(Number(form.get("id")));
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, productsState("", "", { error: e.message }));
      }
      res.writeHead(303, { location: url.pathname === "/quotes" ? `/products?quoted=1#p-${productId}` : "/products" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/shop") {
      const form = new URLSearchParams(await readBody(req));
      studio.saveShop({
        pageName: form.get("pageName") ?? "",
        instagram: form.get("instagram") ?? "",
        contact: form.get("contact") ?? "",
        city: form.get("city") ?? "",
      });
      res.writeHead(303, { location: "/settings?saved=1#shop" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/story") {
      return sendPage(res, workbench.story(readDraft(await readBody(req))));
    }

    if (req.method === "GET" && url.pathname === "/story") {
      // بخش «استوری»: بدون کالا، فهرست کالاهای ذخیره‌شده برای انتخاب؛ با ?id استوری همان کالا.
      const id = url.searchParams.get("id");
      const state = workbench.storyOf(id ? Number(id) : undefined);
      return state ? sendPage(res, state) : notFound(res);
    }

    if (req.method === "POST" && url.pathname === "/backup") {
      await backupIfDue(true);
      res.writeHead(303, { location: "/settings#backup" }).end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/products.csv") {
      res.writeHead(200, {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="studio-products-${new Date().toISOString().slice(0, 10)}.csv"`,
      });
      return res.end(productsCsv(studio.listProducts()));
    }

    if (req.method === "POST" && url.pathname === "/products") {
      const result = workbench.save(readDraft(await readBody(req)));
      if (!result.saved) return sendPage(res, result.page);
      res.writeHead(303, { location: "/products?saved=1" }).end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/orders") {
      const customer = url.searchParams.get("customer");
      return sendPage(
        res,
        workbench.orders(url.searchParams.get("saved") ? { notice: "✓ سفارش ثبت شد." } : {}, {
          ...(url.searchParams.get("view") === "customers" ? { view: "customers" as const } : {}),
          ...(customer ? { customer } : {}),
        }),
      );
    }

    // فرم سفارش تازه: از «کالاها» (?product=) یا از صفحه‌ی قیمت‌گذاری (فرم همان پیش‌نویس).
    if (url.pathname === "/orders/new" && (req.method === "GET" || req.method === "POST")) {
      const state =
        req.method === "POST"
          ? workbench.orderForm({ kind: "draft", draft: readDraft(await readBody(req)) })
          : workbench.orderForm({ kind: "product", productId: Number(url.searchParams.get("product")) });
      return state ? sendPage(res, state) : notFound(res);
    }

    if (req.method === "POST" && url.pathname === "/orders") {
      const result = workbench.placeOrder(new URLSearchParams(await readBody(req)));
      if (!result.saved) return sendPage(res, result.page);
      res.writeHead(303, { location: "/orders?saved=1" }).end();
      return;
    }

    if (req.method === "POST" && (url.pathname === "/orders/status" || url.pathname === "/orders/delete" || url.pathname === "/orders/sent" || url.pathname === "/orders/pay")) {
      const form = new URLSearchParams(await readBody(req));
      try {
        if (url.pathname === "/orders/status") studio.setOrderStatus(Number(form.get("id")), form.get("status") ?? "");
        else if (url.pathname === "/orders/delete") studio.deleteOrder(Number(form.get("id")));
        else if (url.pathname === "/orders/pay") studio.recordPayment(Number(form.get("id")), form.get("amount") ?? "");
        else studio.markOrdered(form.getAll("id").map(Number));
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, workbench.orders({ error: e.message }));
      }
      res.writeHead(303, { location: "/orders" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/products/delete") {
      const form = new URLSearchParams(await readBody(req));
      studio.deleteProduct(Number(form.get("id")));
      res.writeHead(303, { location: "/products" }).end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/products") {
      const message = url.searchParams.get("saved") ? "✓ ذخیره شد." : url.searchParams.get("quoted") ? "✓ قیمت واسطه ثبت شد." : undefined;
      return sendPage(res, productsState(url.searchParams.get("q") ?? "", url.searchParams.get("category") ?? "", message ? { message } : {}));
    }

    if (req.method === "POST" && url.pathname === "/results") {
      const draft = readDraft(await readBody(req));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(renderResults({ ...workbench.price(draft), settings: studio.getSettings() }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/settings") {
      const state = await settingsState(
        url.searchParams.get("phone") ? { ok: true, text: "✓ رمز ثبت شد." } : undefined,
      );
      if (url.searchParams.get("saved")) state.settingsMessage = { ok: true, text: "✓ ثبت شد." };
      return sendPage(res, state);
    }

    if (req.method === "GET" && url.pathname === "/iran") {
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
      let html: string;
      if (!q) html = renderIranOffers([], "چیزی برای جست‌وجو ننوشتی.");
      else {
        // برند کالا فقط وقتی به کار می‌رود که هنوز در متن جست‌وجو هست (کاربر ممکن است برند دیگری نوشته باشد).
        const b = (url.searchParams.get("brand") ?? "").trim().slice(0, 60);
        const id = /^https:\/\/www\.trendyol\.com\/[^?#]*-p-(\d+)/.exec(url.searchParams.get("link") ?? "")?.[1] ?? "";
        const search = { query: q, brand: b && brandMatcher(b)(q) ? b : "", trendyolId: id };
        // با source فقط همان سایت جست‌وجو می‌شود و هرچه تا الان رسیده برمی‌گردد (صفحه جواب‌ها را یکی‌یکی نشان می‌دهد).
        const source = url.searchParams.get("source");
        if (source) await iranMarket.searchSource(search, source);
        const { offers, failed, blocked, pending } = source ? iranMarket.snapshot(search) : await iranMarket.searchAll(search);
        res.setHeader("x-iran-pending", String(pending.length));
        html = renderIranOffers(offers, undefined, failed, blocked, pending);
      }
      if (url.searchParams.get("part") !== "1") {
        html = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>قیمت در ایران</title><body style="font-family:sans-serif;max-width:720px;margin:16px auto;padding:0 16px">${html}</body></html>`;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
      return;
    }

    if (req.method === "GET" && url.pathname === "/find") {
      // «پیدا کردن حراج»: استودیو خودش سراغ Trendyol نمی‌رود، فقط به جست‌وجوی همان می‌فرستد.
      const off = Number(url.searchParams.get("minOff") ?? 0);
      const find = {
        brand: url.searchParams.get("brand") ?? "",
        categoryId: url.searchParams.get("categoryId") ?? "",
        gender: url.searchParams.get("gender") ?? "",
        minOff: Number.isInteger(off) && off >= 0 && off <= 90 ? off : 0,
      };
      try {
        const location = saleSearchUrl(find);
        // وقتی افزونه کارت‌های همین جست‌وجو را آورد، فهرست با همین برند، دسته و حداقل آف باز می‌شود.
        lastFind = find;
        res.writeHead(303, { location }).end();
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        sendPage(res, { ...baseState(), find: { ...find, error: e.message } });
      }
      return;
    }

    if (url.pathname !== "/") return notFound(res);

    let state: PageState | undefined;
    if (req.method === "POST") state = workbench.open({ kind: "form", draft: readDraft(await readBody(req)) });
    else if (req.method !== "GET") {
      res.writeHead(405).end();
      return;
    } else if (url.searchParams.has("edit")) state = workbench.open({ kind: "edit", productId: Number(url.searchParams.get("edit")) });
    else if (url.searchParams.has("link") || url.searchParams.has("source")) state = workbench.open({ kind: "extension", params: url.searchParams });
    else state = workbench.open({ kind: "blank" });
    if (!state) return notFound(res);
    sendPage(res, state);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("خطای داخلی");
  }
}).listen(PORT, HOST, () => {
  console.log(`استودیو روشن شد: http://localhost:${PORT}`);
});

/** پله‌های سود فرم تنظیمات؛ اگر فرم پله ندارد، پله‌ها عوض نمی‌شوند. */
function readTiers(form: URLSearchParams): Pick<SettingsInput, "marginTiers"> {
  const upTo = form.getAll("tierUpTo");
  const percent = form.getAll("tierPercent");
  if (percent.length === 0) return {};
  return { marginTiers: percent.map((p, i) => ({ upToToman: upTo[i] ?? "", percent: p })) };
}

function backupState(): PageState["backup"] {
  const last = backups.lastBackupAt();
  return {
    dir: backupDir,
    ...(last ? { lastAt: last.toISOString() } : {}),
    stale: !last || Date.now() - last.getTime() > 2 * 24 * 60 * 60 * 1000,
    ...(backupError ? { error: backupError } : {}),
    ...(restoredFrom ? { restoredFrom: restoredFrom.toISOString() } : {}),
  };
}

/** صفحه‌ی «کالاها» با استعلام‌های واسطه. */
function productsState(query: string, categoryId: string, extra: { message?: string; error?: string } = {}): PageState {
  return {
    ...baseState(),
    page: "products",
    products: { list: studio.listProducts({ query, categoryId }), query, categoryId, quotes: studio.listQuotes(), ...extra },
  };
}

/** صفحه‌ی تنظیمات با بخش «دسترسی از گوشی». */
async function settingsState(phoneMessage?: PhoneAccessView["message"]): Promise<PageState> {
  const url = lanUrl();
  const phone: PhoneAccessView = {
    passwordSet: auth.isPasswordSet(),
    ...(url ? { url, qrSvg: await QRCode.toString(url, { type: "svg", margin: 1 }) } : {}),
    ...(phoneMessage ? { message: phoneMessage } : {}),
  };
  return { ...baseState(), page: "settings", phone, shop: studio.getShop(), weightSuggestions: studio.weightSuggestions() };
}

/** آدرس مک روی وای‌فای خانه، مثل http://192.168.1.5:4173 */
function lanUrl(): string | undefined {
  const all = Object.entries(networkInterfaces());
  // اول en0 (وای‌فای مک)، بعد بقیه.
  all.sort(([a], [b]) => Number(b === "en0") - Number(a === "en0"));
  for (const [, list] of all) {
    const v4 = list?.find((i) => i.family === "IPv4" && !i.internal && isLocalNetwork(i.address));
    if (v4) return `http://${v4.address}:${PORT}`;
  }
  return undefined;
}

function readCookie(req: import("node:http").IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

function sendLogin(res: import("node:http").ServerResponse, message?: string) {
  sendPage(res, {
    ...baseState(),
    page: "login",
    login: { noPassword: !auth.isPasswordSet(), ...(message ? { message } : {}) },
  });
}

function sendPage(res: import("node:http").ServerResponse, state: PageState) {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(renderPage(state));
}

function notFound(res: import("node:http").ServerResponse) {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("پیدا نشد");
}

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      body += chunk;
      if (body.length > 600_000) req.destroy(new Error("درخواست خیلی بزرگ است"));
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

/** فهرست کالاها برای Excel: CSV با BOM تا Excel فارسی را درست باز کند. */
function productsCsv(products: ReturnType<typeof studio.listProducts>): string {
  const cell = (v: unknown) => {
    const t = v === null || v === undefined ? "" : String(v);
    // جلوی فرمول شدن متن در Excel (=، +، -، @) گرفته می‌شود.
    const safe = /^[=+\-@]/.test(t) ? `'${t}` : t;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const header = [
    "تاریخ ذخیره", "اسم کالا", "دسته", "یادداشت", "سایز پرفروش", "لینک", "قیمت (لیر)", "قیمت قبل از تخفیف (لیر)",
    "روش خرید", "نرخ ذخیره", "قیمت تمام‌شده‌ی ذخیره", "قیمت فروش ذخیره", "سود ذخیره", "قیمت فروش امروز",
  ];
  const names = new Map(studio.listCategories().map((c) => [c.id, c.name]));
  const rows = products.flatMap((p) =>
    p.saved.map((s) => {
      const today = p.today.find((t) => t.routeId === s.routeId);
      return [
        p.savedAt.slice(0, 10), p.title, names.get(p.categoryId) ?? p.categoryId, p.note, p.bestSizes, p.link, p.input.sourcePrice, p.input.originalPrice ?? "",
        s.routeName, s.routeRate, s.landedCost, s.salePrice, s.profit, today?.salePrice ?? "",
      ];
    }),
  );
  return "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** بدنه‌ی خام درخواست (عکس)، تا ۶ مگابایت. */
async function readBytes(req: import("node:http").IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 6 * 1024 * 1024) return Buffer.alloc(0);
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}
