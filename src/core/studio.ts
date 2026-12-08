import type { RouteRate, StudioStore } from "./model.ts";
import { toMinorUnits } from "./numbers.ts";
import { tehranDate } from "./dates.ts";

export interface StudioDeps {
  store: StudioStore;
  clock: () => Date;
}

export interface PriceInput {
  /** قیمت مبدأ همان‌طور که کاربر تایپ کرده (لیر). */
  sourcePrice: string;
  categoryId: string;
  /** وزن به کیلو، همان‌طور که کاربر تایپ کرده؛ اگر خالی است، وزن پیش‌فرض دسته. */
  weightKg?: string;
}

/** قیمت‌گذاری یک کالا با یک روش خرید. همه‌ی مبالغ تومان و عدد صحیح‌اند. */
export interface RoutePricing {
  routeId: string;
  routeName: string;
  /** نرخ روشی که حساب با آن انجام شد. */
  routeRate: Pick<RouteRate, "toman" | "date">;
  /** قیمت مبدأ × نرخ روش، رو به پایین به تومان. فقط برای نمایش ریز قیمت. */
  goodsToman: number;
  /** کرایه، رو به پایین به تومان؛ برای دسته‌ی استعلامی null. */
  shippingFee: number | null;
  /**
   * قیمت روش: (قیمت مبدأ × نرخ روش + کرایه) رُندشده رو به پایین طبق قاعده‌ی روش،
   * با حساب دقیق و بدون رُند کردن اجزا. تا کرایه معلوم نیست null.
   */
  routePrice: number | null;
  /** دسته‌ی استعلامی که کرایه‌اش هنوز وارد نشده. */
  awaitingShippingQuote: boolean;
}

// حساب داخلی به «هزارم تومان» و عدد صحیح است، تا خطای اعشار پیش نیاید.
const MILLI = 1000;
const toWholeToman = (milli: number) => Math.floor(milli / MILLI);

export function createStudio({ store, clock }: StudioDeps) {
  return {
    listCategories: () => store.listCategories(),

    priceProduct(input: PriceInput) {
      const today = tehranDate(clock());
      const kurus = toMinorUnits(input.sourcePrice, 2);
      const category = store.listCategories().find((c) => c.id === input.categoryId);
      if (!category) throw new Error(`دسته‌ی ناشناخته: ${input.categoryId}`);
      const weightGrams = input.weightKg?.trim()
        ? toMinorUnits(input.weightKg, 3)
        : category.defaultWeightGrams;

      const routes: RoutePricing[] = store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          // ticket ۰۹: وقتی چند روش هست، خطای یک روش نباید قیمت بقیه را خراب کند.
          const rate = store.latestRouteRate(route.id, today);
          if (!rate) throw new Error(`برای «${route.name}» هیچ نرخی ثبت نشده`);
          const tariff = route.tariffs[category.id];
          if (!tariff) throw new Error(`«${route.name}» برای «${category.name}» تعرفه ندارد`);

          // کوروش × تومان‌برای‌هر‌لیر = صدم تومان؛ × ۱۰ = هزارم تومان.
          const goodsMilli = kurus * rate.toman * 10;
          const base = {
            routeId: route.id,
            routeName: route.name,
            routeRate: { toman: rate.toman, date: rate.date },
            goodsToman: toWholeToman(goodsMilli),
          };
          if (tariff.kind === "quote") {
            return { ...base, shippingFee: null, routePrice: null, awaitingShippingQuote: true };
          }
          let shippingMilli: number;
          if (tariff.kind === "per-item") {
            shippingMilli = tariff.tomanPerItem * MILLI;
          } else {
            if (weightGrams === undefined) throw new Error(`وزن «${category.name}» معلوم نیست`);
            shippingMilli = tariff.tomanPerKg * weightGrams; // تومان‌برای‌هر‌کیلو × گرم = هزارم تومان
          }
          const step = route.roundDownTo * MILLI;

          return {
            ...base,
            shippingFee: toWholeToman(shippingMilli),
            routePrice: toWholeToman(Math.floor((goodsMilli + shippingMilli) / step) * step),
            awaitingShippingQuote: false,
          };
        });
      return { routes };
    },
  };
}
