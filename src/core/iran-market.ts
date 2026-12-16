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

/** متن پیش‌فرض جست‌وجو: برند + کد مدل؛ اگر کدی نیست، برند + اسم دسته. */
export function iranQuery(p: { brand: string; title: string; categoryName: string }): string {
  const brand = p.brand.trim();
  let title = p.title.trim();
  if (brand && upper(title).startsWith(upper(brand))) title = title.slice(brand.length).trim();
  const model = modelWords(title, brand);
  if (!brand) return model.length ? model.join(" ") : title;
  return [brand, ...(model.length ? model : [p.categoryName])].filter(Boolean).join(" ");
}

export interface IranOffer {
  name: string;
  shop: string;
  price: number;
  link: string;
  image: string;
  /** همه‌ی کلمه‌های مدلِ جست‌وجو در اسمش هست. */
  sameModel: boolean;
}

/** نتیجه‌ی جست‌وجوی ترب؛ تبلیغ و کالای بی‌قیمت کنار می‌روند. */
export function parseTorob(json: unknown, query: string): IranOffer[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const model = modelWords(query, "").map(upper);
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
export async function searchTorob(query: string, fetchFn: typeof fetch = fetch): Promise<IranOffer[]> {
  const url = `${TOROB_SEARCH}?${new URLSearchParams({ q: query, page: "0", size: "24" })}`;
  const res = await fetchFn(url, {
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`ترب جواب نداد (${res.status})`);
  return parseTorob(await res.json(), query);
}
