import { describe, expect, it } from "vitest";
import { brandMatcher, createIranMarket, IRAN_SOURCE_NAMES, iranQuery, parseEmalls, parseShikpoush, parseTorob, parseTurkeykala, searchIran, summarize } from "../src/core/iran-market.ts";

describe("جست‌وجوی همین کالا در ترب", () => {
  it("برند و کد مدل (کلمه‌ی حروف بزرگ یا عدددار) از اسم Trendyol", () => {
    expect(iranQuery({ brand: "U.S. Polo Assn.", title: "BELO 5PR Haki Erkek Sneaker", categoryName: "کفش" })).toBe(
      "U.S. Polo Assn. BELO 5PR",
    );
  });

  it("اسم بی‌کد مدل: برند و نوع کالا به فارسی، از اسم Trendyol", () => {
    expect(iranQuery({ brand: "Pierre Cardin", title: "Siyah Slim Fit Basic Sweatshirt", categoryName: "بافت و ژاکت" })).toBe(
      "Pierre Cardin سویشرت",
    );
    expect(iranQuery({ brand: "Tommy Hilfiger", title: "Erkek Lacivert Kaban", categoryName: "کاپشن" })).toBe("Tommy Hilfiger پالتو");
  });

  it("نوع کالا در اسم نیست: کلمه‌ی اول اسم دسته", () => {
    expect(iranQuery({ brand: "Xyzbrand", title: "Siyah Model", categoryName: "بافت و ژاکت" })).toBe("Xyzbrand بافت");
  });

  it("برند تکراری در اسم دوباره نمی‌آید", () => {
    expect(iranQuery({ brand: "Tudors", title: "Tudors Erkek Kazak 2310", categoryName: "بافت" })).toBe("Tudors 2310");
  });

  it("بی‌برند و بی‌کد: فقط اسم", () => {
    expect(iranQuery({ brand: "", title: "Kadın Elbise", categoryName: "لباس" })).toBe("Kadın Elbise");
  });
});

const torob = {
  results: [
    { is_adv: true, price: 14_500_000, name1: "کفش زنانه EXXY 5PR", name2: "", shop_text: "در گالری", web_client_absolute_url: "/p/a/", image_url: "https://img/a.jpg" },
    { is_adv: false, price: 23_220_000, name1: "اسنیکر مردانه KHAKI BELO 5PR U.S. Polo Assn.", name2: "", shop_text: "در ایران هفت هشت", web_client_absolute_url: "/p/b/x/", image_url: "https://img/b.jpg" },
    { is_adv: false, price: 17_955_000, name1: "کفش یو اس پولو قهوه ای BELO 5PR اورجینال", name2: "", shop_text: "در ۳ فروشگاه", web_client_absolute_url: "/p/c/", image_url: "" },
    { is_adv: false, price: 24_550_000, name1: "کفش یو اس پولو ELDORADO 5PR", name2: "", shop_text: "در ایران تامی", web_client_absolute_url: "/p/d/", image_url: "" },
    { is_adv: false, price: 0, name1: "ناموجود BELO 5PR", name2: "", shop_text: "", web_client_absolute_url: "/p/e/", image_url: "" },
  ],
};

describe("خواندن نتیجه‌ی ترب", () => {
  const offers = parseTorob(torob, "U.S. Polo Assn. BELO 5PR");

  it("تبلیغ و کالای بی‌قیمت کنار می‌روند", () => {
    expect(offers.map((o) => o.price)).toEqual([23_220_000, 17_955_000, 24_550_000]);
  });

  it("کالایی که همه‌ی کلمه‌های مدل را دارد «همین مدل» است", () => {
    expect(offers.map((o) => o.sameModel)).toEqual([true, true, false]);
  });

  it("برند هر کالا: «یو اس پولو» و «U.S. Polo» هر دو همین برندند", () => {
    expect(offers.map((o) => o.sameBrand)).toEqual([true, true, true]);
  });

  it("پیوند کامل ترب و فروشگاه", () => {
    expect(offers[0]).toMatchObject({ link: "https://torob.com/p/b/x/", shop: "ایران هفت هشت", image: "https://img/b.jpg" });
  });

  it("جواب خراب: فهرست خالی", () => {
    expect(parseTorob({ nope: 1 }, "x")).toEqual([]);
  });
});

