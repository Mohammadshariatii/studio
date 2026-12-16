import { bestSizes, parseProductFacts, productInsights } from "../core/insights.ts";
import { listingPreset, parseSimilarCards, type SaleFind } from "../core/similar.ts";
import { buildStory } from "../core/story.ts";
import { UserError } from "../core/errors.ts";
import type { createStudio } from "../core/studio.ts";
import { draftOf, emptyDraft, liraValue, readDraft, toProductInput, type ProductDraft } from "./draft.ts";
import type { OrderForm, OrdersView, PageState } from "./page.ts";

type Studio = ReturnType<typeof createStudio>;

/** راه‌های باز شدن میز کار (صفحه‌ی اصلی قیمت‌گذاری). */
export type WorkbenchEntry =
  /** کاربر فرم را فرستاد («حساب کن»). */
  | { kind: "form"; draft: ProductDraft }
  /** باز کردن کالای ذخیره‌شده برای دیدن یا ویرایش؛ حساب با نرخ امروز. */
  | { kind: "edit"; productId: number }
  /** افزونه‌ی Chrome با مقدارهای خوانده‌شده از صفحه‌ی Trendyol (پارامترهای آدرس). */
  | { kind: "extension"; params: URLSearchParams }
  /** صفحه‌ی خالی. */
  | { kind: "blank" };

export interface WorkbenchDeps {
  studio: Studio;
  /** وضعیت‌هایی که فقط سرور می‌داند: پشتیبان و خطای نرخ بازار. */
  status: () => Pick<PageState, "backup" | "marketError" | "demo">;
  /** آخرین فرم «پیدا کردن حراج»، برای فیلتر اول فهرستی که افزونه می‌آورد. */
  lastFind: () => SaleFind | undefined;
}

/**
 * میز کار: هر صفحه‌ای که با یک پیش‌نویس کالا سروکار دارد، اینجا سرهم می‌شود
 * (حساب قیمت، نظر استودیو، کالاهای مشابه، استوری، ذخیره). سرور فقط درخواست را می‌خواند و جواب را می‌فرستد.
 */
