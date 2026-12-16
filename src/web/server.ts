import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { createBackups, restoreIfMissing } from "../core/backup.ts";
import { listingPreset, parseSimilarCards, saleSearchUrl, type SaleFind } from "../core/similar.ts";
import { bestSizes, parseProductFacts, productInsights } from "../core/insights.ts";
import { buildStory } from "../core/story.ts";
import { createImageStore } from "../core/images.ts";
import { fetchMarketRate } from "../core/market-rate.ts";
import { brandMatcher, searchIran, type IranOffer } from "../core/iran-market.ts";
import { createRequire } from "node:module";
import { createStudio, type PriceInput, type SettingsInput } from "../core/studio.ts";
import { createSqliteStore, SCHEMA_VERSION } from "../core/sqlite-store.ts";
import { UserError } from "../core/errors.ts";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import { renderIranOffers, renderPage, renderResults, type FormValues, type PageState, type PhoneAccessView } from "./page.ts";
import { createAuth, isAllowedRequest, isLocalNetwork, isLoopback, SESSION_COOKIE, SESSION_DAYS } from "./auth.ts";

// پایگاه داده‌ی اصلی بیرون از iCloud است (همگام‌سازی فایلِ در حال نوشتن خرابش می‌کند)؛
// فقط پشتیبان‌ها به iCloud Drive می‌روند.
const dataDir = process.env.STUDIO_DATA_DIR ?? join(homedir(), "Library/Application Support/studio");
mkdirSync(dataDir, { recursive: true });
const dbPath = join(dataDir, "studio.sqlite");
const images = createImageStore(join(dataDir, "images"));
/** آخرین فرم «پیدا کردن حراج» (برای فیلتر اول فهرستی که افزونه می‌آورد). */
let lastFind: SaleFind | undefined;
const iCloudDir = join(homedir(), "Library/Mobile Documents/com~apple~CloudDocs");
const backupDir =
  process.env.STUDIO_BACKUP_DIR ?? (existsSync(iCloudDir) ? join(iCloudDir, "Studio Backups") : join(dataDir, "backups"));

