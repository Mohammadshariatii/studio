import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import "../extension/trendyol-read.js";

interface TrendyolRead {
  sourcePrice?: string;
  title?: string;
  brand?: string;
  categoryId?: string;
  categoryPath: string[];
  weightKg?: string;
  volumeMl?: string;
  originalPrice?: string;
  flash?: boolean;
  images?: string[];
  facts?: Record<string, unknown>;
}
const { readTrendyol } = (
  globalThis as unknown as { StudioTrendyol: { readTrendyol(html: string, text: string): TrendyolRead } }
).StudioTrendyol;

const perfumeHtml = readFileSync(new URL("./fixtures/trendyol-perfume.html", import.meta.url), "utf8");
// برش از صفحه‌ی واقعی Trendyol که کاربر ذخیره کرد (کاپشن U.S. Polo).
const montHtml = readFileSync(new URL("./fixtures/trendyol-mont.html", import.meta.url), "utf8");
// برش از صفحه‌ی واقعی ژاکت Tudors که قیمت مخصوص Plus دارد (همان استعلام واسطه: ۹۰۸٫۴۶ لیر).
const tudorsHtml = readFileSync(new URL("./fixtures/trendyol-tudors-plus.html", import.meta.url), "utf8");

// برش از صفحه‌ی واقعی عطر زنانه (Armasari، ۱۰۰ میل، قیمت Plus).
const realPerfumeHtml = readFileSync(new URL("./fixtures/trendyol-perfume-real.html", import.meta.url), "utf8");

describe("صفحه‌ی واقعی Trendyol (عطر زنانه)", () => {
  it("قیمت Plus، حجم ۱۰۰ میل و دسته‌ی «عطر» را می‌خواند", () => {
    const r = readTrendyol(realPerfumeHtml, "");
    expect(r.sourcePrice).toBe("258");
    expect(r.volumeMl).toBe("100");
    expect(r.categoryId).toBe("perfume"); // زنانه است، پس «ادکلن» نیست
    expect(r.brand).toBe("Armasari");
    expect(r.originalPrice).toBeUndefined();
  });
});

describe("صفحه‌ی واقعی Trendyol با قیمت Plus (ژاکت Tudors)", () => {
  it("قیمت Plus خود کالا را می‌خواند، همان که واسطه حساب کرد", () => {
    const r = readTrendyol(tudorsHtml, "");
    expect(r.sourcePrice).toBe("908.46");
    expect(r.categoryId).toBe("knit");
  });

  it("قیمت Plus کالاهای پیشنهادی پایین صفحه را برنمی‌دارد", () => {
    const text = "Plus'a Özel\n sepette \n908,46 TL\nPlus'a geç\nPlus'a Özel\nSepette\n489,69 TL\n499,68 TL";
    expect(readTrendyol(tudorsHtml, text).sourcePrice).toBe("908.46");
  });

  it("وقتی تخفیفی نیست، «قیمت قبل از تخفیف» نمی‌دهد", () => {
    expect(readTrendyol(tudorsHtml, "").originalPrice).toBeUndefined();
  });

  it("قیمت موقت (Flaş) را علامت می‌زند", () => {
    expect(readTrendyol(tudorsHtml, "").flash).toBe(true);
    expect(readTrendyol(montHtml, "").flash).toBeUndefined();
  });
});

