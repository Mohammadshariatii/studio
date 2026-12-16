// قیمت همین کالا در فروشگاه‌های ایرانی، از جست‌وجوی ترب (torob.com، که قیمت صدها فروشگاه و دیجی‌کالا را جمع می‌کند).
// فقط وقتی کاربر دکمه را می‌زند یک جست‌وجو فرستاده می‌شود.

export const TOROB_SEARCH = "https://api.torob.com/v4/base-product/search/";

/** کلمه‌های عمومی ترکی و انگلیسی که کد مدل نیستند، حتی اگر با حروف بزرگ نوشته شوند. */
const GENERIC = new Set(
  "ERKEK KADIN KADİN UNISEX ÇOCUK COCUK SPOR SNEAKER BASIC SLIM FIT REGULAR OVERSIZE YENİ YENI NEW ORIGINAL".split(" "),
);

function upper(s: string): string {
  return s.replace(/i/g, "İ").toLocaleUpperCase("tr").replace(/İ/g, "I");
}

/** کد مدل: کلمه‌ی عدددار، یا تمام حروف بزرگ و حداقل سه حرف (مثل BELO، 5PR، 2310). */
function modelWords(text: string, brand: string): string[] {
  const brandWords = new Set(brand.split(/\s+/).filter(Boolean).map(upper));
  return text
    .split(/\s+/)
    .filter((w) => /\d/.test(w) || /^[A-ZÇĞİÖŞÜ]{3,}$/.test(w))
    .filter((w) => !GENERIC.has(upper(w)) && !brandWords.has(upper(w)));
}

/**
 * اسم فارسی برندهای رایج Trendyol، همان‌طور که فروشگاه‌های ایرانی می‌نویسند.
 * کلید: حروف لاتین برند بدون فاصله و نقطه (و بی «ASSN»). اولین اسم در جست‌وجو به کار می‌رود.
 */
const BRAND_ALIASES: Record<string, string[]> = {
  USPOLO: ["یو اس پولو", "یواس پولو"],
  STRADIVARIUS: ["استرادیواریوس", "استرادیوریوس"],
  PIERRECARDIN: ["پیر کاردین"],
  TOMMYHILFIGER: ["تامی هیلفیگر"],
  LACOSTE: ["لاکوست", "لاگوست", "لاکست"],
  CALVINKLEIN: ["کالوین کلاین", "کلوین کلاین"],
  NIKE: ["نایکی", "نایک"],
  ADIDAS: ["آدیداس", "ادیداس"],
  PUMA: ["پوما"],
  SKECHERS: ["اسکچرز"],
  COLUMBIA: ["کلمبیا"],
  MAVI: ["ماوی"],
  LCWAIKIKI: ["ال سی وایکیکی", "السی وایکیکی"],
  DEFACTO: ["دفکتو", "دیفکتو"],
  KOTON: ["کوتون"],
  TUDORS: ["تودورز", "تودرز"],
  HUMMEL: ["هومل"],
  KINETIX: ["کینتیکس"],
  LUMBERJACK: ["لامبرجک"],
  JACKJONES: ["جک اند جونز"],
  MANGO: ["مانگو"],
  ZARA: ["زارا"],
  BERSHKA: ["برشکا"],
  PULLBEAR: ["پول اند بر"],
  NAUTICA: ["ناتیکا"],
  GUESS: ["گس"],
  MICHAELKORS: ["مایکل کورس"],
  LEVIS: ["لیوایز"],
  VANS: ["ونس"],
  CONVERSE: ["کانورس"],
  NEWBALANCE: ["نیوبالانس", "نیو بالانس"],
  REEBOK: ["ریباک"],
  UNDERARMOUR: ["آندر آرمور"],
  THENORTHFACE: ["نورث فیس"],
  ALTINYILDIZCLASSICS: ["آلتین ییلدیز"],
  AVVA: ["آوا"],
  PENTI: ["پنتی"],
  NETWORK: ["نتورک"],
  DAMAT: ["دامات"],
  BOSS: ["باس"],
  HUGOBOSS: ["هوگو باس"],
};

const LATIN_DROP = new Set(["ASSN", "TR", "CO"]);