const restoredFrom = restoreIfMissing(dbPath, backupDir);
const backups = createBackups({ dbPath, backupDir, clock: () => new Date() });
let backupError: string | undefined;
async function backupIfDue(force = false) {
  if (!existsSync(dbPath) || (!force && !backups.isDue())) return;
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

// جست‌وجوهای فروشگاه‌های ایران تا نیم ساعت نگه داشته می‌شوند تا هر بار باز کردن زبانه درخواست تازه نفرستد.
type IranResult = { offers: IranOffer[]; failed: string[]; blocked: string[] };
const iranCache = new Map<string, { at: number; result: IranResult }>();
async function iranOffers(query: string, brand: string, trendyolId: string): Promise<IranResult> {
  const key = `${query}\n${brand}\n${trendyolId}`;
  const hit = iranCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.result;
  const result = await searchIran({ query, brand, trendyolId });
  // اگر سایتی جواب نداد، نگه داشته نمی‌شود تا بار بعد دوباره امتحان شود.
  if (!result.failed.length && !result.blocked.length) iranCache.set(key, { at: Date.now(), result });
  if (iranCache.size > 100) iranCache.delete(iranCache.keys().next().value!);
  return result;
}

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

const emptyValues: FormValues = {
  link: "",
  sourcePrice: "",
  categoryId: "shoes",
  weightKg: "",
  volumeMl: "",
  marginPercent: "",
  marginFixedToman: "",
  discounted: false,
  flash: false,
  originalPrice: "",
  title: "",
  note: "",
  productId: "",
  similar: "",
  source: "",
  facts: "",
  brand: "",
  bestSizes: "",
  images: "",
};

// آدرسی که افزونه با کالاهای یک صفحه (تا ۱۵۰ کارت) می‌سازد از سقف پیش‌فرض ۱۶ کیلوبایت بلندتر می‌شود.
createServer({ maxHeaderSize: 256 * 1024 }, async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const addr = req.socket.remoteAddress;
    if (!isLocalNetwork(addr)) {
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
      })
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

    if (!isLoopback(addr)) {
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
      return sendPage(res, storyState(readPriceForm(await readBody(req))));
    }

    if (req.method === "GET" && url.pathname === "/story") {
      // بخش «استوری»: بدون کالا، فهرست کالاهای ذخیره‌شده برای انتخاب؛ با ?id استوری همان کالا.
      const id = url.searchParams.get("id");
      if (!id) return sendPage(res, { ...baseState(), page: "story", storyPick: studio.listProducts() });
      const product = studio.getProduct(Number(id));
      if (!product) return notFound(res);
      return sendPage(res, storyState(valuesOf(product)));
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
      const values = readPriceForm(await readBody(req));
      const product = toProductInput(values);
      try {
        if (values.productId) studio.updateProduct(Number(values.productId), product);
        else studio.saveProduct(product);
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        return sendPage(res, { ...baseState(), values, error: e.message });
      }
      res.writeHead(303, { location: "/products?saved=1" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/products/delete") {
      const form = new URLSearchParams(await readBody(req));
      studio.deleteProduct(Number(form.get("id")));
      res.writeHead(303, { location: "/products" }).end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/products") {
      const query = url.searchParams.get("q") ?? "";
      const categoryId = url.searchParams.get("category") ?? "";
      return sendPage(res, {
        ...baseState(),
        page: "products",
        products: {
          list: studio.listProducts({ query, categoryId }),
          query,
          categoryId,
          ...(url.searchParams.get("saved") ? { message: "✓ ذخیره شد." } : {}),
        },
      });
    }

    if (req.method === "POST" && url.pathname === "/results") {
      const values = readPriceForm(await readBody(req));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(renderResults({ ...priceForm(values), settings: studio.getSettings() }));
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
        const { offers, failed, blocked } = await iranOffers(q, b && brandMatcher(b)(q) ? b : "", id);
        html = renderIranOffers(offers, undefined, failed, blocked);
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

    const state: PageState = baseState();
    // سابقه‌ی قیمت همین کالا (روزهای قبل)، برای «تخفیف واقعی یا ظاهری».
    let priceHistory: { daysAgo: number; price: number }[] | undefined;

    if (req.method === "POST") {
      state.values = readPriceForm(await readBody(req));
      Object.assign(state, priceForm(state.values));
    } else if (req.method === "GET" && url.searchParams.has("edit")) {
      // باز کردن کالای ذخیره‌شده برای دیدن یا ویرایش؛ حساب با نرخ امروز.
      const product = studio.getProduct(Number(url.searchParams.get("edit")));
      if (!product) return notFound(res);
      state.values = valuesOf(product);
      Object.assign(state, priceForm(state.values));
    } else if (req.method === "GET" && (url.searchParams.has("link") || url.searchParams.has("source"))) {
      // افزونه‌ی Chrome استودیو را با مقدارهای خوانده‌شده از صفحه‌ی Trendyol باز می‌کند.
      state.values = readPriceForm(url.search.slice(1));
      // «note» آدرس پیام افزونه است، نه یادداشت کالا؛ نباید با کالا ذخیره شود.
      state.values.note = "";
      if (!state.values.bestSizes && state.values.facts) state.values.bestSizes = bestSizes(parseProductFacts(state.values.facts));
      const note = url.searchParams.get("note");
      if (note) state.note = note;
      // فقط قیمتی که افزونه از خود صفحه خوانده ثبت می‌شود، نه عددی که کاربر تایپ کرده.
      if (state.values.link && state.values.sourcePrice) {
        priceHistory = studio.priceHistory(state.values.link);
        studio.notePrice(state.values.link, state.values.sourcePrice);
      }
      // اگر همین کالا قبلاً ذخیره شده، عکس‌ها و نشانه‌هایش تازه می‌شوند (برای استوری از «کالاها»).
      if (state.values.link) {
        studio.refreshExtra(state.values.link, { brand: state.values.brand, images: state.values.images, facts: state.values.facts });
      }
      // بدون دسته‌ی حدس‌زده، حساب نمی‌شود تا قیمت اشتباهِ مطمئن‌نما نشان داده نشود.
      if (state.values.sourcePrice && state.values.categoryId) {
        Object.assign(state, priceForm(state.values));
      } else if (!state.values.categoryId) {
        state.values.categoryId = "";
      }
    } else if (req.method !== "GET") {
      res.writeHead(405).end();
      return;
    }

    if (state.values.similar) state.similar = studio.compareSimilar(parseSimilarCards(state.values.similar));
    // افزونه روی صفحه‌ی جست‌وجو یا حراج (نه صفحه‌ی کالا) فقط کارت‌ها را می‌فرستد.
    if (state.values.source) state.listing = listingPreset(state.values.source, lastFind);
    // نظر استودیو درباره‌ی کالا: فروشنده، تقاضا، سایز و برند مشابه ارزان‌تر.
    if (state.values.facts || state.similar?.length || priceHistory?.length) {
      const route = state.routes?.find((r) => r.sale) ?? state.routes?.[0];
      const insights = productInsights(parseProductFacts(state.values.facts || "{}"), {
        brand: state.values.brand,
        categoryId: state.values.categoryId,
        salePrice: route?.sale?.salePrice ?? null,
        similar: state.similar,
        ...(priceHistory ? { priceHistory } : {}),
        ...liraValue("sourcePrice", state.values.sourcePrice),
        ...liraValue("originalPrice", state.values.originalPrice),
      });
      if (insights.length) state.insights = insights;
    }
    sendPage(res, state);
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("خطای داخلی");
  }
}).listen(PORT, HOST, () => {
  console.log(`استودیو روشن شد: http://localhost:${PORT}`);
});

function readPriceForm(body: string): FormValues {
  const form = new URLSearchParams(body);
  return {
    link: form.get("link") ?? "",
    sourcePrice: form.get("sourcePrice") ?? "",
    categoryId: form.get("categoryId") ?? "",
    weightKg: form.get("weightKg") ?? "",
    volumeMl: form.get("volumeMl") ?? "",
    marginPercent: form.get("marginPercent") ?? "",
    marginFixedToman: form.get("marginFixedToman") ?? "",
    discounted: form.get("discounted") === "on",
    flash: form.get("flash") === "1",
    originalPrice: form.get("originalPrice") ?? "",
    title: form.get("title") ?? "",
    note: form.get("note") ?? "",
    productId: form.get("productId") ?? "",
    similar: form.get("similar") ?? "",
    source: form.get("source") ?? "",
    facts: form.get("facts") ?? "",
    brand: form.get("brand") ?? "",
    bestSizes: form.get("bestSizes") ?? "",
    images: form.get("images") ?? form.get("image") ?? "",
  };
}

/** پله‌های سود فرم تنظیمات؛ اگر فرم پله ندارد، پله‌ها عوض نمی‌شوند. */
function readTiers(form: URLSearchParams): Pick<SettingsInput, "marginTiers"> {
  const upTo = form.getAll("tierUpTo");
  const percent = form.getAll("tierPercent");
  if (percent.length === 0) return {};
  return { marginTiers: percent.map((p, i) => ({ upToToman: upTo[i] ?? "", percent: p })) };
}

/** فرم قیمت‌گذاری را حساب می‌کند؛ خطای ورودی کاربر به پیام تبدیل می‌شود. */
function priceForm(values: FormValues): Pick<PageState, "routes" | "error"> {
  try {
    return { routes: studio.priceProduct(values).routes };
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    return { error: e.message };
  }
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

function baseState(): PageState {
  return {
    backup: backupState(),
    categories: studio.listCategories(),
    settings: studio.getSettings(),
    rates: studio
      .routeRateStatus()
      .map((s) => ({ ...s, history: studio.routeRateHistory(s.routeId) })),
    ...(marketError ? { marketError } : {}),
    values: { ...emptyValues },
  };
}

/** فقط فیلدهای قیمت‌گذاری، بدون فیلدهای خالی؛ همان چیزی که با کالا ذخیره می‌شود. */
/** فرم قیمت‌گذاری از روی کالای ذخیره‌شده (برای ویرایش و ساخت استوری). */
function valuesOf(product: NonNullable<ReturnType<typeof studio.getProduct>>): FormValues {
  return {
    ...emptyValues,
    ...Object.fromEntries(Object.entries(product.input).map(([k, v]) => [k, v])),
    link: product.link,
    title: product.title,
    note: product.note,
    bestSizes: product.bestSizes,
    brand: product.extra.brand ?? "",
    images: product.extra.images ?? "",
    facts: product.extra.facts ?? "",
    productId: String(product.id),
  };
}

/** صفحه‌ی ساخت استوری برای یک کالا؛ بدون قیمت فروش، به قیمت‌گذاری با پیام برمی‌گردد. */
function storyState(values: FormValues): PageState {
  const priced = priceForm(values);
  const route = priced.routes?.find((r) => r.sale);
  if (!route?.sale) {
    return { ...baseState(), values, ...priced, error: priced.error ?? "برای استوری اول قیمت فروش لازم است (کرایه‌ی این کالا استعلامی است)." };
  }
  const facts = parseProductFacts(values.facts || "{}");
  // خط خورده فقط برای تخفیف واقعی: نظر استودیو «واقعی» است، یا سابقه ندارد و خودت تیک «تخفیف خورده» زده‌ای.
  const discount = productInsights(facts, {
    priceHistory: values.link ? studio.priceHistory(values.link) : [],
    ...liraValue("sourcePrice", values.sourcePrice),
    ...liraValue("originalPrice", values.originalPrice),
  }).find((x) => x.topic === "discount");
  const real = !!route.beforeDiscount && !!discount && (discount.tone === "good" || (discount.tone === "info" && values.discounted));
  const story = buildStory({
    brand: values.brand,
    title: values.title,
    categoryName: studio.listCategories().find((c) => c.id === values.categoryId)?.name,
    salePrice: route.sale.salePrice,
    ...(real ? { before: route.beforeDiscount! } : {}),
    facts,
    images: values.images.split(/\s+/).filter(Boolean),
    shop: studio.getShop(),
  });
  return { ...baseState(), page: "story", story };
}

function toProductInput(v: FormValues) {
  const input: PriceInput = { sourcePrice: v.sourcePrice, categoryId: v.categoryId };
  if (v.weightKg) input.weightKg = v.weightKg;
  if (v.volumeMl) input.volumeMl = v.volumeMl;
  if (v.marginPercent) input.marginPercent = v.marginPercent;
  if (v.marginFixedToman) input.marginFixedToman = v.marginFixedToman;
  if (v.discounted) input.discounted = true;
  if (v.flash) input.flash = true;
  if (v.originalPrice) input.originalPrice = v.originalPrice;
  return {
    input,
    title: v.title,
    link: v.link,
    note: v.note,
    bestSizes: v.bestSizes,
    extra: { brand: v.brand, images: v.images, facts: v.facts },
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
  return { ...baseState(), page: "settings", phone, shop: studio.getShop() };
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

/** قیمت لیر فرم به عدد؛ اگر خالی یا خراب است، هیچ. */
function liraValue<K extends string>(key: K, raw: string | undefined): Partial<Record<K, number>> {
  const n = Number((raw ?? "").trim());
  return Number.isFinite(n) && n > 0 ? ({ [key]: n } as Record<K, number>) : {};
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