describe("صفحه‌ی واقعی Trendyol (کاپشن U.S. Polo)", () => {
  it("قیمت سبد، قیمت خط‌خورده، برند و مسیر دسته را می‌خواند", () => {
    const r = readTrendyol(montHtml, "");
    expect(r.sourcePrice).toBe("2024.98"); // «Sepette 2.024,98 TL»
    expect(r.originalPrice).toBe("4999.95"); // قیمت خط‌خورده
    expect(r.brand).toBe("U.S. Polo Assn.");
    expect(r.title).toBe("Erkek Siyah Mont 50328185-VR046");
    expect(r.categoryPath).toEqual(["Giyim", "Dış Giyim", "Kaban & Mont", "Mont"]);
  });

  it("کاپشن با ظاهر «Şişme» کاپشن پفی است، نه هر چیزی در «Kaban & Mont»", () => {
    expect(readTrendyol(montHtml, "").categoryId).toBe("puffer");
    const plain = montHtml.replace(/"Şişme"/g, '"Düz"');
    expect(readTrendyol(plain, "").categoryId).toBe("jacket");
  });

  it("قیمت سبد کالاهای پیشنهادی در متن صفحه، قیمت این کالا را عوض نمی‌کند", () => {
    const text = "Kampanyalı Fiyat\nSepette\n2.024,98 TL\n4.999,95 TL\nBenzer Ürünler\nSepette\n1.632,48 TL";
    expect(readTrendyol(montHtml, text).sourcePrice).toBe("2024.98");
  });

});

