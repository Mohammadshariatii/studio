import { emptyShop } from "./story.ts";
import type { Category, MarketRate, Order, PurchaseRoute, Quote, RouteRate, StoredProduct, StudioStore } from "./model.ts";
import { seedCategories, seedRouteRates, seedRoutes, seedSettings } from "./seed.ts";

/** ذخیره‌سازی در حافظه‌ی موقت، با داده‌ی اولیه؛ برای تست‌ها. */
export function createMemoryStore(): StudioStore {
  const routes: PurchaseRoute[] = structuredClone(seedRoutes);
  const categories: Category[] = structuredClone(seedCategories);
  const rates: RouteRate[] = structuredClone(seedRouteRates);

  let settings = structuredClone(seedSettings);
  let products: StoredProduct[] = [];
  let nextId = 1;
  const seen = new Map<string, Map<string, number>>();
  const market = new Map<string, MarketRate>();
  let shop = { ...emptyShop };
  let orders: Order[] = [];
  let quotes: Quote[] = [];
  let nextQuote = 1;
  let nextOrder = 1;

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
    insertProduct(p) {
      const id = nextId++;
      products.push(structuredClone({ ...p, id }));
      return id;
    },
    replaceProduct(p) {
      products = products.map((x) => (x.id === p.id ? structuredClone(p) : x));
    },
    deleteProduct(id) {
      products = products.filter((x) => x.id !== id);
    },
    getProduct: (id) => structuredClone(products.find((x) => x.id === id)),
    listProducts: () =>
      structuredClone(products).sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.id - a.id),
    insertOrder(o) {
      const id = nextOrder++;
      orders.push({ ...o, id });
      return id;
    },
    listOrders: () => orders.map((o) => ({ ...o })).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id),
    setOrderStatus(id, status) {
      orders = orders.map((o) => (o.id === id ? { ...o, status } : o));
    },
    insertQuote(q) {
      const id = nextQuote++;
      quotes.push({ ...q, id });
      return id;
    },
    listQuotes: () => quotes.map((q) => ({ ...q })).sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id),
    deleteQuote(id) {
      quotes = quotes.filter((q) => q.id !== id);
    },
    saveCategoryWeight(categoryId, grams) {
      const c = categories.find((x) => x.id === categoryId);
      if (c) c.defaultWeightGrams = grams;
    },
    addOrderPayment(id, amount) {
      orders = orders.map((o) => (o.id === id ? { ...o, paid: o.paid + amount } : o));
    },
    deleteOrder(id) {
      orders = orders.filter((o) => o.id !== id);
    },
    getShop: () => ({ ...shop }),
    saveShop(next) {
      shop = { ...next };
    },
    saveMarketRate(rate) {
      market.set(rate.day, { ...rate });
    },
    listMarketRates: (limit) =>
      [...market.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit).map((r) => ({ ...r })),
    recordPriceSeen(key, day, priceKurus) {
      if (!seen.has(key)) seen.set(key, new Map());
      seen.get(key)!.set(day, priceKurus);
    },
    listPriceSeen: (key, limit) =>
      [...(seen.get(key) ?? [])]
        .map(([day, priceKurus]) => ({ day, priceKurus }))
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, limit),
  };
}
