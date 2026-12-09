import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createStudio, type SettingsInput } from "../core/studio.ts";
import { createSqliteStore } from "../core/sqlite-store.ts";
import { UserError } from "../core/errors.ts";
import { renderPage, renderResults, type FormValues, type PageState } from "./page.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dataDir = process.env.STUDIO_DATA_DIR ?? join(root, "data");
mkdirSync(dataDir, { recursive: true });

const studio = createStudio({
  store: createSqliteStore(join(dataDir, "studio.sqlite")),
  clock: () => new Date(),
});

const fontsDir = join(
  dirname(createRequire(import.meta.url).resolve("vazirmatn/package.json")),
  "fonts/webfonts",
);
const FONTS = new Set(["Vazirmatn-Regular.woff2", "Vazirmatn-Bold.woff2"]);

// ticket ۱۰ سرور را با رمز روی شبکه‌ی خانه باز می‌کند؛ تا آن موقع فقط روی خود مک.
const HOST = "127.0.0.1";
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
  originalPrice: "",
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET" && url.pathname.startsWith("/fonts/")) {
      const name = url.pathname.slice("/fonts/".length);
      if (!FONTS.has(name)) return notFound(res);
      res.writeHead(200, { "content-type": "font/woff2", "cache-control": "max-age=31536000" });
      return res.end(readFileSync(join(fontsDir, name)));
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
          ...baseState(),
          page: "settings",
          settingsMessage: { ok: false, text: e.message },
        });
      }
      res.writeHead(303, { location: "/settings?saved=1" }).end();
      return;
    }

    if (req.method === "POST" && url.pathname === "/results") {
      const values = readPriceForm(await readBody(req));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(renderResults({ ...priceForm(values), settings: studio.getSettings() }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/settings") {
      const state: PageState = { ...baseState(), page: "settings" };
      if (url.searchParams.get("saved")) state.settingsMessage = { ok: true, text: "✓ ثبت شد." };
      return sendPage(res, state);
    }

    if (url.pathname !== "/") return notFound(res);

    const state: PageState = baseState();

    if (req.method === "POST") {
      state.values = readPriceForm(await readBody(req));
      Object.assign(state, priceForm(state.values));
    } else if (req.method === "GET" && url.searchParams.has("link")) {
      // افزونه‌ی Chrome استودیو را با مقدارهای خوانده‌شده از صفحه‌ی Trendyol باز می‌کند.
      state.values = readPriceForm(url.search.slice(1));
      const note = url.searchParams.get("note");
      if (note) state.note = note;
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
    originalPrice: form.get("originalPrice") ?? "",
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

function baseState(): PageState {
  return {
    categories: studio.listCategories(),
    settings: studio.getSettings(),
    rates: studio
      .routeRateStatus()
      .map((s) => ({ ...s, history: studio.routeRateHistory(s.routeId) })),
    values: { ...emptyValues },
  };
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
      if (body.length > 100_000) req.destroy(new Error("درخواست خیلی بزرگ است"));
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}