describe("خواندن صفحه‌ی کالای Trendyol (افزونه)", () => {
  it("قیمت، حجم، برند و دسته‌ی عطر را از داده‌ی صفحه می‌خواند", () => {
    const r = readTrendyol(perfumeHtml, "");
    expect(r.sourcePrice).toBe("7450");
    expect(r.volumeMl).toBe("100");
    expect(r.brand).toBe("Chanel");
    expect(r.categoryPath).toContain("Erkek Parfüm");
    expect(r.categoryId).toBe("cologne"); // عطر مردانه در بازار ایران «ادکلن» است
    expect(r.originalPrice).toBe("8200"); // فقط نمایش؛ تیک تخفیف را خود کاربر می‌زند
  });

  it("وقتی داده‌ی صفحه قیمت ندارد، کمترین قیمت سبد یا Plus متن صفحه قیمت مبدأ است", () => {
    const text = "Bleu de Chanel\n8.200 TL\n7.450 TL\nSepette 7.190,50 TL\nPlus'a Özel 6.980,25 TL";
    expect(readTrendyol("<html></html>", text).sourcePrice).toBe("6980.25");
  });

  it("نقطه در قیمت ترکی جداکننده‌ی هزارگان است: «Sepette 7.450 TL» یعنی ۷٬۴۵۰", () => {
    // وقتی داده‌ی صفحه قیمتی ندارد، قیمت سبد از متن خوانده می‌شود.
    expect(readTrendyol("<html></html>", "Sepette\n7.150 TL").sourcePrice).toBe("7150");
  });

  it("متن تبلیغی «Plus ile 50 TL kazan» قیمت نیست", () => {
    const text = "Trendyol Plus ile 50 TL kazan\nSepette 50 TL indirim";
    expect(readTrendyol(perfumeHtml, text).sourcePrice).toBe("7450");
  });

  it("قیمت‌های متن صفحه، وقتی داده‌ی صفحه قیمت دارد، به کار نمی‌آیند", () => {
    expect(readTrendyol(perfumeHtml, "Plus'a Özel 1.200 TL").sourcePrice).toBe("7450");
  });

  it("وزن ترکی با جداکننده‌ی هزارگان («1.200 gr») ۱٫۲ کیلوست، نه ۱ گرم", () => {
    const html = `<script>window.__PRODUCT_DETAIL_APP_INITIAL_STATE__={"product":{"name":"Bot","attributes":[{"key":{"name":"Ağırlık"},"value":{"name":"1.200 gr"}}],"price":{"sellingPrice":{"value":3200}}}};</script>`;
    expect(readTrendyol(html, "").weightKg).toBe("1.2");
  });

  it("وقتی قیمت فروشنده‌ی برنده هست، قیمت‌های دیگر داخل داده (مثل قسط) آن را پایین نمی‌آورند", () => {
    const state = {
      product: {
        name: "Mont",
        merchantListing: { winnerVariant: { price: { discountedPrice: { value: 900 }, sellingPrice: { value: 1000 } } } },
        installment: { basketPrice: 150 },
      },
    };
    const html = `<script>window["__envoy__SHARED_PROPS"]=${JSON.stringify(state)};</script>`;
    const r = readTrendyol(html, "");
    expect(r.sourcePrice).toBe("900");
    expect(r.originalPrice).toBe("1000");
  });

  it("قیمت به دو رقم اعشار گرد می‌شود (استودیو کوروش را می‌پذیرد)", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Kazak","offers":{"price":"1009.341"}}</script>`;
    expect(readTrendyol(html, "").sourcePrice).toBe("1009.34");
  });

  it("«Şişme» در عنوان بر «Mont» مسیر مقدم است (پفی ۱ کیلو، نه کاپشن سبک)", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Kadın Kapüşonlu Şişme Mont" })}</script><script type="application/ld+json">${JSON.stringify({ "@type": "BreadcrumbList", itemListElement: [{ name: "Kadın" }, { name: "Giyim" }, { name: "Mont" }] })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe("puffer");
  });

  it("حجم فقط برای عطر و ادکلن فرستاده می‌شود", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Nemlendirici Krem 50 ml","offers":{"price":"600"}}</script><script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"name":"Kozmetik"},{"name":"Cilt Bakım"}]}</script>`;
    const r = readTrendyol(html, "");
    expect(r.categoryId).toBe("cosmetics");
    expect(r.volumeMl).toBeUndefined();
  });

  it("وزن «Ağırlık» را به کیلو می‌خواند", () => {
    const html = `<script>window.__PRODUCT_DETAIL_APP_INITIAL_STATE__={"product":{"name":"Bot","attributes":[{"key":{"name":"Ağırlık"},"value":{"name":"850 gr"}}],"price":{"sellingPrice":{"value":3200}}}};</script>`;
    expect(readTrendyol(html, "").weightKg).toBe("0.85");
    const kg = html.replace("850 gr", "1,2 kg");
    expect(readTrendyol(kg, "").weightKg).toBe("1.2");
  });

  it("حجم را اگر در ویژگی‌ها نیست، از عنوان می‌خواند", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Libre EDP 50 ML Kadın Parfüm","offers":{"price":"4100.90"}}</script>`;
    const r = readTrendyol(html, "");
    expect(r.volumeMl).toBe("50");
    expect(r.sourcePrice).toBe("4100.9");
    expect(r.categoryId).toBe("perfume");
  });

  it.each([
    [["Erkek", "Giyim", "Mont", "Şişme Mont"], "puffer"],
    [["Kadın", "Giyim", "Ceket"], "jacket"],
    [["Erkek", "Ayakkabı", "Bot"], "boots"],
    [["Erkek", "Ayakkabı", "Sneaker"], "shoes"],
    [["Kadın", "Giyim", "Kazak"], "knit"],
    [["Kadın", "Çanta", "Omuz Çantası"], "bag"],
    [["Kozmetik", "Makyaj", "Ruj"], "cosmetics"],
    [["Aksesuar", "Saat"], "watch"],
    [["Erkek", "Giyim", "T-shirt"], "tshirt"],
    [["ERKEK", "GİYİM", "T-SHIRT"], "tshirt"],
    [["KADIN", "AYAKKABI", "Sneaker"], "shoes"],
    [["Aksesuar", "Saat Kordonu"], "accessory"],
    [["Kozmetik", "Parfüm ve Deodorant", "Deodorant"], "cosmetics"],
    [["Kadın", "Giyim", "Jean"], "jeans"],
    [["Giyim", "Üst Giyim", "Sweatshirt"], "knit"], // سویشرت و پولار سنگین‌تر از تیشرت‌اند
    [["Erkek", "Giyim", "Polar"], "knit"],
    // واژه‌های بیشتر از دسته‌های واقعی Trendyol
    [["Erkek", "Giyim", "Polo Yaka T-shirt"], "tshirt"],
    [["Kadın", "Giyim", "Bluz"], "tshirt"],
    [["Kadın", "Giyim", "Atlet"], "tshirt"],
    [["Kadın", "Giyim", "Şort"], "tshirt"],
    [["Erkek", "Giyim", "Gömlek"], "knit"],
    [["Kadın", "Giyim", "Elbise"], "knit"],
    [["Kadın", "Giyim", "Hırka"], "knit"],
    [["Erkek", "Giyim", "Eşofman Üstü"], "knit"],
    [["Erkek", "Giyim", "Pantolon"], "jeans"],
    // «Eşofman Altı» گرمکن (شلوار اسلش) است، نه جین.
    [["Erkek", "Giyim", "Eşofman Altı"], "sweatpants"],
    [["Giyim", "Alt Giyim", "Eşofman", "Eşofman Altı"], "sweatpants"],
    [["Kadın", "Giyim", "Eşofman Takımı"], "sweatpants"],
    [["Erkek", "Giyim", "Eşofman"], "sweatpants"],
    [["Erkek", "Giyim", "Jogger"], "sweatpants"],
    [["Kadın", "Giyim", "Etek"], "knit"],
    [["Erkek", "Giyim", "Yelek"], "jacket"],
    [["Kadın", "Giyim", "Trençkot"], "puffer"],
    [["Kadın", "Ayakkabı", "Babet"], "shoes"],
    [["Kadın", "Ayakkabı", "Topuklu Ayakkabı"], "shoes"],
    [["Erkek", "Ayakkabı", "Terlik"], "shoes"],
    [["Kadın", "Ayakkabı", "Sandalet"], "shoes"],
    [["Kadın", "Ayakkabı", "Çizme"], "boots"],
    [["Kadın", "Çanta", "Sırt Çantası"], "bag"],
    [["Aksesuar", "Cüzdan"], "accessory"],
    [["Aksesuar", "Şal & Atkı"], "accessory"],
    [["Erkek", "Aksesuar", "Kemer"], "accessory"],
    [["Erkek", "Giyim", "Çorap"], "accessory"],
    [["Kozmetik", "Cilt Bakım", "Nemlendirici"], "cosmetics"],
    [["Kozmetik", "Saç Bakım", "Şampuan"], "cosmetics"],
  ])("حدس دسته از مسیر %j → %s", (path, id) => {
    const items = path.map((name, i) => ({ "@type": "ListItem", position: i + 1, name }));
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "BreadcrumbList", itemListElement: items })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe(id);
  });

  it.each([
    // بدون مسیر دسته، فقط از عنوان. اسم برند (مثل «U.S. Polo») نباید دسته را عوض کند.
    ["U.S. Polo Assn.", "Erkek Regular Fit Polar Yarım Fermuarlı Basic Sweatshirt", "knit"],
    ["U.S. Polo Assn.", "Erkek Lacivert Basic Polo Yaka T-shirt", "tshirt"],
    ["U.S. Polo Assn.", "Erkek Siyah Deri Kemer", "accessory"],
    ["Polo Ralph Lauren", "Erkek Slim Fit Oxford Gömlek", "knit"],
    ["Mavi", "Kadın Mom Jean Pantolon", "jeans"],
    ["Skechers", "Kadın Beyaz Spor Ayakkabı", "shoes"],
    ["Columbia", "Erkek Su Geçirmez Kar Botu", "boots"],
    ["Koton", "Kadın Kapüşonlu Şişme Mont", "puffer"],
    ["U.S. Polo Assn.", "Erkek Taş Şardonlu Eşofman Altı 50313761-VR049", "sweatpants"],
    ["Nike", "Erkek Polar Jogger Pantolon", "sweatpants"],
    ["Adidas", "Erkek Siyah Eşofman Üstü", "knit"],
  ])("حدس دسته از عنوان: %s %s → %s", (brand, name, id) => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name, brand: { name: brand } })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe(id);
  });

  it("سویشرت با «tshirt» درون کلمه‌اش تیشرت نمی‌شود", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Basic Sweatshirt" })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe("knit");
  });

  it("«Montessori» کاپشن نیست", () => {
    const html = `<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"name":"Oyuncak"},{"name":"Montessori"}]}</script>`;
    expect(readTrendyol(html, "").categoryId).toBeUndefined();
  });

  it("صفحه‌ای که هیچ داده‌ای ندارد، چیزی حدس نمی‌زند", () => {
    const r = readTrendyol("<html><body>404</body></html>", "");
    expect(r.sourcePrice).toBeUndefined();
    expect(r.categoryId).toBeUndefined();
  });
});

