import type { StudioStore } from "./model.ts";
import { toMinorUnits } from "./numbers.ts";

export interface StudioDeps {
  store: StudioStore;
  clock: () => Date;
}

export interface PriceInput {
  /** قیمت مبدأ همان‌طور که کاربر تایپ کرده (لیر). */
  sourcePrice: string;
  category: string;
  /** وزن به کیلو، همان‌طور که کاربر تایپ کرده؛ اگر خالی است، وزن پیش‌فرض دسته. */
  weightKg?: string;
}

export interface RoutePricing {
  routeId: string;
  routeName: string;
  /** نرخ روشی که حساب با آن انجام شد. */
  rate: { toman: number; date: string };
  /** قیمت مبدأ × نرخ روش، به تومان (ممکن است کسری باشد). */
  goodsToman: number;
  /** کرایه به تومان (ممکن است کسری باشد، چون کیلویی به نسبت وزن است)؛ برای دسته‌ی استعلامی null. */
  shipping: number | null;
  /** قیمت روش: (مبلغ کالا + کرایه) رُندشده رو به پایین طبق قاعده‌ی روش؛ تا کرایه معلوم نیست null. */
  routePrice: number | null;
  /** دسته‌ی استعلامی که کرایه‌اش هنوز وارد نشده. */
  awaitingShippingQuote: boolean;
}

export function createStudio({ store, clock }: StudioDeps) {
  return {
    listCategories: () => store.listCategories(),

    priceProduct(input: PriceInput) {
      const today = clock().toISOString().slice(0, 10);
      const kurus = toMinorUnits(input.sourcePrice, 2);
      const category = store.listCategories().find((c) => c.id === input.category);
      if (!category) throw new Error(`دسته‌ی ناشناخته: ${input.category}`);
      const weightGrams = input.weightKg?.trim()
        ? toMinorUnits(input.weightKg, 3)
        : category.defaultWeightGrams;

      const routes: RoutePricing[] = store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          const rate = store.latestRouteRate(route.id, today);
          if (!rate) throw new Error(`برای «${route.name}» هیچ نرخی ثبت نشده`);
          const tariff = route.tariffs[category.id];
          if (!tariff) throw new Error(`«${route.name}» برای «${category.name}» تعرفه ندارد`);

          // همه‌ی حساب‌ها به «هزارم تومان» و عدد صحیح، تا خطای اعشار پیش نیاید.
          const goodsMilli = kurus * rate.toman * 10;
          const base = {
            routeId: route.id,
            routeName: route.name,
            rate: { toman: rate.toman, date: rate.date },
            goodsToman: goodsMilli / 1000,
          };
          if (tariff.kind === "quote") {
            return { ...base, shipping: null, routePrice: null, awaitingShippingQuote: true };
          }
          let shippingMilli: number;
          if (tariff.kind === "per-item") {
            shippingMilli = tariff.tomanPerItem * 1000;
          } else {
            if (weightGrams === undefined) throw new Error(`وزن «${category.name}» معلوم نیست`);
            shippingMilli = tariff.tomanPerKg * weightGrams;
          }
          const step = route.roundDownTo * 1000;

          return {
            ...base,
            shipping: shippingMilli / 1000,
            routePrice: (Math.floor((goodsMilli + shippingMilli) / step) * step) / 1000,
            awaitingShippingQuote: false,
          };
        });
      return { routes };
    },
  };
}
