// قاعده‌های قیمت فروش. همه‌ی مبالغ تومان و عدد صحیح‌اند.

import type { Margin, PricingSettings, SaleRounding } from "./model.ts";
import type { SalePricing } from "./studio.ts";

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

/** از قیمت روش تا قیمت فروش: هزینه‌های جانبی، سود، و رُند کردن رو به بالا. */
export function priceSale(routePrice: number, margin: Margin, settings: PricingSettings): SalePricing {
  const sideCosts = {
    fixed: settings.fixedSideCostToman,
    riskReserve: percentOf(routePrice, settings.riskReserveBp),
  };
  const landedCost = routePrice + sideCosts.fixed + sideCosts.riskReserve;
  const beforeRounding = landedCost + percentOf(landedCost, margin.percentBp) + margin.fixedToman;
  const salePrice = roundUpSalePrice(beforeRounding, settings.saleRounding);
  const profit = salePrice - landedCost;
  return {
    sideCosts,
    landedCost,
    salePrice,
    profit,
    realMarginPercent: (profit / salePrice) * 100,
    roundingGain: salePrice - beforeRounding,
  };
}