interface ProductCard {
  title: string;
  brand?: string;
  link: string;
  sourcePrice: string;
  originalPrice?: string;
  categoryId?: string;
  rating?: string;
  reviews?: number;
  lowStock?: string;
  image?: string;
}
const { readProductCards } = (
  globalThis as unknown as { StudioTrendyol: { readProductCards(html: string, currentLink?: string): ProductCard[] } }
).StudioTrendyol;
const similarHtml = readFileSync(new URL("./fixtures/trendyol-similar-cards.html", import.meta.url), "utf8");

describe("کارت‌های کالاهای مشابه (Benzer Ürünler)", () => {
  it("هر کارت با اسم، برند، لینک، قیمت سبد، قیمت خط‌خورده، امتیاز و دسته خوانده می‌شود", () => {
    const cards = readProductCards(similarHtml);
    expect(cards).toHaveLength(4);
    expect(cards[0]).toEqual({
      title: "Erkek Siyah Mont 50312003-VR046",
      brand: "U.S. Polo Assn.",
      link: "https://www.trendyol.com/u-s-polo-assn/erkek-siyah-mont-50312003-vr046-p-1052930950",
      sourcePrice: "3361.48",
      originalPrice: "8299.95",
      categoryId: "jacket",
      rating: "4.3",
      reviews: 43,
      lowStock: "Son 2 Ürün",
    });
    expect(cards[1]).toMatchObject({ sourcePrice: "2632.48", originalPrice: "6499.95", reviews: 81 });
  });

  it("خود کالای صفحه و کارت‌های تکراری کنار می‌روند", () => {
    const twice = similarHtml + similarHtml;
    const cards = readProductCards(twice, "https://www.trendyol.com/u-s-polo-assn/erkek-siyah-mont-50312003-vr046-p-1052930950?boutiqueId=61");
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.link)).not.toContain(
      "https://www.trendyol.com/u-s-polo-assn/erkek-siyah-mont-50312003-vr046-p-1052930950",
    );
  });

  it("صفحه‌ی جست‌وجو لینک نسبی دارد؛ لینک کامل ساخته می‌شود", () => {
    const relative = similarHtml.replaceAll('href="https://www.trendyol.com/', 'href="/');
    const cards = readProductCards(relative);
    expect(cards).toHaveLength(4);
    expect(cards[0]!.link).toBe("https://www.trendyol.com/u-s-polo-assn/erkek-siyah-mont-50312003-vr046-p-1052930950");
  });

  it("پول برگشتی Plus («70,89 TL Kazanç») قیمت نیست", () => {
    const html = '<a href="/marka/kazak-p-123" title="Kazak"><span>Sepette</span> 1.200 TL</a><div>Sepete Ekle 70,89 TL Kazanç</div>';
    expect(readProductCards(html)[0]).toMatchObject({ sourcePrice: "1200" });
    expect(readProductCards(html)[0]!.originalPrice).toBeUndefined();
  });

  it("صفحه‌ی بی‌کارت، فهرست خالی", () => {
    expect(readProductCards("<html><body>404</body></html>")).toEqual([]);
  });
});

