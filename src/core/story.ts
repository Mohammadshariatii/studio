import { LOCAL_IMAGE } from "./images.ts";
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
  /** موجودی، سایز و رنگ را مشتری در دایرکت می‌پرسد (روی استوری). */
  ask: string;
  /** چند نکته‌ی کوتاه برای روی استوری (اندازه، دوخت). */
  details: string[];
  /** خط زیر قیمت. */
  delivery: string;
  /** پایین استوری: آیدی و راه سفارش. */
  footer: string[];
  pageName: string;
  images: string[];
  /** همان متن‌ها به انگلیسی، برای تم «مینیمال انگلیسی». */
  en: {
    salePrice: string;
    before?: { price: string; percentOff: string };
    ask: string;
    delivery: string;
    details: string[];
  };
  /** سه نمونه کپشن اینستاگرام؛ کاربر یکی را انتخاب و ویرایش می‌کند. */
  captions: { label: string; text: string }[];
  telegram: string;
}

const fa = new Intl.NumberFormat("fa-IR");
const en = new Intl.NumberFormat("en-US");

const FIT_EN = { large: "Runs small · Size up", small: "Runs large · Size down", true: "True to size" } as const;

/** عنوان کوتاه: بدون برند اول عنوان و بدون کد کالا در آخر («50333998-VR046»). */
function shortName(title: string, brand: string): string {
  let name = title.trim();
  if (brand && name.toLocaleLowerCase("tr").startsWith(brand.toLocaleLowerCase("tr"))) name = name.slice(brand.length).trim();
  name = name.replace(/\s+[A-Z0-9]*\d{5,}[A-Z0-9-]*$/i, "").trim();
  return name.length > 48 ? `${name.slice(0, 46).trim()}…` : name;
}

const hashtag = (s: string) => `#${s.trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;

/** راهنمای اندازه با لحن دوستانه؛ کوتاهش روی استوری می‌آید. */
const FIT = {
  large: { short: "یه سایز بزرگ‌تر بردار", line: "یه کوچولو کوچیک کار شده، یه سایز بزرگ‌تر بردار" },
  small: { short: "یه سایز کوچیک‌تر بردار", line: "یه کم بزرگ کار شده، یه سایز کوچیک‌تر بردار" },
  true: { short: "سایزش استاندارده", line: "سایزش استاندارده، همون سایز همیشگیتو بردار" },
} as const;

const TRENDYOL_IMAGE = /^https:\/\/cdn\.dsmcdn\.com\/[^\s"'<>]+$/;
const usableImage = (u: string) => TRENDYOL_IMAGE.test(u) || LOCAL_IMAGE.test(u);

export function buildStory(input: StoryInput): Story {
  const brand = (input.brand ?? "").trim();
  const name = shortName(input.title, brand);
  const title = [brand, name].filter(Boolean).join(" | ");
  const shop = input.shop;
  const salePrice = fa.format(input.salePrice);
  const before = input.before
    ? { price: fa.format(input.before.price), percentOff: fa.format(input.before.percentOff) }
    : undefined;
  const fit = input.facts.fit ? FIT[input.facts.fit] : undefined;
  const cut = input.facts.cut;
  const details = [fit?.short, cut && `مدل ${cut}`].filter((x): x is string => !!x);
  const delivery = shop.city ? `قیمت نهایی، تحویل در ${shop.city}` : "قیمت نهایی، با کرایه";
  const footer = [shop.instagram, shop.contact].filter(Boolean);
  // موجودی، سایز و رنگ را فهرست نمی‌کنیم؛ مشتری می‌پرسد.
  const ask = shop.contact
    ? `📩 برای استعلام موجودی، سایزبندی و رنگبندی: ${shop.contact}`
    : "📩 برای استعلام موجودی، سایزبندی و رنگبندی دایرکت بده 💌";
  const shipLine = shop.city ? `🚚 قیمت نهاییه، تحویل تو ${shop.city}` : "🚚 قیمت نهاییه، کرایه‌ش هم حساب شده";
  const tags = [brand && hashtag(brand.replace(/\s+/g, "")), "#خرید_از_ترکیه", "#ترندیول", input.categoryName && hashtag(input.categoryName), shop.city && hashtag(shop.city)]
    .filter(Boolean)
    .join(" ");
  const join = (lines: (string | false | undefined)[]) => lines.filter((l): l is string => typeof l === "string").join("\n");

  const friendly = join([
    `😍 ${title}`,
    "",
    ...(before
      ? [`🔥 ${before.percentOff}٪ تخفیف واقعی خورده!`, `قبلاً ${before.price} تومان بود، الان فقط ${salePrice} تومان`]
      : [`💛 قیمت: ${salePrice} تومان`]),
    fit && `👌 ${fit.line}`,
    cut && `✂️ مدلش ${cut}ه`,
    shipLine,
    ask,
  ]);
  const short = join([
    `${title} 😍`,
    `💛 ${salePrice} تومان${before ? ` (به‌جای ${before.price})` : ""}`,
    ask,
  ]);
  const sale = join([
    before ? `🚨 ${before.percentOff}٪ تخفیف واقعی! 🚨` : "✨ یه انتخاب خوشگل ✨",
    title,
    "",
    ...(before ? [`❌ ${before.price} تومان`, `✅ ${salePrice} تومان`] : [`✅ فقط ${salePrice} تومان`]),
    "⏳ تا موجوده بجنب!",
    fit && `👌 ${fit.short}`,
    ask,
  ]);
  const captions = [
    { label: "دوستانه", text: `${friendly}\n\n${tags}` },
    { label: "کوتاه", text: `${short}\n\n${tags}` },
    { label: "حراجی", text: `${sale}\n\n${tags}` },
  ];
  const telegram = join([friendly, shop.instagram && `🆔 ${shop.instagram}`]);

  const images = [...new Set((input.images ?? []).filter(usableImage))].slice(0, 8);
  return {
    brand,
    name,
    salePrice,
    ...(before ? { before } : {}),
    ask: "موجودی، سایز و رنگ: دایرکت",
    details,
    delivery,
    footer,
    pageName: shop.pageName,
    images,
    en: {
      salePrice: en.format(input.salePrice),
      ...(input.before ? { before: { price: en.format(input.before.price), percentOff: String(input.before.percentOff) } } : {}),
      ask: "DM for stock, sizes & colors",
      delivery: "Final price · Shipping included",
      details: [input.facts.fit && FIT_EN[input.facts.fit], cut].filter((x): x is string => !!x),
    },
    captions,
    telegram,
  };
}