describe("همین برند", () => {
  it("برند لاتین با نقطه و فاصله‌ی متفاوت", () => {
    const m = brandMatcher("U.S. Polo Assn.");
    expect(m("کفش US POLO مردانه")).toBe(true);
    expect(m("U.S.Polo Assn. کیف")).toBe(true);
    expect(m("پولوشرت ساده مردانه")).toBe(false);
  });

  it("اسم فارسی برند، با یا بی‌فاصله", () => {
    expect(brandMatcher("U.S. Polo Assn.")("کفش یو اس پولو قهوه ای")).toBe(true);
    expect(brandMatcher("Pierre Cardin")("ست پیژامه پیرکاردین مشکی")).toBe(true);
    expect(brandMatcher("Pierre Cardin")("سویشرت دورس کلاه‌دار")).toBe(false);
  });

  it("برند یک‌کلمه‌ای فقط کلمه‌ی کامل", () => {
    const m = brandMatcher("Kip");
    expect(m("پیراهن Kip مردانه")).toBe(true);
    expect(m("Skipper shirt")).toBe(false);
  });

  it("همان نوع کالا: کلمه‌ی فارسی جست‌وجو در اسمش هست", () => {
    const offers = parseTorob(
      { results: [
        { price: 3_000_000, name1: "سویشرت مردانه پیرکاردین", web_client_absolute_url: "/p/1/" },
        { price: 36_000_000, name1: "ساعت مچی پیرکاردین", web_client_absolute_url: "/p/2/" },
      ] },
      "Pierre Cardin سویشرت",
      "Pierre Cardin",
    );
    expect(offers.map((o) => [o.sameBrand, o.sameKind])).toEqual([[true, true], [true, false]]);
  });

  it("برند از روی متن جست‌وجو هم پیدا می‌شود", () => {
    const offers = parseTorob(
      { results: [
        { price: 3_000_000, name1: "سویشرت پیر کاردین مشکی", shop_text: "در الف", web_client_absolute_url: "/p/1/" },
        { price: 900_000, name1: "سویشرت دورس سه نخ", shop_text: "در ب", web_client_absolute_url: "/p/2/" },
      ] },
      "پیر کاردین سویشرت",
    );
    expect(offers.map((o) => o.sameBrand)).toEqual([true, false]);
  });
});

describe("خلاصه‌ی قیمت‌های ایران", () => {
  it("ارزان‌ترین، وسط و سود تو اگر به همان قیمت بفروشی", () => {
    expect(summarize([17_955_000, 23_220_000, 20_000_000], 13_558_000)).toEqual({
      count: 3,
      lowest: 17_955_000,
      median: 20_000_000,
      profitAtLowest: 4_397_000,
      profitAtMedian: 6_442_000,
    });
  });

  it("تعداد زوج: میانگین دو وسطی", () => {
    expect(summarize([10, 20, 30, 40], 5)!.median).toBe(25);
  });

  it("بدون قیمت: چیزی نیست", () => {
    expect(summarize([], 1)).toBeUndefined();
  });
});