/** فقط حروف و رقم، بی فاصله و نقطه و نیم‌فاصله؛ ی و ک عربی یکی می‌شوند. */
function compact(s: string): string {
  return upper(s.replace(/ي/g, "ی").replace(/ك/g, "ک")).replace(/[^\p{L}\p{N}]/gu, "");
}

function latinKey(brand: string): string {
  return compact(
    brand
      .split(/\s+/)
      .filter((w) => !LATIN_DROP.has(compact(w)))
      .join(" "),
  );
}

/** آیا متنِ اسم کالا همین برند را دارد؟ (لاتین یا اسم فارسی رایجش) */
export function brandMatcher(brand: string, loose = false): (text: string) => boolean {
  const key = latinKey(brand);
  if (!key) return () => false;
  const aliases = (BRAND_ALIASES[key] ?? []).map(compact);
  const words = brand.split(/\s+/).filter((w) => !LATIN_DROP.has(compact(w)) && compact(w));
  // برند یک‌کلمه‌ای فقط وقتی کلمه‌ی کامل است حساب می‌شود (Kip در Skipper نه).
  const single = words.length === 1 && !loose ? new RegExp(`(^|[^\\p{L}])${key}([^\\p{L}]|$)`, "u") : null;
  return (text) => {
    const c = compact(text);
    if (aliases.some((a) => c.includes(a))) return true;
    return single ? single.test(upper(text)) : c.includes(key);
  };
}

/** برندِ شناخته‌شده‌ای که در متن جست‌وجو آمده (لاتین یا فارسی). */
function brandInQuery(query: string): string | undefined {
  const c = compact(query);
  for (const [key, aliases] of Object.entries(BRAND_ALIASES)) {
    if (c.includes(key) || aliases.some((a) => c.includes(compact(a)))) return key;
  }
  return undefined;
}

/** نوع کالا در اسم ترکی/انگلیسی Trendyol، به فارسیِ فروشگاه‌های ایرانی. ترتیب مهم است (اولی که پیدا شود). */
const KIND_WORDS: [RegExp, string][] = [
  [/SWEAT/, "سویشرت"],
  [/HIRKA|CARDIGAN/, "ژاکت"],
  [/KAZAK|SÜVETER|SVETER|TRIKO|TRİKO/, "بافت"],
  [/KABAN|PALTO/, "پالتو"],
  [/MONT|PARKA|ŞIŞME|SISME|PUFFER/, "کاپشن"],
  [/CEKET|CEKET|BLAZER/, "کت"],
  [/YELEK/, "جلیقه"],
  [/GÖMLEK|GOMLEK/, "پیراهن"],
  [/POLO\s*YAKA|POLO\s*T/, "پولوشرت"],
  [/TIŞÖRT|TİŞÖRT|TISORT|T-SHIRT|TSHIRT/, "تیشرت"],
  [/EŞOFMAN|ESOFMAN|JOGGER/, "گرمکن"],
  [/ŞORT|SORT\b|BERMUDA/, "شلوارک"],
  [/JEAN|DENIM/, "شلوار جین"],
  [/PANTOLON|CHINO/, "شلوار"],
  [/ELBISE|ELBİSE/, "پیراهن زنانه"],
  [/ETEK/, "دامن"],
  [/BOT\b|BOOT|ÇIZME|CIZME/, "بوت"],
  [/SANDALET/, "صندل"],
  [/TERLIK|TERLİK/, "دمپایی"],
  [/SNEAKER|AYAKKABI|SPOR AYAKKABI/, "کفش"],
  [/CÜZDAN|CUZDAN|WALLET/, "کیف پول"],
  [/ÇANTA|CANTA|BAG/, "کیف"],
  [/KEMER|BELT/, "کمربند"],
  [/ŞAPKA|SAPKA|BERE|CAP\b/, "کلاه"],
  [/SAAT|WATCH/, "ساعت"],
  [/PARFÜM|PARFUM|EDT|EDP/, "عطر"],
];

/** نوع کالا به فارسی: از اسم Trendyol، وگرنه کلمه‌ی اول اسم دسته. */
function kindWord(title: string, categoryName: string): string {
  const t = upper(title);
  for (const [re, fa] of KIND_WORDS) if (re.test(t)) return fa;
  return categoryName.trim().split(/\s+/)[0] ?? "";
}

