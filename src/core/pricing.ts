// قاعده‌های قیمت فروش. همه‌ی مبالغ تومان و عدد صحیح‌اند.

import type { Margin, MarginTier, PricingSettings, SaleRounding } from "./model.ts";
import type { AppliedMargin, AppliedTier, SalePricing } from "./studio.ts";

/** سودی که کاربر برای کالا یا دسته گذاشته؛ اگر هیچ‌کدام نیست، پله‌ها. */
export type MarginChoice =
  | { source: "product"; margin: Margin }
  | { source: "category"; margin: Margin }
  | { source: "tier" };

/** درصدی (به صدم درصد) از یک مبلغ، رو به بالا به تومان، تا سود هیچ‌وقت کمتر از درصد نشود. */
export function percentOf(toman: number, bp: number): number {
  return Math.ceil((toman * bp) / 10_000);
}

const MILLION = 1_000_000;

/**
 * کوچک‌ترین عدد ≥ مبلغ که با الگو جور است.
 * «490-990»: ختم به ۴۹۰٬۰۰۰ یا ۹۹۰٬۰۰۰ (مثل ۶٬۴۹۰٬۰۰۰ یا ۶٬۹۹۰٬۰۰۰).
 * «990»: فقط ختم به ۹۹۰٬۰۰۰.
 */
export function roundUpSalePrice(toman: number, pattern: SaleRounding): number {
  const endings = pattern === "490-990" ? [490_000, 990_000] : [990_000];
  const base = Math.floor(toman / MILLION) * MILLION;
  for (const millions of [base, base + MILLION]) {
    for (const ending of endings) {
      if (millions + ending >= toman) return millions + ending;
    }
  }
  throw new Error("unreachable");
}

/** بزرگ‌ترین عدد ≤ مبلغ که با الگو جور است؛ قرینه‌ی roundUpSalePrice. */
export function roundDownSalePrice(toman: number, pattern: SaleRounding): number {
  const endings = pattern === "490-990" ? [990_000, 490_000] : [990_000];
  const base = Math.floor(toman / MILLION) * MILLION;
  for (const millions of [base, base - MILLION]) {
    if (millions < 0) break;
    for (const ending of endings) {
      if (millions + ending <= toman) return millions + ending;
    }
  }
  return 0;
}

/**
 * سقف قیمت فروش: مبلغ کالا بدون تخفیف (قیمت خط‌خورده × نرخ)، رُند رو به پایین.
 * مشتری‌ای که لینک را باز کند، نباید ببیند گران‌تر از قیمت بی‌حراج خود کالا می‌فروشی.
 * استثنا: اگر زیر سقف، کف سود نمی‌ماند، کف سود حفظ می‌شود (aboveOriginal).
 */
export function capAtOriginal(
  sale: SalePricing,
  originalGoodsToman: number,
  settings: PricingSettings,
): SalePricing & { aboveOriginal: boolean } {
  const ceiling = roundDownSalePrice(originalGoodsToman, settings.saleRounding);
  if (sale.salePrice <= ceiling) return { ...sale, aboveOriginal: false };
  const withFloor = roundUpSalePrice(sale.landedCost + settings.minProfitToman, settings.saleRounding);
  const price = Math.max(ceiling, Math.min(sale.salePrice, withFloor));
  const profit = price - sale.landedCost;
  return {
    ...sale,
    salePrice: price,
    profit,
    realMarginPercent: (profit / price) * 100,
    roundingGain: 0,
    cappedAtOriginal: price < sale.salePrice,
    aboveOriginal: price > ceiling,
  };
}

/** پله‌ای که قیمت تمام‌شده در آن است، با کف پله؛ مرز هر پله جزو همان پله است. */
export function tierFor(landedCost: number, tiers: MarginTier[]): AppliedTier {
  const i = tiers.findIndex((t) => t.upToToman === null || landedCost <= t.upToToman);
  if (i < 0) throw new Error("پله‌ی آخر باید بی‌سقف باشد");
  return { ...tiers[i]!, fromToman: tiers[i - 1]?.upToToman ?? 0 };
}

/**
 * از قیمت روش تا قیمت فروش: هزینه‌های جانبی، سود، و رُند کردن رو به بالا.
 * سود اختصاصی کالا همان است که کاربر نوشته. سود دسته و پله‌ها سود اضافه‌ی تخفیف و کف سود می‌گیرند.
 */
export function priceSale(
  routePrice: number,
  choice: MarginChoice,
  discounted: boolean,
  settings: PricingSettings,
): SalePricing {
  const sideCosts = {
    fixed: settings.fixedSideCostToman,
    riskReserve: percentOf(routePrice, settings.riskReserveBp),
  };
  const landedCost = routePrice + sideCosts.fixed + sideCosts.riskReserve;

  const tier = choice.source === "tier" ? tierFor(landedCost, settings.marginTiers) : undefined;
  const base: Margin =
    choice.source === "tier" ? { percentBp: tier!.percentBp, fixedToman: 0 } : choice.margin;
  const byRule = choice.source !== "product";
  const discountExtraBp = byRule && discounted ? settings.discountExtraBp : 0;
  const markup = percentOf(landedCost, base.percentBp + discountExtraBp) + base.fixedToman;
  const floorApplied = byRule && markup < settings.minProfitToman;

  const beforeRounding = landedCost + (floorApplied ? settings.minProfitToman : markup);
  const salePrice = roundUpSalePrice(beforeRounding, settings.saleRounding);
  const profit = salePrice - landedCost;
  const margin: AppliedMargin = {
    source: choice.source,
    ...base,
    discountExtraBp,
    floorApplied,
    ...(tier ? { tier } : {}),
  };
  return {
    sideCosts,
    landedCost,
    margin,
    salePrice,
    profit,
    realMarginPercent: (profit / salePrice) * 100,
    roundingGain: salePrice - beforeRounding,
    cappedAtOriginal: false,
  };
}
