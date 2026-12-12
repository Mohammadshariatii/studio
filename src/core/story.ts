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
  /** رنگ‌های کالا (از دو رنگ به بالا)، برای دایره‌های رنگی روی استوری. */
  colors: StoryColor[];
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

/** رنگ‌های پایه‌ی Trendyol (ترکی، و چند اسم انگلیسی) به فارسی، انگلیسی و رنگ دایره. */
const BASE_COLORS: Record<string, [string, string, string]> = {
  siyah: ["مشکی", "Black", "#111111"],
  beyaz: ["سفید", "White", "#FFFFFF"],
  kirikbeyaz: ["شیری", "Off-White", "#F3EFE6"],
  ekru: ["شیری", "Ecru", "#EFE6D2"],
  krem: ["کرم", "Cream", "#F1E6C8"],
  bej: ["بژ", "Beige", "#D9C4A3"],
  tas: ["سنگی", "Stone", "#CFC6B8"],
  camel: ["شتری", "Camel", "#B98A55"],
  taba: ["عسلی", "Tan", "#A0612F"],
  kahverengi: ["قهوه‌ای", "Brown", "#6B4426"],
  kahve: ["قهوه‌ای", "Brown", "#6B4426"],
  toprak: ["خاکی‌قهوه‌ای", "Earth", "#8A5A3B"],
  vizon: ["ویزونی", "Mink", "#9D8B7A"],
  haki: ["خاکی", "Khaki", "#7C7A4A"],
  zeytin: ["زیتونی", "Olive", "#6B6B2E"],
  nefti: ["یشمی", "Dark Olive", "#3B4A2F"],
  gri: ["طوسی", "Grey", "#9A9CA3"],
  antrasit: ["ذغالی", "Anthracite", "#3B3E44"],
  fume: ["دودی", "Smoke", "#5F6168"],
  buz: ["یخی", "Ice", "#DDE8EE"],
  lacivert: ["سرمه‌ای", "Navy", "#1F2A4D"],
  mavi: ["آبی", "Blue", "#2F6DB5"],
  saks: ["آبی کاربنی", "Cobalt", "#1F4FB0"],
  indigo: ["نیلی", "Indigo", "#3B3F8F"],
  kot: ["جین", "Denim", "#4A6A93"],
  denim: ["جین", "Denim", "#4A6A93"],
  petrol: ["سبز نفتی", "Petrol", "#1F5F6B"],
  turkuaz: ["فیروزه‌ای", "Turquoise", "#2BB3B1"],
  yesil: ["سبز", "Green", "#2E8B57"],
  mint: ["سبز نعنایی", "Mint", "#A8DCC5"],
  kirmizi: ["قرمز", "Red", "#C8202F"],
  bordo: ["زرشکی", "Burgundy", "#6D1A2A"],
  visne: ["آلبالویی", "Cherry", "#7B1E3A"],
  kiremit: ["آجری", "Brick", "#B5523B"],
  pembe: ["صورتی", "Pink", "#EFA3B8"],
  pudra: ["پودری", "Powder", "#E9C3C0"],
  gulkurusu: ["گلبهی", "Dusty Rose", "#C48B8B"],
  somon: ["گلبهی‌نارنجی", "Salmon", "#F2A28A"],
  fusya: ["سرخابی", "Fuchsia", "#C2187A"],
  mor: ["بنفش", "Purple", "#6B3FA0"],
  lila: ["یاسی", "Lilac", "#B9A3D6"],
  leylak: ["یاسی", "Lilac", "#B9A3D6"],
  lavanta: ["اسطوخودوسی", "Lavender", "#A99AD0"],
  sari: ["زرد", "Yellow", "#F2C230"],
  hardal: ["خردلی", "Mustard", "#C99A1E"],
  safran: ["زعفرانی", "Saffron", "#F4B400"],
  turuncu: ["نارنجی", "Orange", "#E8742A"],
  mercan: ["مرجانی", "Coral", "#F07A6A"],
  altin: ["طلایی", "Gold", "#C9A44C"],
  gumus: ["نقره‌ای", "Silver", "#C3C6CC"],
  bakir: ["مسی", "Copper", "#B8733B"],
  bronz: ["برنزی", "Bronze", "#9C6B30"],
  zumrut: ["زمردی", "Emerald", "#1E8C5A"],
  kum: ["شنی", "Sand", "#D8C3A0"],
  lime: ["سبز لیمویی", "Lime", "#B5D33D"],
  limon: ["لیمویی", "Lemon", "#F4E04D"],
  bebemavisi: ["آبی نوزادی", "Baby Blue", "#A9CCEB"],
  bebepembesi: ["صورتی نوزادی", "Baby Pink", "#F6C9D6"],
  gokmavisi: ["آبی آسمانی", "Sky Blue", "#6FB3E0"],
  mavisi: ["آبی", "Blue", "#2F6DB5"],
  yesili: ["سبز", "Green", "#2E8B57"],
  grisi: ["طوسی", "Grey", "#9A9CA3"],
  pembesi: ["صورتی", "Pink", "#EFA3B8"],
  rose: ["رز", "Rose", "#D98C9A"],
  black: ["مشکی", "Black", "#111111"],
  white: ["سفید", "White", "#FFFFFF"],
  navy: ["سرمه‌ای", "Navy", "#1F2A4D"],
  blue: ["آبی", "Blue", "#2F6DB5"],
  red: ["قرمز", "Red", "#C8202F"],
  green: ["سبز", "Green", "#2E8B57"],
  grey: ["طوسی", "Grey", "#9A9CA3"],
  gray: ["طوسی", "Grey", "#9A9CA3"],
  brown: ["قهوه‌ای", "Brown", "#6B4426"],
  beige: ["بژ", "Beige", "#D9C4A3"],
  pink: ["صورتی", "Pink", "#EFA3B8"],
  purple: ["بنفش", "Purple", "#6B3FA0"],
  yellow: ["زرد", "Yellow", "#F2C230"],
  orange: ["نارنجی", "Orange", "#E8742A"],
  khaki: ["خاکی", "Khaki", "#7C7A4A"],
  cream: ["کرم", "Cream", "#F1E6C8"],
};
const MULTI = new Set(["cokrenkli", "karisik", "renkli", "desenli", "multi", "multicolor"]);
const fold = (w: string) =>
  w.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z]/g, "");