const searchHtml = readFileSync(new URL("./fixtures/trendyol-search-cards.html", import.meta.url), "utf8");

describe("کارت‌های صفحه‌ی جست‌وجوی Trendyol (نمونه‌ی واقعی Calvin Klein)", () => {
  const cards = readProductCards(searchHtml, "");
  const byId = (id: string) => cards.find((c) => c.link.endsWith(`-p-${id}`));

  it("همه‌ی کارت‌ها، با لینک کامل حتی وقتی لینک صفحه نسبی است", () => {
    expect(cards).toHaveLength(11);
    expect(byId("974602042")!.link).toBe(
      "https://www.trendyol.com/calvin-klein/erkek-cuzdanlari-folyo-kabartmali-yeni-tasarim-fatura-katlamali-p-974602042",
    );
  });

  it("کوپن («150 TL Kupon») قیمت کالا حساب نمی‌شود", () => {
    expect(byId("974602042")).toMatchObject({ sourcePrice: "3413.52", originalPrice: "3448", brand: "Calvin Klein" });
    expect(byId("1180737973")).toMatchObject({ sourcePrice: "3159.2", originalPrice: "3399.2" });
    const scarf = byId("1265088494")!;
    expect(scarf.sourcePrice).toBe("1999");
    expect(scarf.originalPrice).toBeUndefined();
  });

  it("قیمت هر دانه‌ی بسته («460,32 TL /adet») قیمت تخفیف نیست", () => {
    const pack = byId("204345100")!;
    expect(pack.sourcePrice).toBe("1380.95");
    expect(pack.originalPrice).toBeUndefined();
  });

  it("امتیاز و تعداد نظر خوانده می‌شود", () => {
    expect(byId("974602042")).toMatchObject({ rating: "4.5", reviews: 206 });
  });

  it("عکس هر کارت (src یا data-src روی CDN خود Trendyol)", () => {
    const withImage = cards.filter((c) => c.image);
    // صفحه‌ی ذخیره‌شده src عکس‌های بارشده را ندارد؛ فقط data-src عکس‌های هنوز بارنشده مانده.
    expect(withImage.length).toBeGreaterThanOrEqual(3);
    for (const c of withImage) expect(c.image).toMatch(/^https:\/\/cdn\.dsmcdn\.com\/.+\.(jpe?g|png|webp)$/);
  });

  it("عکس جای‌خالی، برچسب‌ها و آدرس بیرون از CDN عکس کالا نیستند", () => {
    const html = (img: string) => `<a href="/marka/kazak-p-123" title="Kazak">${img}<img alt="stamp" class="stamp" src="https://cdn.dsmcdn.com/stamp/x.png"> 1.200 TL</a>`;
    expect(readProductCards(html('<img src="">'))[0]!.image).toBeUndefined();
    expect(readProductCards(html('<img src="https://evil.example/x.jpg">'))[0]!.image).toBeUndefined();
    expect(readProductCards(html('<img class="card-product-image" src="https://cdn.dsmcdn.com/ty1/prod/a.jpg">'))[0]!.image).toBe("https://cdn.dsmcdn.com/ty1/prod/a.jpg");
  });

  it("اسم‌های انگلیسی و لباس زیر هم دسته می‌گیرند", () => {
    expect(byId("974602042")!.categoryId).toBe("accessory"); // Cüzdan
    expect(byId("1265088494")!.categoryId).toBe("accessory"); // Scarf
    expect(byId("974601839")!.categoryId).toBe("accessory"); // Wallet
    expect(byId("983971767")!.categoryId).toBe("bag"); // SHOULDER BAG
    expect(byId("1019191338")!.categoryId).toBe("boots"); // BOOT
    expect(byId("923464332")!.categoryId).toBe("tshirt"); // Boxer
    expect(byId("1110427079")!.categoryId).toBe("tshirt"); // Deniz Şortu
    expect(byId("856784372")!.categoryId).toBe("sweatpants"); // JOG PANT
    expect(byId("1253875972")!.categoryId).toBe("cosmetics"); // Body Mist
  });
});