describe("فروشگاه‌های دیگر", () => {
  it("ایمالز: اسم، قیمت تومان با رقم فارسی، پیوند و عکس از صفحه‌ی جست‌وجو", () => {
    const html = `<div class="product-block-parent in" id="prd-in-i1"><div class="item product-block"><div class="prd-ax">
<img src="https://files.emalls.ir/a_thumb3.jpg" alt="x"></div><div class="prd-info"><div class="item-title"><h2>
<a class="prd-name" href="/&#x645;&#x634;&#x62E;&#x635;&#x627;&#x62A;_x~id~1" target="_blank">&#x6A9;&#x6CC;&#x641; &#x627;&#x633;&#x62A;&#x631;&#x627;&#x62F;&#x6CC;&#x648;&#x627;&#x631;&#x6CC;&#x648;&#x633; Stradivarius</a>
</h2></div><div class="price-box"><div class="prd-price"><span>&#x6F1;,&#x6F5;&#x6F8;&#x6F0;,&#x6F0;&#x6F0;&#x6F0;</span></div></div></div></div></div>
<div class="product-block-parent in" id="prd-in-i2"><div class="prd-info"><a class="prd-name" href="/y~id~2">ناموجود</a><div class="prd-price"><span>ناموجود</span></div></div></div>`;
    const [o, ...rest] = parseEmalls(html, "Stradivarius کیف", "Stradivarius");
    expect(rest).toEqual([]);
    expect(o).toMatchObject({
      name: "کیف استرادیواریوس Stradivarius",
      price: 1_580_000,
      link: "https://emalls.ir/مشخصات_x~id~1",
      image: "https://files.emalls.ir/a_thumb3.jpg",
      source: "ایمالز",
      sameBrand: true,
      sameKind: true,
    });
  });

  it("شیک‌پوش: جواب JSON جست‌وجو", () => {
    const json = { products: [
      { name: "کیف دوشی زنانه مشکی استرادیوریوس", price_amount: 12_719_000, url: "https://shikpoush.com/3673-212-400", cover: { small: { url: "https://cdn.shikpoush.com/s.jpg" } } },
      { name: "بی‌قیمت", price_amount: 0, url: "https://shikpoush.com/x" },
    ] };
    expect(parseShikpoush(json, "Stradivarius کیف", "Stradivarius")).toEqual([
      expect.objectContaining({ price: 12_719_000, shop: "شیک‌پوش", source: "شیک‌پوش", image: "https://cdn.shikpoush.com/s.jpg", sameBrand: true }),
    ]);
  });

  it("ترکیه‌کالا: همان کالای Trendyol از روی شماره‌ی کالا «همین کالا» است", () => {
    const json = { data: { data: [
      { name: { fa: "کیف شاپر Stradivarius" }, price: 9_961_821, slug: "کیف-شاپر", sku: "SCR-1-1168376662", images: [{ url: "https://cdn.turkeykala.com/a.jpeg" }] },
      { name: { fa: "کیف دستی Stradivarius" }, price: 9_881_821, slug: "کیف-دستی", sku: "SCR-1-1172001138", images: [] },
    ] } };
    const offers = parseTurkeykala(json, "Stradivarius کیف", "Stradivarius", "1168376662");
    expect(offers[0]).toMatchObject({ link: "https://turkeykala.com/products/کیف-شاپر", price: 9_961_821, exact: true, sameModel: true, source: "ترکیه‌کالا" });
    expect(offers[1]).toMatchObject({ exact: false, image: "" });
  });
});

