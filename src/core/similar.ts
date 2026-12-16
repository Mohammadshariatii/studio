import type { SimilarCard } from "./studio.ts";
import { UserError } from "./errors.ts";

/** بیشترین تعداد کالای مشابه که یک‌جا بررسی می‌شود. */
export const MAX_SIMILAR = 150;

const TRENDYOL_PRODUCT = /^https:\/\/www\.trendyol\.com\/[a-z0-9-]+\/[^"\s<>]+-p-\d+$/;
const PRICE = /^\d{1,7}(\.\d{1,2})?$/;

/**
 * کارت‌های کالای مشابه که افزونه در آدرس فرستاده (JSON).
 * ورودی بیرونی است: هر کارت خراب کنار می‌رود و فقط لینک کالای Trendyol پذیرفته می‌شود.
 */
export function parseSimilarCards(json: string): SimilarCard[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const cards: SimilarCard[] = [];
  const seen = new Set<string>();
  for (const x of raw.slice(0, MAX_SIMILAR)) {
    if (!x || typeof x !== "object") continue;
    const c = x as Record<string, unknown>;
    const str = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
    // افزونه برای کوتاه ماندن آدرس، لینک را بدون «https://www.trendyol.com» می‌فرستد.
    const rawLink = str(c.link, 300);
    const link = rawLink?.startsWith("/") ? `https://www.trendyol.com${rawLink}` : rawLink;
    const sourcePrice = str(c.sourcePrice);
    if (!link || !TRENDYOL_PRODUCT.test(link) || !sourcePrice || !PRICE.test(sourcePrice)) continue;
    // جست‌وجوی Trendyol یک کالا را گاهی دو بار نشان می‌دهد (آگهی و نتیجه‌ی عادی).
    if (seen.has(link)) continue;
    seen.add(link);
    const card: SimilarCard = { title: str(c.title) ?? "", link, sourcePrice };
    const originalPrice = str(c.originalPrice);
    if (originalPrice && PRICE.test(originalPrice)) card.originalPrice = originalPrice;
    const categoryId = str(c.categoryId, 40);
    if (categoryId) card.categoryId = categoryId;
    const brand = str(c.brand, 60);
    if (brand) card.brand = brand;
    const rating = str(c.rating, 4);
    if (rating && /^\d(\.\d)?$/.test(rating)) card.rating = rating;
    if (typeof c.reviews === "number" && Number.isInteger(c.reviews) && c.reviews >= 0) card.reviews = c.reviews;
    const lowStock = str(c.lowStock, 30);
    if (lowStock) card.lowStock = lowStock;
    // افزونه برای کوتاه ماندن آدرس، عکس را بدون «https://cdn.dsmcdn.com» می‌فرستد.
    const rawImage = str(c.image, 300);
    const image = rawImage?.startsWith("/") ? `https://cdn.dsmcdn.com${rawImage}` : rawImage;
    if (image && /^https:\/\/cdn\.dsmcdn\.com\/[^\s"'<>]+$/.test(image)) card.image = image;
    cards.push(card);
  }
  return cards;
}

/** واژه‌ی ترکی هر دسته برای جست‌وجو در Trendyol. */
const SEARCH_WORD: Record<string, string> = {
  tshirt: "tişört",
  knit: "kazak",
  jeans: "pantolon",
  sweatpants: "eşofman altı",
  jacket: "mont",
  puffer: "şişme mont",
  shoes: "ayakkabı",
  boots: "bot",
  bag: "çanta",
  perfume: "parfüm",
  cologne: "parfüm",
  watch: "saat",
  cosmetics: "kozmetik",
  accessory: "aksesuar",
};

const GENDER_WORD: Record<string, string> = { erkek: "erkek", kadin: "kadın" };

/** آدرس جست‌وجوی Trendyol برای «حراج‌های برند فلان در دسته‌ی فلان». */
export function saleSearchUrl(input: { brand: string; categoryId: string; gender: string; minOff?: number }): string {
  const brand = input.brand.trim().replace(/\s+/g, " ");
  if (!brand) throw new UserError("اسم برند را بنویس.");
  if (brand.length > 60) throw new UserError("اسم برند خیلی بلند است.");
  const q = [GENDER_WORD[input.gender], brand, SEARCH_WORD[input.categoryId]].filter(Boolean).join(" ");
  return `https://www.trendyol.com/sr?${new URLSearchParams({ q })}`;
}

/** فرم «پیدا کردن حراج»: برند، دسته، برای چه کسی، و حداقل درصد آفی که می‌خواهی. */
export interface SaleFind {
  brand: string;
  categoryId: string;
  gender: string;
  minOff: number;
}

/**
 * فیلتر اول فهرست حراج. اگر این صفحه همان جست‌وجویی است که از فرم «پیدا کردن حراج» باز شد،
 * برند، دسته و حداقل آفِ همان فرم؛ وگرنه فقط حدس از متن جست‌وجو.
 */
export function listingPreset(
  source: string,
  find: SaleFind | undefined,
): { query?: string; categoryId?: string; brand?: string; minOff?: number } {
  const guess = guessSearchFilter(source);
  if (!find || !guess.query) return guess;
  let fromForm: string | null = null;
  try {
    fromForm = new URL(saleSearchUrl(find)).searchParams.get("q");
  } catch {
    return guess;
  }
  if (fromForm?.toLocaleLowerCase("tr") !== guess.query.toLocaleLowerCase("tr")) return guess;
  return {
    query: guess.query,
    ...(find.categoryId ? { categoryId: find.categoryId } : guess.categoryId ? { categoryId: guess.categoryId } : {}),
    brand: find.brand.trim().replace(/\s+/g, " "),
    minOff: find.minOff,
  };
}

/** از آدرس صفحه‌ی جست‌وجوی Trendyol، متن جست‌وجو و دسته‌ای که احتمالاً دنبالش بوده. */
export function guessSearchFilter(source: string): { query?: string; categoryId?: string } {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return {};
  }
  if (url.hostname !== "www.trendyol.com") return {};
  const query = url.searchParams.get("q")?.trim();
  if (!query) return {};
  const lower = query.toLocaleLowerCase("tr");
  // بلندترین واژه اول، تا «şişme mont» پیش از «mont» پیدا شود.
  const match = Object.entries(SEARCH_WORD)
    .sort((a, b) => b[1].length - a[1].length)
    .find(([, word]) => lower.includes(word));
  return match ? { query, categoryId: match[0] } : { query };
}