describe("نشانه‌های کالا، فروشنده و سایز (صفحه‌ی واقعی)", () => {
  // متن نمایش‌داده‌ی صفحه همان‌طور که در Chrome دیده می‌شود (بدون آدرس تحویل).
  const tudorsText = "Renk: Siyah\nPopüler\nPopüler Beden: L\nS\nM\nL\nXL\n2XL\nKullanıcıların çoğu kendi bedeninizi almanızı öneriyor.";
  const montText = "Renk: SIYAH\nPopüler Beden: 46\nBeden Tablosu\n44\n46\nKullanıcıların çoğu bir beden büyük almanızı öneriyor.";

  it("فروشنده: اسم، امتیاز و نشان‌ها", () => {
    expect(readTrendyol(tudorsHtml, "").facts).toMatchObject({
      seller: { name: "Tudors", score: 9.5, badges: ["fast"] },
    });
    expect(readTrendyol(realPerfumeHtml, "").facts).toMatchObject({
      seller: { name: "Smella Kozmetik", badges: ["fast", "authorized"] },
    });
  });

  it("تقاضا: امتیاز، نظرها، فروش ۳ روز، پسندیده‌ها، رتبه‌ی پرفروش", () => {
    expect(readTrendyol(tudorsHtml, "").facts).toMatchObject({
      rating: 4.6,
      reviews: 198,
      sold3d: 250,
      favorites: 20666,
      inBasket: 3200,
      bestSellerRank: 3,
    });
    const mont = readTrendyol(montHtml, "").facts!;
    expect(mont).toMatchObject({ rating: 4.3, reviews: 26, favorites: 4281 });
    expect(mont.sold3d).toBeUndefined();
    expect(mont.bestSellerRank).toBeUndefined();
  });

  it("سایزها: موجود و تمام‌شده، محبوب، راهنمای سایز، دوخت و موجودی کم", () => {
    const tudors = readTrendyol(tudorsHtml, tudorsText).facts!;
    expect(tudors).toMatchObject({
      sizes: [
        { size: "S", inStock: false },
        { size: "M", inStock: true },
        { size: "L", inStock: true },
        { size: "XL", inStock: true },
        { size: "2XL", inStock: true },
      ],
      popularSize: "L",
      fit: "true",
      cut: "Slim Fit",
    });
    expect(tudors.lastFew).toBeUndefined();
    const mont = readTrendyol(montHtml, montText).facts!;
    expect(mont).toMatchObject({ popularSize: "46", fit: "large", lastFew: 1 });
    expect(mont.cut).toBeUndefined(); // «Belirtilmemiş» یعنی نامعلوم
  });

  it("عطر سایز ندارد", () => {
    expect(readTrendyol(realPerfumeHtml, "").facts!.sizes).toBeUndefined();
  });
});