/**
 * متن پیش‌فرض جست‌وجو: برند + کد مدل؛ اگر کدی نیست، برند + نوع کالا به فارسی.
 * برند لاتین می‌ماند: ترب با آن هم کالاهای فارسی‌نام را بهتر پیدا می‌کند.
 */
export function iranQuery(p: { brand: string; title: string; categoryName: string }): string {
  const brand = p.brand.trim();
  let title = p.title.trim();
  if (brand && upper(title).startsWith(upper(brand))) title = title.slice(brand.length).trim();
  const model = modelWords(title, brand);
  if (!brand) return model.length ? model.join(" ") : title;
  if (model.length) return [brand, ...model].join(" ");
  return [brand, kindWord(title, p.categoryName)].filter(Boolean).join(" ");
}

export interface IranOffer {
  name: string;
  /** فروشگاه یا سایت، مثل «ایران تامی» یا «شیک‌پوش». */
  shop: string;
  /** سایتی که جست‌وجو در آن انجام شد. */
  source: string;
  price: number;
  link: string;
  image: string;
  /** همه‌ی کلمه‌های مدلِ جست‌وجو در اسمش هست (یا خودِ همین کالاست). */
  sameModel: boolean;
  /** اسم برند (لاتین یا فارسی) در اسمش هست. */
  sameBrand: boolean;
  /** کلمه‌های فارسی جست‌وجو (نوع کالا، مثل «سویشرت») در اسمش هست؛ اگر جست‌وجو کلمه‌ی فارسی ندارد، true. */
  sameKind: boolean;
  /** خودِ همین کالای Trendyol است (ترکیه‌کالا شماره‌ی کالای Trendyol را نگه می‌دارد). */
  exact: boolean;
}

/** یک کالا همان‌طور که از سایت خوانده شد، پیش از سنجیدن با جست‌وجو. */
interface RawOffer {
  name: string;
  /** متن دیگری که برند یا مدل ممکن است در آن باشد (مثل اسم لاتین). */
  extra?: string;
  shop: string;
  price: number;
  link: string;
  image: string;
  exact?: boolean;
}

/** برند، مدل و نوع کالا را در هر نتیجه می‌سنجد؛ کالای بی‌قیمت کنار می‌رود. */
function judge(raw: RawOffer[], source: string, query: string, brand: string): IranOffer[] {
  // برندی که از متن جست‌وجو پیدا شده کلید فشرده است (USPOLO)؛ پس بی‌شرط کلمه‌ی کامل.
  const isBrand = brand ? brandMatcher(brand) : brandMatcher(brandInQuery(query) ?? "", true);
  const brandWords = new Set((brand ? brand.split(/\s+/) : []).map(upper));
  const model = modelWords(query, "").map(upper).filter((w) => !brandWords.has(w));
  const aliasWords = new Set(Object.values(BRAND_ALIASES).flat().flatMap((a) => a.split(" ")).map(compact));
  const kind = query
    .split(/\s+/)
    .filter((w) => /[؀-ۿ]/.test(w) && !aliasWords.has(compact(w)))
    .map(compact);
  return raw
    .filter((r) => r.name && Number.isFinite(r.price) && r.price > 0)
    .map((r) => {
      const text = `${r.name} ${r.extra ?? ""}`;
      const exact = r.exact === true;
      return {
        name: r.name,
        shop: r.shop,
        source,
        price: Math.round(r.price),
        link: r.link,
        image: r.image.startsWith("https://") ? r.image : "",
        sameModel: exact || (model.length > 0 && model.every((w) => upper(text).includes(w))),
        sameBrand: exact || isBrand(text),
        sameKind: exact || kind.every((w) => compact(r.name).includes(w)),
        exact,
      };
    });
}

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * نتیجه‌ی جست‌وجوی ترب؛ تبلیغ و کالای بی‌قیمت کنار می‌روند.
 * brand: برند کالای Trendyol؛ اگر نیامده، از برندهای شناخته‌شده‌ی متن جست‌وجو.
 */