describe("جست‌وجو در همه‌ی فروشگاه‌ها", () => {
  it("متن جست‌وجو با برند فارسی هم فرستاده می‌شود؛ خطای یک سایت بقیه را خراب نمی‌کند", async () => {
    const asked: string[] = [];
    const fake = (async (url: string) => {
      asked.push(decodeURIComponent(String(url)));
      if (String(url).includes("emalls")) return new Response("", { status: 503 });
      if (String(url).includes("torob")) return Response.json({ results: [] });
      if (String(url).includes("shikpoush")) return Response.json({ products: [] });
      return Response.json({ data: { data: [] } });
    }) as typeof fetch;
    const r = await searchIran({ query: "Pierre Cardin سویشرت", brand: "Pierre Cardin", trendyolId: "123" }, fake);
    expect(r.failed).toEqual(["ایمالز"]);
    expect(asked.some((u) => u.includes("پیر کاردین سویشرت"))).toBe(true);
    expect(asked.some((u) => u.includes("turkeykala") && u.includes("search=123"))).toBe(true);
  });

  it("سایتی که «ربات هستی؟» داد تا نیم ساعت پرسیده نمی‌شود", async () => {
    let torobAsked = 0;
    const fake = (async (url: string) => {
      if (String(url).includes("torob")) {
        torobAsked++;
        return new Response("ربات؟", { status: 490 });
      }
      if (String(url).includes("shikpoush")) return Response.json({ products: [] });
      if (String(url).includes("turkeykala")) return Response.json({ data: { data: [] } });
      return new Response("");
    }) as typeof fetch;
    const t0 = 1_000_000_000_000;
    const first = await searchIran({ query: "Xyz کیف" }, fake, t0);
    expect(first.blocked).toEqual(["ترب"]);
    expect(first.failed).toEqual([]);
    const asked = torobAsked;
    const second = await searchIran({ query: "Xyz کیف" }, fake, t0 + 10 * 60 * 1000);
    expect(second.blocked).toEqual(["ترب"]);
    expect(torobAsked).toBe(asked);
    await searchIran({ query: "Xyz کیف" }, fake, t0 + 31 * 60 * 1000);
    expect(torobAsked).toBeGreaterThan(asked);
  });
});

describe("جست‌وجوی سایت‌به‌سایت (جواب هر سایت همان موقع)", () => {
  // هر سایت یک کالای Xyz با قیمت جدا برمی‌گرداند؛ ایمالز تا وقتی release صدا نشده جواب نمی‌دهد.
  function sites() {
    const asked: string[] = [];
    let release!: () => void;
    const emallsWait = new Promise<void>((r) => (release = r));
    let shikpoushStatus = 200;
    const fake = (async (url: string) => {
      const u = String(url);
      asked.push(u);
      if (u.includes("torob")) return Response.json({ results: [] });
      if (u.includes("emalls")) {
        await emallsWait;
        return new Response("");
      }
      if (u.includes("shikpoush")) return shikpoushStatus === 200 ? Response.json({ products: [] }) : new Response("", { status: shikpoushStatus });
      return Response.json({ data: { data: [] } });
    }) as typeof fetch;
    return { fake, asked, release: () => release(), setShikpoush: (n: number) => (shikpoushStatus = n) };
  }
  const q = { query: "Xyz کیف" };

  it("سایتی که هنوز جواب نداده «در حال جست‌وجو» است", async () => {
    const t = sites();
    const market = createIranMarket(t.fake, () => 1_000);
    await market.searchSource(q, "ترب");
    expect(market.snapshot(q).pending).toEqual(IRAN_SOURCE_NAMES.filter((n) => n !== "ترب"));
    const slow = market.searchSource(q, "ایمالز");
    await market.searchSource(q, "شیک‌پوش");
    expect(market.snapshot(q).pending).toEqual(["ایمالز", "ترکیه‌کالا"]);
    t.release();
    await slow;
    await market.searchSource(q, "ترکیه‌کالا");
    expect(market.snapshot(q)).toMatchObject({ pending: [], failed: [], blocked: [] });
  });

  it("جواب درست تا نیم ساعت دوباره پرسیده نمی‌شود؛ سایتی که جواب نداد بعد از یک دقیقه دوباره", async () => {
    const t = sites();
    let now = 1_000;
    const market = createIranMarket(t.fake, () => now);
    t.setShikpoush(503);
    t.release();
    const all = await market.searchAll(q);
    expect(all.failed).toEqual(["شیک‌پوش"]);
    const asked = t.asked.length;
    now += 30_000;
    await market.searchAll(q);
    expect(t.asked.length).toBe(asked);
    now += 60_000;
    t.setShikpoush(200);
    const again = await market.searchAll(q);
    expect(again.failed).toEqual([]);
    expect(t.asked.filter((u) => u.includes("shikpoush")).length).toBeGreaterThan(0);
    expect(t.asked.filter((u) => u.includes("torob")).length).toBe(1);
  });
});