// برش از صفحه‌ی واقعی نظرهای سویشرت Pierre Cardin (۳۱ نظرِ سایزدار).
const reviewsHtml = readFileSync(new URL("./fixtures/trendyol-reviews.html", import.meta.url), "utf8");
const reviewsText =
  "Kullanıcıların çoğu 1 beden büyük almanızı öneriyor.\nDeğerlendirme Özeti\n" +
  "Birçok yorumda ürünün kumaşının ince olduğu ve kalın olmadığı belirtilmiş.\n" +
  "Kullanıcılar, ürünün kalitesini genel olarak beğenmiş ve fiyatına göre uygun bulmuş.\n" +
  "Ürünün yıkama sonrası çekme yaptığına dair birkaç olumsuz yorum dikkat çekmiş.\n" +
  "Bu özeti faydalı buldun mu?\nÇok güzel ama rengi solmadı, tüylenme yok";

describe("صفحه‌ی نظرهای Trendyol", () => {
  it("امتیاز، فروشنده و سایزها را از داده‌ی صفحه‌ی نظرها می‌خواند", () => {
    const r = readTrendyol(reviewsHtml, reviewsText);
    expect(r.brand).toBe("Pierre Cardin");
    expect(r.facts).toMatchObject({ seller: { name: "Pierre Cardin", score: 8.3 }, cut: "Slim Fit" });
    expect(r.facts!.rating).toBeGreaterThan(0);
  });

  it("سایزی که خریدارها گرفته‌اند، از پرتعداد به کم‌تعداد", () => {
    expect(readTrendyol(reviewsHtml, reviewsText).facts!.reviewSizes).toEqual([
      { size: "L", count: 15 },
      { size: "XL", count: 7 },
      { size: "M", count: 5 },
      { size: "2XL", count: 2 },
      { size: "S", count: 2 },
    ]);
  });

  it("راهنمای سایز با عدد «1 beden» هم خوانده می‌شود", () => {
    expect(readTrendyol(reviewsHtml, reviewsText).facts!.fit).toBe("large");
    expect(readTrendyol("", "Kullanıcıların çoğu 1 beden küçük almanızı öneriyor.").facts!.fit).toBe("small");
  });

  it("راهنمای خود Trendyol بر حرف یک خریدار در نظرها مقدم است", () => {
    const text = "Kullanıcıların çoğu kendi bedeninizi almanızı öneriyor.\nbir beden büyük alın pişman olmayacaksınız";
    expect(readTrendyol("", text).facts!.fit).toBe("true");
  });

  it("ایرادهای پرتکرار فقط از خلاصه‌ی نظرها، نه از هر نظر", () => {
    expect(readTrendyol(reviewsHtml, reviewsText).facts!.complaints).toEqual(["thin", "shrinks"]);
    expect(readTrendyol("", "rengi soldu, tüylendi").facts?.complaints).toBeUndefined();
  });
});

