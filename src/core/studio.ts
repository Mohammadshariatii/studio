import type { RouteRate, StudioStore } from "./model.ts";
import { toMinorUnits } from "./numbers.ts";
import { UserError } from "./errors.ts";
import { daysBetween, tehranDate } from "./dates.ts";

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
  warnings: PricingWarning[];
}

/** هشدار ساخت‌یافته‌ی قیمت‌گذاری، با شدت و متن فارسی آماده‌ی نمایش. */
export type PricingWarning = {
  kind: "stale-route-rate";
  severity: "red" | "orange";
  ageDays: number;
  message: string;
};

/** آخرین نرخ یک روش فعال و سنش. */
export interface RouteRateStatus {
  routeId: string;
  routeName: string;
  latest: RouteRate | undefined;
  ageDays: number | null;
  warning?: PricingWarning;
}

const faNumber = new Intl.NumberFormat("fa-IR");

// حساب داخلی به «هزارم تومان» و عدد صحیح است، تا خطای اعشار پیش نیاید.
const MILLI = 1000;
const toWholeToman = (milli: number) => Math.floor(milli / MILLI);

export function createStudio({ store, clock }: StudioDeps) {
  return {
    listCategories: () => store.listCategories(),

    /** آخرین نرخ هر روش فعال و سن آن به روز (به وقت تهران). */
    routeRateStatus(): RouteRateStatus[] {
      const today = tehranDate(clock());
      return store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          const latest = store.latestRouteRate(route.id, today);
          const warning = latest && staleRateWarning(latest.date, today);
          return {
            routeId: route.id,
            routeName: route.name,
            latest,
            ageDays: latest ? daysBetween(latest.date, today) : null,
            ...(warning ? { warning } : {}),
          };
        });
    },

    /** تاریخچه‌ی نرخ‌های یک روش، جدیدترین اول؛ همه نگه داشته می‌شوند، اینجا فقط تعداد آخرشان. */
    routeRateHistory: (routeId: string, limit = 10) => store.listRouteRates(routeId, limit),

    /** نرخ روش امروز (به وقت تهران) را ثبت می‌کند. */
    setRouteRate(routeId: string, rawToman: string) {
      if (!store.listRoutes().some((r) => r.id === routeId && r.active)) {
        throw new UserError(`روش خرید فعالی با این شناسه نیست: ${routeId}`);
      }
      const toman = toMinorUnits(rawToman, 0);
      if (toman <= 0) throw new UserError("نرخ باید بیشتر از صفر باشد.");
      store.saveRouteRate({ routeId, date: tehranDate(clock()), toman });
    },

    priceProduct(input: PriceInput) {
      const today = tehranDate(clock());
      const kurus = toMinorUnits(input.sourcePrice, 2);
      const category = store.listCategories().find((c) => c.id === input.categoryId);
      if (!category) throw new UserError(`دسته‌ی ناشناخته: ${input.categoryId}`);
      const weightGrams = input.weightKg?.trim()
        ? toMinorUnits(input.weightKg, 3)
        : category.defaultWeightGrams;

      const routes: RoutePricing[] = store
        .listRoutes()
        .filter((r) => r.active)
        .map((route) => {
          // ticket ۰۹: وقتی چند روش هست، خطای یک روش نباید قیمت بقیه را خراب کند.
          const rate = store.latestRouteRate(route.id, today);
          if (!rate) throw new UserError(`برای «${route.name}» هیچ نرخی ثبت نشده`);
          const tariff = route.tariffs[category.id];
          if (!tariff) throw new UserError(`«${route.name}» برای «${category.name}» تعرفه ندارد`);

          // کوروش × تومان‌برای‌هر‌لیر = صدم تومان؛ × ۱۰ = هزارم تومان.
          const goodsMilli = kurus * rate.toman * 10;
          const base = {
            routeId: route.id,
            routeName: route.name,
            routeRate: { toman: rate.toman, date: rate.date },
            goodsToman: toWholeToman(goodsMilli),
            warnings: [staleRateWarning(rate.date, today)].filter((w) => w !== undefined),
          };
          if (tariff.kind === "quote") {
            return { ...base, shippingFee: null, routePrice: null, awaitingShippingQuote: true };
          }
          let shippingMilli: number;
          if (tariff.kind === "per-item") {
            shippingMilli = tariff.tomanPerItem * MILLI;
          } else {
            if (weightGrams === undefined) throw new UserError(`وزن «${category.name}» معلوم نیست`);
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

function staleRateWarning(rateDate: string, today: string): PricingWarning | undefined {
  const ageDays = daysBetween(rateDate, today);
  if (ageDays <= 0) return undefined;
  return {
    kind: "stale-route-rate",
    severity: "red",
    ageDays,
    message: `نرخ امروز وارد نشده؛ آخرین نرخ مال ${faNumber.format(ageDays)} روز پیش است.`,
  };
}
