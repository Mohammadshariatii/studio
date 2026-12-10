import type { ProductFacts } from "./insights.ts";

/** مشخصات صفحه‌ی فروش کاربر؛ هر کدام خالی باشد، روی استوری و کپشن نمی‌آید. */
export interface ShopProfile {
  pageName: string;
  instagram: string;
  /** راه سفارش، مثل «تلگرام @naz_order» یا شماره. */
  contact: string;
  /** شهر تحویل، مثل «مشهد». */
  city: string;
}

export const emptyShop: ShopProfile = { pageName: "", instagram: "", contact: "", city: "" };

export interface StoryInput {
  brand?: string;
  title: string;
  categoryName?: string;
  /** قیمت فروش (تومان). */
  salePrice: number;
  /** فقط وقتی تخفیف واقعی است (تصمیمش با صدا زننده است). */
  before?: { price: number; percentOff: number };
  facts: ProductFacts;
  image?: string;
  shop: ShopProfile;
}

/** همه‌ی متن‌های استوری، آماده‌ی کشیدن روی تصویر، و کپشن‌ها. */
export interface Story {
  brand: string;
  name: string;
  salePrice: string;
  before?: { price: string; percentOff: string };
  sizes: string[];
  /** خط زیر قیمت. */
  delivery: string;
  /** پایین استوری: آیدی و راه سفارش. */
  footer: string[];
  pageName: string;
  image?: string;
  caption: string;
  telegram: string;
}

const fa = new Intl.NumberFormat("fa-IR");

/** عنوان کوتاه: بدون برند اول عنوان و بدون کد کالا در آخر («50333998-VR046»). */
function shortName(title: string, brand: string): string {
  let name = title.trim();
  if (brand && name.toLocaleLowerCase("tr").startsWith(brand.toLocaleLowerCase("tr"))) name = name.slice(brand.length).trim();
  name = name.replace(/\s+[A-Z0-9]*\d{5,}[A-Z0-9-]*$/i, "").trim();
  return name.length > 48 ? `${name.slice(0, 46).trim()}…` : name;
}

const hashtag = (s: string) => `#${s.trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;

const FIT_LINE = {
  large: "کمی کوچک می‌آید؛ یک سایز بزرگ‌تر بردارید",
  small: "کمی بزرگ می‌آید؛ یک سایز کوچک‌تر بردارید",
  true: "اندازه‌اش استاندارد است؛ سایز همیشگی‌تان را بردارید",
} as const;

export function buildStory(input: StoryInput): Story {
  const brand = (input.brand ?? "").trim();
  const name = shortName(input.title, brand);
  const shop = input.shop;
  const salePrice = fa.format(input.salePrice);
  const before = input.before
    ? { price: fa.format(input.before.price), percentOff: fa.format(input.before.percentOff) }
    : undefined;
  const sizes = (input.facts.sizes ?? []).filter((s) => s.inStock).map((s) => s.size);
  const delivery = shop.city ? `قیمت نهایی، تحویل در ${shop.city}` : "قیمت نهایی، با کرایه";
  const footer = [shop.instagram, shop.contact].filter(Boolean);

  const lines: string[] = [[brand, name].filter(Boolean).join(" | ")];
  lines.push("");
  if (before) {
    lines.push(`🔥 ${before.percentOff}٪ تخفیف واقعی`);
    lines.push(`قبل: ${before.price} تومان`);
    lines.push(`حالا: ${salePrice} تومان`);
  } else {
    lines.push(`💰 قیمت: ${salePrice} تومان`);
  }
  if (sizes.length) lines.push(`📏 سایزهای موجود: ${sizes.join("، ")}`);
  const fit = input.facts.fit;
  if (fit) lines.push(`👌 ${FIT_LINE[fit]}`);
  if (input.facts.cut) lines.push(`✂️ دوخت: ${input.facts.cut}`);
  if ((input.facts.colors?.length ?? 0) > 1) lines.push("🎨 رنگ‌های دیگر هم موجود است؛ بپرسید");
  lines.push(`🚚 ${delivery}`);
  lines.push(shop.contact ? `📩 سفارش: ${shop.contact}` : "📩 برای سفارش دایرکت بدهید");
  const body = lines.join("\n");

  const tags = [brand && hashtag(brand.replace(/\s+/g, "")), "#خرید_از_ترکیه", "#ترندیول", input.categoryName && hashtag(input.categoryName), shop.city && hashtag(shop.city)]
    .filter(Boolean)
    .join(" ");
  const telegram = [body, shop.instagram && `🆔 ${shop.instagram}`].filter(Boolean).join("\n");

  const image = input.image && /^https:\/\/cdn\.dsmcdn\.com\/[^\s"'<>]+$/.test(input.image) ? input.image : undefined;
  return {
    brand,
    name,
    salePrice,
    ...(before ? { before } : {}),
    sizes,
    delivery,
    footer,
    pageName: shop.pageName,
    ...(image ? { image } : {}),
    caption: `${body}\n\n${tags}`,
    telegram,
  };
}