const mix = (hex: string, to: number, share: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - share) + to * share).toString(16).padStart(2, "0")).join("").toUpperCase();

type StoryColor = { fa: string; en: string; hex: string; hex2?: string };

/**
 * اسم رنگ Trendyol («Açık Mavi»، «Siyah-Beyaz»، «Gri Melanj») به فارسی و انگلیسی، با رنگ دایره.
 * «açık/koyu» روشن و تیره می‌کند؛ دو رنگ پایه، دایره‌ی دورنگ؛ «Çok Renkli» دایره‌ی رنگین‌کمانی.
 * رنگ ناشناخته اسم خودش را می‌گیرد و دایره‌اش رنگ خنثی است، هرگز خالی نیست.
 */
function translateColor(name: string): StoryColor {
  const words = name.split(/[\s\-/&+,]+/).map(fold).filter(Boolean);
  const joined = words.join("");
  if (MULTI.has(joined) || words.some((w) => MULTI.has(w))) return { fa: "چندرنگ", en: "Multicolor", hex: "multi" };
  let light = false, dark = false, melange = false;
  const bases: [string, string, string][] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const pair = words[i + 1] ? w + words[i + 1] : "";
    if (pair && BASE_COLORS[pair]) { bases.push(BASE_COLORS[pair]!); i++; continue; }
    if (w === "acik" || w === "light" || w === "pastel") light = true;
    else if (w === "koyu" || w === "dark") dark = true;
    else if (w === "melanj" || w === "melange") melange = true;
    else if (BASE_COLORS[w]) bases.push(BASE_COLORS[w]!);
  }
  if (!bases.length) return { fa: name, en: name, hex: "#C8C2B8" };
  if (bases.length > 1) {
    const [a, b] = bases as [[string, string, string], [string, string, string]];
    return { fa: `${a[0]} و ${b[0]}`, en: `${a[1]} & ${b[1]}`, hex: a[2], hex2: b[2] };
  }
  const [fa, en, hex] = bases[0]!;
  return {
    fa: `${fa}${light ? " روشن" : dark ? " تیره" : ""}${melange ? " ملانژ" : ""}`,
    en: `${light ? "Light " : dark ? "Dark " : ""}${en}${melange ? " Melange" : ""}`,
    hex: light ? mix(hex, 255, 0.45) : dark ? mix(hex, 0, 0.35) : melange ? mix(hex, 255, 0.2) : hex,
  };
}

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
    colors: (input.facts.colors?.length ?? 0) > 1 ? input.facts.colors!.slice(0, 12).map((c) => translateColor(c.name)) : [],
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
