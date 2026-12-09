// «ارزش سفارش دارد؟»: نظر کوتاه استودیو درباره‌ی یک کالا با یک روش خرید.
// فقط از عددهایی استفاده می‌کند که قیمت‌گذاری همان لحظه داده؛ از بازار ایران و رقبا خبر ندارد.

import type { PricingSettings } from "./model.ts";
import type { RoutePricing } from "./studio.ts";

export type VerdictLevel = "good" | "ok" | "bad" | "check";

export interface Verdict {
  /** سبز: بخر و پست حراج بگذار. زرد: قابل فروش. قرمز: نمی‌صرفد. آبی: اول یک چیز را چک کن. */
  level: VerdictLevel;
  title: string;
  /** دلیل‌های کوتاه، مهم‌ترین اول. */
  reasons: string[];
}

/** آف واقعی برای مشتری از این مقدار به بالا «حراج خوب» است. */
const GOOD_SALE_PERCENT = 20;
/** کرایه اگر این سهم از قیمت روش را بخورد، گفته می‌شود. */
const HEAVY_SHIPPING_SHARE = 0.15;

const fa = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 });
const money = (n: number) => `${fa.format(n)} تومان`;

export function assessRoute(
  r: Omit<RoutePricing, "verdict">,
  settings: PricingSettings,
  flags: { flash: boolean; discounted: boolean },
): Verdict {
  const reasons: string[] = [];
  const kinds = new Set(r.warnings.map((w) => w.kind));
  const stale = r.warnings.find((w) => w.kind === "stale-route-rate");

  if (!r.sale) {
    return { level: "check", title: "اول کرایه را استعلام کن", reasons: ["کرایه‌ی این دسته استعلامی است و هنوز قیمت فروش ندارد."] };
  }
  const sale = r.sale;

  // آف واقعی برای مشتری: قیمت فروش در برابر قیمت بی‌حراج خود کالا.
  const percentOff = r.beforeDiscount?.percentOff ?? 0;
  if (r.beforeDiscount) {
    reasons.push(`آف واقعی برای مشتری ${fa.format(percentOff)}٪ (${money(r.beforeDiscount.price)} ← ${money(sale.salePrice)}).`);
  } else if (r.originalGoodsToman !== null) {
    reasons.push("تخفیف Trendyol بعد از کرایه و سود، برای مشتری کمتر از ۵٪ آف می‌ماند.");
  }

  reasons.push(
    sale.margin.floorApplied
      ? `سود تو ${money(sale.profit)}؛ همان کف سود است.`
      : `سود تو ${money(sale.profit)} (${fa.format(Math.round(sale.realMarginPercent))}٪ از قیمت فروش).`,
  );

  if (r.shippingFee !== null && r.routePrice && r.shippingFee / r.routePrice >= HEAVY_SHIPPING_SHARE) {
    reasons.push(`کرایه ${fa.format(Math.round((r.shippingFee / r.routePrice) * 100))}٪ قیمت را می‌خورد.`);
  }
  const trendyolOff = r.originalGoodsToman ? 1 - r.goodsToman / r.originalGoodsToman : 0;
  if (!flags.discounted && trendyolOff >= GOOD_SALE_PERCENT / 100) {
    reasons.push(`تخفیف Trendyol ${fa.format(Math.floor(trendyolOff * 100))}٪ است؛ تیک «تخفیف خورده» را بزن تا سود بیشتری بگیری و آف مشتری هنوز خوب بماند.`);
  }
  if (kinds.has("high-markup")) reasons.push("سودت بیش از نصف قیمت تمام‌شده است؛ احتمالاً گران‌تر از رقبا درمی‌آیی.");
  if (flags.flash) reasons.push("قیمت موقت (Flaş) است؛ همین امروز سفارش بده یا قبلش دوباره چک کن.");
  if (kinds.has("estimated-shipping")) reasons.push("کرایه تخمینی است؛ پیش از قیمت دادن به مشتری از واسطه استعلام بگیر.");
  if (stale) reasons.unshift(stale.message);

  if (kinds.has("above-original")) {
    return {
      level: "bad",
      title: "نمی‌صرفد",
      reasons: ["حتی با کف سود، از قیمت اصلی خود کالا گران‌تر می‌فروشی؛ مشتری با دیدن لینک نمی‌خرد.", ...reasons],
    };
  }
  if (stale) return { level: "check", title: "اول نرخ امروز را وارد کن", reasons };
  if (kinds.has("estimated-shipping")) return { level: "check", title: "اول کرایه را استعلام کن", reasons };
  if (percentOff >= GOOD_SALE_PERCENT && sale.profit >= settings.minProfitToman) {
    return { level: "good", title: "ارزش سفارش و پست حراج دارد", reasons };
  }
  if (r.originalGoodsToman !== null && percentOff < GOOD_SALE_PERCENT) {
    return { level: "ok", title: percentOff > 0 ? "حراج کوچک؛ قابل فروش" : "قابل فروش، ولی حراج نیست", reasons };
  }
  return { level: "ok", title: "قابل فروش", reasons };
}