const colorsHtml = readFileSync(new URL("./fixtures/trendyol-colors.html", import.meta.url), "utf8");

describe("رنگ‌های کالا (صفحه‌ی واقعی Pierre Cardin)", () => {
  it("همه‌ی رنگ‌ها با قیمت، لینک و برچسب «Popüler»", () => {
    const colors = readTrendyol(colorsHtml, "").facts!.colors as { name: string; price: number; popular?: boolean; current?: boolean; link?: string }[];
    expect(colors).toHaveLength(10);
    expect(colors.filter((c) => c.popular).map((c) => c.name)).toEqual(["Bordo", "Siyah"]);
    expect(colors.find((c) => c.current)).toMatchObject({ name: "Siyah", price: 919.6 });
    expect(colors.find((c) => c.name === "Mor")).toMatchObject({ price: 2299 });
    expect(colors.find((c) => c.name === "Koyu Yeşil")!.link).toContain("-p-1221237102");
  });

  it("صفحه‌ی تک‌رنگ رنگ ندارد", () => {
    expect(readTrendyol("", "").facts?.colors).toBeUndefined();
  });
});

describe("برچسب «پایین‌ترین قیمت چند روز» خود Trendyol", () => {
  const page = (tags: unknown[]) =>
    `<script>window["__envoy__SHARED_PROPS"]=${JSON.stringify({
      product: { name: "X", merchantListing: { winnerVariant: { price: { discountedPrice: { value: 1298 } }, tagDetails: tags } } },
    })}</script>`;

  it("روی فروشنده‌ی برنده خوانده می‌شود", () => {
    const r = readTrendyol(page([{ tag: "eventdeal" }, { tag: "lowest_price_duration_10" }]), "");
    expect(r.facts!.lowestPriceDays).toBe(10);
  });

  it("بدون برچسب، چیزی ادعا نمی‌شود", () => {
    expect(readTrendyol(page([{ tag: "kirmizi_kampanya_urunu" }]), "").facts?.lowestPriceDays).toBeUndefined();
  });
});

describe("عکس اصلی کالا (برای استوری)", () => {
  it("از داده‌ی صفحه یا ProductGroup", () => {
    const real = readTrendyol(colorsHtml, "").images!;
    expect(real[0]).toBe("https://cdn.dsmcdn.com/ty1965/prod/QC_PREP/20260929/11/beac0a29-88d3-3c34-bba7-ddc2dc014ff3/1_org_zoom.jpg");
    expect(real).toHaveLength(7);
    const page = `<script>window["__envoy__SHARED_PROPS"]=${JSON.stringify({ product: { name: "X", images: ["/ty1/prod/a.jpg", "/ty1/prod/b.jpg"] } })}</script>`;
    expect(readTrendyol(page, "").images).toEqual(["https://cdn.dsmcdn.com/ty1/prod/a.jpg", "https://cdn.dsmcdn.com/ty1/prod/b.jpg"]);
  });
});
