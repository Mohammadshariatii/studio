import type { SimilarCard } from "./studio.ts";

/** بیشترین تعداد کالای مشابه که یک‌جا بررسی می‌شود. */
export const MAX_SIMILAR = 30;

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
  for (const x of raw.slice(0, MAX_SIMILAR)) {
    if (!x || typeof x !== "object") continue;
    const c = x as Record<string, unknown>;
    const str = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
    const link = str(c.link, 300);
    const sourcePrice = str(c.sourcePrice);
    if (!link || !TRENDYOL_PRODUCT.test(link) || !sourcePrice || !PRICE.test(sourcePrice)) continue;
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
    cards.push(card);
  }
  return cards;
}