export function parseTorob(json: unknown, query: string, brand = ""): IranOffer[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const raw = (results as Rec[])
    .filter((r) => r.is_adv !== true)
    .map((r) => {
      const path = str(r.web_client_absolute_url);
      return {
        name: str(r.name1).trim(),
        extra: str(r.name2),
        shop: str(r.shop_text).replace(/^در\s+/, "").trim(),
        price: Number(r.price),
        link: path.startsWith("/") ? `https://torob.com${path}` : "https://torob.com/",
        image: str(r.image_url),
      };
    });
  return judge(raw, "ترب", query, brand);
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function unescapeHtml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#"
      ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : (ENTITY[e.toLowerCase()] ?? m),
  );
}

/** «۱,۵۸۰,۰۰۰» → 1580000؛ اگر عدد نیست، NaN. */
function faNumber(s: string): number {
  const d = s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[,٬\s]/g, "");
  return /^\d+$/.test(d) ? Number(d) : NaN;
}

/** صفحه‌ی جست‌وجوی ایمالز (قیمت تومان). */
export function parseEmalls(html: string, query: string, brand = ""): IranOffer[] {
  const raw = html
    .split('class="product-block-parent')
    .slice(1)
    .map((block) => {
      const a = /class="prd-name"\s+href="([^"]*)"[^>]*>([^<]*)</.exec(block);
      const price = /class="prd-price"><span>([^<]*)</.exec(block);
      const img = /<img[^>]+src="([^"]+)"/.exec(block);
      const href = unescapeHtml(a?.[1] ?? "");
      return {
        name: unescapeHtml(a?.[2] ?? "").trim(),
        shop: "ایمالز",
        price: faNumber(unescapeHtml(price?.[1] ?? "")),
        link: href.startsWith("/") ? `https://emalls.ir${href}` : "https://emalls.ir/",
        image: unescapeHtml(img?.[1] ?? ""),
      };
    });
  return judge(raw, "ایمالز", query, brand);
}

/** جواب JSON جست‌وجوی شیک‌پوش (قیمت تومان). */
export function parseShikpoush(json: unknown, query: string, brand = ""): IranOffer[] {
  const products = (json as { products?: unknown })?.products;
  if (!Array.isArray(products)) return [];
  const raw = (products as Rec[]).map((p) => {
    const url = str(p.url);
    return {
      name: str(p.name).trim(),
      shop: "شیک‌پوش",
      price: Number(p.price_amount),
      link: url.startsWith("https://shikpoush.com/") ? url : "https://shikpoush.com/",
      image: str(((p.cover as Rec | undefined)?.small as Rec | undefined)?.url),
    };
  });
  return judge(raw, "شیک‌پوش", query, brand);
}

/** جواب JSON جست‌وجوی ترکیه‌کالا (قیمت تومان، تا تحویل در ایران). */
export function parseTurkeykala(json: unknown, query: string, brand = "", trendyolId = ""): IranOffer[] {
  const list = ((json as { data?: { data?: unknown } })?.data)?.data;
  if (!Array.isArray(list)) return [];
  const raw = (list as Rec[]).map((p) => {
    const name = p.name as Rec | undefined;
    const images = Array.isArray(p.images) ? (p.images as Rec[]) : [];
    return {
      name: str(name?.fa).trim(),
      extra: `${str(name?.en)} ${str(name?.tr)}`,
      shop: "ترکیه‌کالا",
      price: Number(p.price),
      link: `https://turkeykala.com/products/${str(p.slug)}`,
      image: str(images[0]?.url),
      exact: trendyolId !== "" && str(p.sku) === `SCR-1-${trendyolId}`,
    };
  });
  return judge(raw, "ترکیه‌کالا", query, brand);
}

/** ارزان‌ترین، قیمت وسط و سود تو اگر به قیمت ارزان‌ترین بفروشی (تومان). */
export function summarize(prices: number[], landedCost: number) {
  if (!prices.length) return undefined;
  const sorted = [...prices].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
  return {
    count: sorted.length,
    lowest: sorted[0]!,
    median,
    profitAtLowest: sorted[0]! - landedCost,
    profitAtMedian: median - landedCost,
  };
}

/** همان جست‌وجو با اسم فارسی برند (اگر برند را می‌شناسیم)؛ بعضی سایت‌ها فقط فارسی پیدا می‌کنند. */
function persianVariant(query: string, brand: string): string | undefined {
  const key = brand ? latinKey(brand) : brandInQuery(query);
  const fa = key ? BRAND_ALIASES[key]?.[0] : undefined;
  if (!fa || !brand) return undefined;
  const i = upper(query).indexOf(upper(brand));
  return i < 0 ? undefined : `${query.slice(0, i)}${fa}${query.slice(i + brand.length)}`.trim();
}

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";

