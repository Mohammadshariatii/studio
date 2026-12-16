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
  STRADIVARIUS: ["استرادیواریوس"],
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
  shop: string;
  price: number;
  link: string;
  image: string;
  /** همه‌ی کلمه‌های مدلِ جست‌وجو در اسمش هست. */
  sameModel: boolean;
  /** اسم برند (لاتین یا فارسی) در اسمش هست. */
  sameBrand: boolean;
  /** کلمه‌های فارسی جست‌وجو (نوع کالا، مثل «سویشرت») در اسمش هست؛ اگر جست‌وجو کلمه‌ی فارسی ندارد، true. */
  sameKind: boolean;
}

/**
 * نتیجه‌ی جست‌وجوی ترب؛ تبلیغ و کالای بی‌قیمت کنار می‌روند.
 * brand: برند کالای Trendyol؛ اگر نیامده، از برندهای شناخته‌شده‌ی متن جست‌وجو.
 */
export function parseTorob(json: unknown, query: string, brand = ""): IranOffer[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  // برندی که از متن جست‌وجو پیدا شده کلید فشرده است (USPOLO)؛ پس بی‌شرط کلمه‌ی کامل.
  const isBrand = brand ? brandMatcher(brand) : brandMatcher(brandInQuery(query) ?? "", true);
  const brandWords = new Set((brand ? brand.split(/\s+/) : []).map(upper));
  const model = modelWords(query, "").map(upper).filter((w) => !brandWords.has(w));
  const aliasWords = new Set(Object.values(BRAND_ALIASES).flat().flatMap((a) => a.split(" ")).map(compact));
  const kind = query
    .split(/\s+/)
    .filter((w) => /[\u0600-\u06FF]/.test(w) && !aliasWords.has(compact(w)))
    .map(compact);
  const offers: IranOffer[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const price = Number(r.price);
    if (r.is_adv === true || !Number.isFinite(price) || price <= 0) continue;
    const name = String(r.name1 ?? "").trim();
    const hay = upper(`${name} ${String(r.name2 ?? "")}`);
    const path = String(r.web_client_absolute_url ?? "");
    offers.push({
      name,
      shop: String(r.shop_text ?? "").replace(/^در\s+/, "").trim(),
      price,
      link: path.startsWith("/") ? `https://torob.com${path}` : "https://torob.com/",
      image: typeof r.image_url === "string" && r.image_url.startsWith("https://") ? r.image_url : "",
      sameModel: model.length > 0 && model.every((w) => hay.includes(w)),
      sameBrand: isBrand(`${name} ${String(r.name2 ?? "")}`),
      sameKind: kind.every((w) => compact(name).includes(w)),
    });
  }
  return offers;
}

/** ارزان‌ترین، قیمت وسط و سود تو اگر به قیمت ارزان‌ترین بفروشی (تومان). */
export function summarize(prices: number[], landedCost: number) {
  if (!prices.length) return undefined;
  const sorted = [...prices].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
  return { count: sorted.length, lowest: sorted[0]!, median, profitAtLowest: sorted[0]! - landedCost };
}

/** جست‌وجو در ترب؛ اگر نشد، خطا با پیام فارسی. */
/** ترب کالاهای برند را کم در صفحه‌ی اول می‌آورد؛ سه صفحه (۷۲ نتیجه) گرفته و یکی می‌شود. */
const PAGES = 3;

export async function searchTorob(query: string, brand = "", fetchFn: typeof fetch = fetch): Promise<IranOffer[]> {
  const page = async (n: number) => {
    const url = `${TOROB_SEARCH}?${new URLSearchParams({ q: query, page: String(n), size: "24" })}`;
    const res = await fetchFn(url, {
      headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`ترب جواب نداد (${res.status})`);
    return parseTorob(await res.json(), query, brand);
  };
  const first = await page(0);
  const more = await Promise.all(Array.from({ length: PAGES - 1 }, (_, i) => page(i + 1).catch(() => [])));
  const seen = new Set<string>();
  return [first, ...more].flat().filter((o) => !seen.has(o.link) && seen.add(o.link));
}