export function createWorkbench({ studio, status, lastFind }: WorkbenchDeps) {
  function base(): PageState {
    return {
      ...status(),
      categories: studio.listCategories(),
      settings: studio.getSettings(),
      rates: studio.routeRateStatus().map((s) => ({ ...s, history: studio.routeRateHistory(s.routeId) })),
      values: emptyDraft(),
    };
  }

  /** پیش‌نویس را حساب می‌کند؛ خطای ورودی کاربر به پیام تبدیل می‌شود. */
  function price(draft: ProductDraft): Pick<PageState, "routes" | "error"> {
    try {
      return { routes: studio.priceProduct(draft).routes };
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      return { error: e.message };
    }
  }

  /** صفحه‌ی اصلی؛ برای کالای ذخیره‌شده‌ای که نیست، undefined. */
  function open(entry: WorkbenchEntry): PageState | undefined {
    const state = base();
    // سابقه‌ی قیمت همین کالا (روزهای قبل)، برای «تخفیف واقعی یا ظاهری».
    let priceHistory: { daysAgo: number; price: number }[] | undefined;

    if (entry.kind === "form") {
      state.values = entry.draft;
      Object.assign(state, price(state.values));
    } else if (entry.kind === "edit") {
      const product = studio.getProduct(entry.productId);
      if (!product) return undefined;
      state.values = draftOf(product);
      Object.assign(state, price(state.values));
    } else if (entry.kind === "extension") {
      const values = readDraft(entry.params);
      state.values = values;
      // «note» آدرس پیام افزونه است، نه یادداشت کالا؛ نباید با کالا ذخیره شود.
      values.note = "";
      if (!values.bestSizes && values.facts) values.bestSizes = bestSizes(parseProductFacts(values.facts));
      const note = entry.params.get("note");
      if (note) state.note = note;
      // فقط قیمتی که افزونه از خود صفحه خوانده ثبت می‌شود، نه عددی که کاربر تایپ کرده.
      if (values.link && values.sourcePrice) {
        priceHistory = studio.priceHistory(values.link);
        studio.notePrice(values.link, values.sourcePrice);
      }
      // اگر همین کالا قبلاً ذخیره شده، عکس‌ها و نشانه‌هایش تازه می‌شوند (برای استوری از «کالاها»).
      if (values.link) studio.refreshExtra(values.link, { brand: values.brand, images: values.images, facts: values.facts });
      // بدون دسته‌ی حدس‌زده، حساب نمی‌شود تا قیمت اشتباهِ مطمئن‌نما نشان داده نشود.
      if (values.sourcePrice && values.categoryId) Object.assign(state, price(values));
      else if (!values.categoryId) values.categoryId = "";
    }

    const values = state.values;
    if (values.similar) state.similar = studio.compareSimilar(parseSimilarCards(values.similar));
    // افزونه روی صفحه‌ی جست‌وجو یا حراج (نه صفحه‌ی کالا) فقط کارت‌ها را می‌فرستد.
    if (values.source) state.listing = listingPreset(values.source, lastFind());
    // نظر استودیو درباره‌ی کالا: فروشنده، تقاضا، سایز و برند مشابه ارزان‌تر.
    if (values.facts || state.similar?.length || priceHistory?.length) {
      const route = state.routes?.find((r) => r.sale) ?? state.routes?.[0];
      const insights = productInsights(parseProductFacts(values.facts || "{}"), {
        brand: values.brand,
        categoryId: values.categoryId,
        salePrice: route?.sale?.salePrice ?? null,
        similar: state.similar,
        ...(priceHistory ? { priceHistory } : {}),
        ...liraValue("sourcePrice", values.sourcePrice),
        ...liraValue("originalPrice", values.originalPrice),
      });
      if (insights.length) state.insights = insights;
    }
    return state;
  }

  /** صفحه‌ی ساخت استوری برای یک پیش‌نویس؛ بدون قیمت فروش، به قیمت‌گذاری با پیام برمی‌گردد. */
  function story(draft: ProductDraft): PageState {
    const priced = price(draft);
    const route = priced.routes?.find((r) => r.sale);
    if (!route?.sale) {
      return { ...base(), values: draft, ...priced, error: priced.error ?? "برای استوری اول قیمت فروش لازم است (کرایه‌ی این کالا استعلامی است)." };
    }
    const facts = parseProductFacts(draft.facts || "{}");
    // خط خورده فقط برای تخفیف واقعی: نظر استودیو «واقعی» است، یا سابقه ندارد و خودت تیک «تخفیف خورده» زده‌ای.
    const discount = productInsights(facts, {
      priceHistory: draft.link ? studio.priceHistory(draft.link) : [],
      ...liraValue("sourcePrice", draft.sourcePrice),
      ...liraValue("originalPrice", draft.originalPrice),
    }).find((x) => x.topic === "discount");
    const real = !!route.beforeDiscount && !!discount && (discount.tone === "good" || (discount.tone === "info" && draft.discounted));
    const built = buildStory({
      brand: draft.brand,
      title: draft.title,
      categoryName: studio.listCategories().find((c) => c.id === draft.categoryId)?.name,
      salePrice: route.sale.salePrice,
      ...(real ? { before: route.beforeDiscount! } : {}),
      facts,
      images: draft.images.split(/\s+/).filter(Boolean),
      shop: studio.getShop(),
    });
    return { ...base(), page: "story", story: built };
  }

  /** استوری کالای ذخیره‌شده؛ بدون کالا، فهرست کالاها برای انتخاب. برای کالایی که نیست، undefined. */
  function storyOf(productId: number | undefined): PageState | undefined {
    if (productId === undefined) return { ...base(), page: "story", storyPick: studio.listProducts() };
    const product = studio.getProduct(productId);
    return product ? story(draftOf(product)) : undefined;
  }

  /** پیش‌نویس را ذخیره می‌کند (کالای تازه یا ویرایش)؛ با خطای کاربر، صفحه‌ی همان فرم با پیام. */
  function save(draft: ProductDraft): { saved: true } | { saved: false; page: PageState } {
    const product = toProductInput(draft);
    try {
      if (draft.productId) studio.updateProduct(Number(draft.productId), product);
      else studio.saveProduct(product);
      return { saved: true };
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      return { saved: false, page: { ...base(), values: draft, error: e.message } };
    }
  }

  /**
   * صفحه‌ی «سفارش‌ها»: فهرست با پیام آماده‌ی هر مشتری، جمع ماه و پیام واسطه.
   * view=customers: فهرست مشتری‌ها؛ customer: فقط سفارش‌های یک مشتری.
   */
  function orders(
    extra: Pick<OrdersView, "form" | "error" | "notice"> = {},
    opts: { view?: "orders" | "customers"; customer?: string } = {},
  ): PageState {
    const customers = studio.customers();
    const list = studio
      .listOrders(opts.customer ? { customer: opts.customer } : {})
      .map((o) => ({ ...o, message: studio.customerMessage(o.id) }));
    const who = opts.customer ? customers.find((c) => c.key === opts.customer) : undefined;
    return {
      ...base(),
      page: "orders",
      orders: {
        list,
        view: opts.view ?? "orders",
        ...(opts.view === "customers" ? { customers } : {}),
        ...(who ? { customer: { key: who.key, name: who.name } } : {}),
        names: [...new Set(customers.map((c) => c.name))],
        month: studio.monthSummary(),
        message: studio.intermediaryMessage(),
        ...extra,
      },
    };
  }

  /**
   * فرم سفارش تازه با قیمت فروش و تمام‌شده‌ی همین لحظه. کالای ذخیره‌شده‌ای که نیست: undefined.
   * بدون قیمت فروش (کرایه‌ی استعلامی یا ورودی اشتباه)، به قیمت‌گذاری با پیام برمی‌گردد.
   */
  function orderForm(from: { kind: "product"; productId: number } | { kind: "draft"; draft: ProductDraft }): PageState | undefined {
    let draft: ProductDraft;
    if (from.kind === "product") {
      const product = studio.getProduct(from.productId);
      if (!product) return undefined;
      draft = draftOf(product);
    } else draft = from.draft;
    let priced: { salePrice: number; landedCost: number };
    try {
      priced = studio.orderDraft(toProductInput(draft).input);
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      return { ...open({ kind: "form", draft })!, error: e.message };
    }
    return orders({
      form: {
        title: draft.title,
        link: draft.link,
        categoryId: draft.categoryId,
        customer: "",
        contact: "",
        size: "",
        color: "",
        quantity: "1",
        salePrice: String(priced.salePrice),
        landedCost: priced.landedCost,
        deposit: "",
        note: draft.note,
      },
    });
  }

  /** ثبت سفارش از فرم؛ با خطای کاربر، همان فرم با پیام. */
  function placeOrder(params: URLSearchParams): { saved: true } | { saved: false; page: PageState } {
    const get = (k: string) => params.get(k) ?? "";
    const form: OrderForm = {
      title: get("title"),
      link: get("link"),
      categoryId: get("categoryId"),
      customer: get("customer"),
      contact: get("contact"),
      size: get("size"),
      color: get("color"),
      quantity: get("quantity"),
      salePrice: get("salePrice"),
      landedCost: Math.max(0, Number(get("landedCost")) || 0),
      deposit: get("deposit"),
      note: get("note"),
    };
    try {
      studio.createOrder(form);
      return { saved: true };
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      return { saved: false, page: orders({ form, error: e.message }) };
    }
  }

  return { base, price, open, story, storyOf, save, orders, orderForm, placeOrder };
}

export type Workbench = ReturnType<typeof createWorkbench>;