async function getText(fetchFn: typeof fetch, url: string, headers: Record<string, string> = {}): Promise<string> {
  const res = await fetchFn(url, { headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.text();
}
const getJson = async (fetchFn: typeof fetch, url: string, headers: Record<string, string> = {}) =>
  JSON.parse(await getText(fetchFn, url, { accept: "application/json", ...headers })) as unknown;

export interface IranSearch {
  query: string;
  /** فقط همین سایت‌ها (اسم فارسی)؛ خالی یعنی همه. */
  sources?: string[];
  brand?: string;
  /** شماره‌ی کالای Trendyol (از «-p-123» در لینک)؛ برای پیدا کردن خودِ همین کالا. */
  trendyolId?: string;
}

/**
 * ترب در برابر درخواست زیاد صفحه‌ی «آیا ربات هستید؟» می‌دهد (کد ۴۹۰)؛ پس فقط یک صفحه گرفته می‌شود،
 * و اگر سایتی جلوی جست‌وجو را گرفت، تا نیم ساعت سراغش نمی‌رویم (دور زدن نمی‌کنیم).
 */
const BLOCK_STATUSES = new Set(["403", "429", "490"]);
const BLOCK_MS = 30 * 60 * 1000;
const sharedBlocks = new Map<string, number>();

/** هر سایت: اسم، و جست‌وجوی یک متن. */
const SOURCES: { name: string; search: (q: string, s: IranSearch, f: typeof fetch) => Promise<IranOffer[]> }[] = [
  {
    name: "ترب",
    search: async (q, s, f) =>
      parseTorob(await getJson(f, `${TOROB_SEARCH}?${new URLSearchParams({ q, page: "0", size: "24" })}`), s.query, s.brand),
  },
  {
    name: "ایمالز",
    search: async (q, s, f) =>
      parseEmalls(await getText(f, `https://emalls.ir/${encodeURIComponent("لیست-قیمت")}~skey~${encodeURIComponent(q)}`), s.query, s.brand),
  },
  {
    name: "شیک‌پوش",
    search: async (q, s, f) =>
      parseShikpoush(
        await getJson(f, `https://shikpoush.com/search?${new URLSearchParams({ controller: "search", ajax: "1", resultsPerPage: "24", s: q })}`, {
          "x-requested-with": "XMLHttpRequest",
        }),
        s.query,
        s.brand,
      ),
  },
  {
    name: "ترکیه‌کالا",
    search: async (q, s, f) =>
      parseTurkeykala(await getJson(f, `https://api.turkeykala.com/api/products?${new URLSearchParams({ search: q })}`), s.query, s.brand, s.trendyolId),
  },
];

/**
 * جست‌وجوی همین کالا در همه‌ی سایت‌ها، هم‌زمان؛ هر سایت با متن اصلی و (اگر هست) اسم فارسی برند.
 * ترکیه‌کالا با شماره‌ی کالای Trendyol هم جست‌وجو می‌شود تا خودِ همین کالا پیدا شود.
 * خطای یک سایت بقیه را خراب نمی‌کند؛ اسم سایت‌هایی که جواب ندادند در failed می‌آید.
 */
export async function searchIran(
  s: IranSearch,
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
  /** سایت‌های مسدود و تا کی؛ پیش‌فرض یکی برای کل برنامه. */
  blockedUntil: Map<string, number> = sharedBlocks,
): Promise<{ offers: IranOffer[]; failed: string[]; blocked: string[] }> {
  const queries = [s.query, persianVariant(s.query, s.brand ?? "")].filter((q, i, all): q is string => !!q && all.indexOf(q) === i);
  const sources = s.sources ? SOURCES.filter((src) => s.sources!.includes(src.name)) : SOURCES;
  const blocked = sources.filter((src) => (blockedUntil.get(src.name) ?? 0) > now).map((src) => src.name);
  const runs = sources.map(async (src) => {
    if (blocked.includes(src.name)) return [];
    const qs = src.name === "ترکیه‌کالا" && s.trendyolId ? [s.trendyolId, ...queries] : queries;
    const results = await Promise.allSettled(qs.map((q) => src.search(q, s, fetchFn)));
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    if (!ok.length) {
      const reasons = results.map((r) => (r.status === "rejected" ? String((r.reason as Error)?.message) : ""));
      if (reasons.some((m) => BLOCK_STATUSES.has(m))) {
        blockedUntil.set(src.name, now + BLOCK_MS);
        blocked.push(src.name);
        return [];
      }
      throw new Error(src.name);
    }
    return ok.flat();
  });
  const settled = await Promise.allSettled(runs);
  const failed = sources.filter((_, i) => settled[i]!.status === "rejected").map((src) => src.name);
  const seen = new Set<string>();
  const offers = settled
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((o) => !seen.has(o.link) && seen.add(o.link));
  return { offers, failed, blocked };
}

/** اسم سایت‌ها، به همان ترتیبی که در صفحه آمده‌اند. */
export const IRAN_SOURCE_NAMES = SOURCES.map((src) => src.name);

/** جواب درست هر سایت تا نیم ساعت نگه داشته می‌شود؛ سایتی که جواب نداد بعد از یک دقیقه دوباره پرسیده می‌شود. */
const KEEP_OK_MS = 30 * 60 * 1000;
const KEEP_FAILED_MS = 60 * 1000;

type SourceOutcome = { kind: "ok"; offers: IranOffer[] } | { kind: "failed" } | { kind: "blocked" };

/**
 * بازار ایران برای صفحه: هر سایت جدا جست‌وجو می‌شود تا جواب هر کدام همان موقع دیده شود،
 * و جواب‌ها نگه داشته می‌شوند تا هر بار باز کردن صفحه درخواست تازه نفرستد.
 */
export function createIranMarket(fetchFn: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = new Map<string, Map<string, { at: number; outcome: SourceOutcome }>>();
  const blocks = new Map<string, number>();
  const keyOf = (s: IranSearch) => `${s.query}\n${s.brand ?? ""}\n${s.trendyolId ?? ""}`;

  function fresh(s: IranSearch, name: string) {
    const hit = cache.get(keyOf(s))?.get(name);
    if (!hit) return undefined;
    const keep = hit.outcome.kind === "ok" ? KEEP_OK_MS : KEEP_FAILED_MS;
    return now() - hit.at < keep ? hit.outcome : undefined;
  }

  /** یک سایت را جست‌وجو می‌کند (اگر جواب تازه‌ای از قبل نیست). */
  async function searchSource(s: IranSearch, name: string): Promise<void> {
    if (!IRAN_SOURCE_NAMES.includes(name) || fresh(s, name)) return;
    const r = await searchIran({ ...s, sources: [name] }, fetchFn, now(), blocks);
    const outcome: SourceOutcome = r.blocked.length ? { kind: "blocked" } : r.failed.length ? { kind: "failed" } : { kind: "ok", offers: r.offers };
    const key = keyOf(s);
    if (!cache.has(key)) {
      cache.set(key, new Map());
      // کهنه‌ترین جست‌وجوها پاک می‌شوند تا حافظه پر نشود.
      if (cache.size > 100) cache.delete(cache.keys().next().value!);
    }
    cache.get(key)!.set(name, { at: now(), outcome });
  }

  /** هرچه تا الان رسیده: کالاها (بدون تکرار)، سایت‌هایی که جواب ندادند یا مسدودند، و آن‌هایی که هنوز در راه‌اند. */
  function snapshot(s: IranSearch) {
    const offers: IranOffer[] = [];
    const seen = new Set<string>();
    const failed: string[] = [];
    const blocked: string[] = [];
    const pending: string[] = [];
    for (const name of IRAN_SOURCE_NAMES) {
      const o = fresh(s, name);
      if (!o) pending.push(name);
      else if (o.kind === "failed") failed.push(name);
      else if (o.kind === "blocked") blocked.push(name);
      else for (const x of o.offers) if (!seen.has(x.link)) seen.add(x.link) && offers.push(x);
    }
    return { offers, failed, blocked, pending };
  }

  async function searchAll(s: IranSearch) {
    await Promise.all(IRAN_SOURCE_NAMES.map((n) => searchSource(s, n)));
    return snapshot(s);
  }

  return { searchSource, snapshot, searchAll };
}
