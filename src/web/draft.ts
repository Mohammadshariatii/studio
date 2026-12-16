import type { PriceInput, ProductInput, ProductView } from "../core/studio.ts";
import type { FormValues } from "./page.ts";

/**
 * پیش‌نویس کالا: همه‌ی چیزهایی که فرم قیمت‌گذاری درباره‌ی یک کالا نگه می‌دارد،
 * همان‌طور که کاربر یا افزونه نوشته (رشته‌ی خام). این ماژول تنها جایی است که
 * پیش‌نویس از فرم یا آدرس خوانده می‌شود، از کالای ذخیره‌شده ساخته می‌شود، و به کالای قابل ذخیره تبدیل می‌شود.
 */
export type ProductDraft = FormValues;

export function emptyDraft(): ProductDraft {
  return {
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
    shippingFeeToman: "",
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
}

/** پیش‌نویس از بدنه‌ی فرم یا آدرسی که افزونه باز می‌کند. فیلد نیامده خالی است (دسته هم). */
export function readDraft(params: string | URLSearchParams): ProductDraft {
  const form = typeof params === "string" ? new URLSearchParams(params) : params;
  const get = (k: string) => form.get(k) ?? "";
  return {
    link: get("link"),
    sourcePrice: get("sourcePrice"),
    categoryId: get("categoryId"),
    weightKg: get("weightKg"),
    volumeMl: get("volumeMl"),
    marginPercent: get("marginPercent"),
    marginFixedToman: get("marginFixedToman"),
    discounted: form.get("discounted") === "on",
    flash: form.get("flash") === "1",
    originalPrice: get("originalPrice"),
    shippingFeeToman: get("shippingFeeToman"),
    title: get("title"),
    note: get("note"),
    productId: get("productId"),
    similar: get("similar"),
    source: get("source"),
    facts: get("facts"),
    brand: get("brand"),
    bestSizes: get("bestSizes"),
    images: form.get("images") ?? form.get("image") ?? "",
  };
}

/** پیش‌نویس از روی کالای ذخیره‌شده (برای ویرایش و ساخت استوری). */
export function draftOf(product: ProductView): ProductDraft {
  return {
    ...emptyDraft(),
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

/** فقط فیلدهای قیمت‌گذاری، بدون فیلدهای خالی؛ همان چیزی که با کالا ذخیره می‌شود. */
export function toProductInput(d: ProductDraft): ProductInput {
  const input: PriceInput = { sourcePrice: d.sourcePrice, categoryId: d.categoryId };
  if (d.weightKg) input.weightKg = d.weightKg;
  if (d.volumeMl) input.volumeMl = d.volumeMl;
  if (d.marginPercent) input.marginPercent = d.marginPercent;
  if (d.marginFixedToman) input.marginFixedToman = d.marginFixedToman;
  if (d.discounted) input.discounted = true;
  if (d.flash) input.flash = true;
  if (d.originalPrice) input.originalPrice = d.originalPrice;
  if (d.shippingFeeToman) input.shippingFeeToman = d.shippingFeeToman;
  return {
    input,
    title: d.title,
    link: d.link,
    note: d.note,
    bestSizes: d.bestSizes,
    extra: { brand: d.brand, images: d.images, facts: d.facts },
  };
}

/** قیمت لیر پیش‌نویس به عدد؛ اگر خالی یا خراب است، هیچ. */
export function liraValue<K extends string>(key: K, raw: string | undefined): Partial<Record<K, number>> {
  const n = Number((raw ?? "").trim());
  return Number.isFinite(n) && n > 0 ? ({ [key]: n } as Record<K, number>) : {};
}
