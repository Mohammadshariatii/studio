import type { Category, PurchaseRoute, RouteRate, StudioStore } from "./model.ts";
import { seedCategories, seedRouteRates, seedRoutes } from "./seed.ts";

/** ذخیره‌سازی در حافظه‌ی موقت، با داده‌ی اولیه؛ برای تست‌ها. */
export function createMemoryStore(): StudioStore {
  const routes: PurchaseRoute[] = structuredClone(seedRoutes);
  const categories: Category[] = structuredClone(seedCategories);
  const rates: RouteRate[] = structuredClone(seedRouteRates);

  return {
    listRoutes: () => routes,
    listCategories: () => categories,
    latestRouteRate(routeId, onOrBefore) {
      return rates
        .filter((r) => r.routeId === routeId && r.date <= onOrBefore)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
    },
  };
}
