import type { Category, PurchaseRoute, RouteRate, StudioStore } from "./model.ts";
import { seedCategories, seedRouteRates, seedRoutes, seedSettings } from "./seed.ts";

/** ذخیره‌سازی در حافظه‌ی موقت، با داده‌ی اولیه؛ برای تست‌ها. */
export function createMemoryStore(): StudioStore {
  const routes: PurchaseRoute[] = structuredClone(seedRoutes);
  const categories: Category[] = structuredClone(seedCategories);
  const rates: RouteRate[] = structuredClone(seedRouteRates);

  let settings = structuredClone(seedSettings);

  return {
    getSettings: () => structuredClone(settings),
    saveSettings(next) {
      settings = structuredClone(next);
    },
    saveCategoryMargin(categoryId, margin) {
      const c = categories.find((x) => x.id === categoryId);
      if (!c) return;
      if (margin) c.margin = { ...margin };
      else delete c.margin;
    },
    listRoutes: () => routes,
    listCategories: () => categories,
    latestRouteRate(routeId, onOrBefore) {
      return rates
        .filter((r) => r.routeId === routeId && r.date <= onOrBefore)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
    },
    listRouteRates(routeId, limit) {
      return rates
        .filter((r) => r.routeId === routeId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, limit)
        .map((r) => ({ ...r }));
    },
    saveRouteRate(rate) {
      const i = rates.findIndex((r) => r.routeId === rate.routeId && r.date === rate.date);
      if (i >= 0) rates.splice(i, 1);
      rates.push({ ...rate });
    },
  };
}
