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
  /** عکس‌های کالا روی CDN خود Trendyol، به ترتیب صفحه. */
  images?: string[];
  shop: ShopProfile;
}

/** همه‌ی متن‌های استوری، آماده‌ی کشیدن روی تصویر، و کپشن‌ها. */
export interface Story {
  brand: string;
  name: string;
  salePrice: string;
  before?: { price: string; percentOff: string };
  /** سایزهای موجود، کوتاه: «M، L» یا «37 تا 47»؛ خالی یعنی معلوم نیست. */
  sizes: string;
  /** چند نکته‌ی کوتاه برای روی استوری (اندازه، دوخت، رنگ‌ها). */
  details: string[];
  /** خط زیر قیمت. */
  delivery: string;
  /** پایین استوری: آیدی و راه سفارش. */
  footer: string[];
  pageName: string;
  images: string[];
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

/** سایزهای موجود، کوتاه. سایز کفش «42,5» و «42.5» یکی است؛ سایزهای زیاد «اولی تا آخری» می‌شوند. */
function sizeText(facts: ProductFacts): string {
  const list: string[] = [];
  for (const s of facts.sizes ?? []) {
    if (!s.inStock) continue;
    const size = s.size.trim().replace(/^(\d+),(\d)$/, "$1.$2");
    if (!list.includes(size)) list.push(size);
  }
  if (!list.length) return "";
  const numeric = list.every((x) => /^\d+(\.\d)?$/.test(x));
  if (numeric) list.sort((a, b) => Number(a) - Number(b));
  // سایز کفش از ۴ تا به بالا، سایز لباس از ۶ تا به بالا بازه می‌شود.
  if (list.length > (numeric ? 3 : 5)) return `${list[0]} تا ${list[list.length - 1]}`;
  return list.join("، ");
}

const hashtag = (s: string) => `#${s.trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;

/** راهنمای اندازه با لحن دوستانه؛ کوتاهش روی استوری می‌آید. */
const FIT = {
  large: { short: "یه سایز بزرگ‌تر بردار", line: "یه کوچولو کوچیک کار شده، یه سایز بزرگ‌تر بردار" },
  small: { short: "یه سایز کوچیک‌تر بردار", line: "یه کم بزرگ کار شده، یه سایز کوچیک‌تر بردار" },
  true: { short: "سایزش استاندارده", line: "سایزش استاندارده، همون سایز همیشگیتو بردار" },
} as const;

const TRENDYOL_IMAGE = /^https:\/\/cdn\.dsmcdn\.com\/[^\s"'<>]+$/;

export function buildStory(input: StoryInput): Story {
  const brand = (input.brand ?? "").trim();
  const name = shortName(input.title, brand);
  const shop = input.shop;
  const salePrice = fa.format(input.salePrice);
  const before = input.before
    ? { price: fa.format(input.before.price), percentOff: fa.format(input.before.percentOff) }
    : undefined;
  const sizes = sizeText(input.facts);
  const fit = input.facts.fit ? FIT[input.facts.fit] : undefined;
  const cut = input.facts.cut;
  const moreColors = (input.facts.colors?.length ?? 0) > 1;
  const details = [fit?.short, cut && `مدل ${cut}`, moreColors && "رنگای دیگه هم داریم"].filter((x): x is string => !!x);
  const delivery = shop.city ? `قیمت نهایی، تحویل در ${shop.city}` : "قیمت نهایی، با کرایه";
  const footer = [shop.instagram, shop.contact].filter(Boolean);

  const lines: string[] = [`😍 ${[brand, name].filter(Boolean).join(" | ")}`, ""];
  if (before) {
    lines.push(`🔥 ${before.percentOff}٪ تخفیف واقعی خورده!`);
    lines.push(`قبلاً ${before.price} تومان بود، الان فقط ${salePrice} تومان`);
  } else {
    lines.push(`💛 قیمت: ${salePrice} تومان`);
  }
  if (sizes) lines.push(`📏 سایز ${sizes} موجوده`);
  if (fit) lines.push(`👌 ${fit.line}`);
  if (cut) lines.push(`✂️ مدلش ${cut}ه`);
  if (moreColors) lines.push("🎨 رنگای دیگه‌شم داریم، بپرس 😉");
  lines.push(shop.city ? `🚚 قیمت نهاییه، تحویل تو ${shop.city}` : "🚚 قیمت نهاییه، کرایه‌ش هم حساب شده");
  lines.push(shop.contact ? `📩 برای سفارش: ${shop.contact}` : "📩 برای سفارش دایرکت بده 💌");
  const body = lines.join("\n");

  const tags = [brand && hashtag(brand.replace(/\s+/g, "")), "#خرید_از_ترکیه", "#ترندیول", input.categoryName && hashtag(input.categoryName), shop.city && hashtag(shop.city)]
    .filter(Boolean)
    .join(" ");
  const telegram = [body, shop.instagram && `🆔 ${shop.instagram}`].filter(Boolean).join("\n");

  const images = [...new Set((input.images ?? []).filter((u) => TRENDYOL_IMAGE.test(u)))].slice(0, 8);
  return {
    brand,
    name,
    salePrice,
    ...(before ? { before } : {}),
    sizes,
    details,
    delivery,
    footer,
    pageName: shop.pageName,
    images,
    caption: `${body}\n\n${tags}`,
    telegram,
  };
}
