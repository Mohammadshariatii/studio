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
}
const { readTrendyol } = (
  globalThis as unknown as { StudioTrendyol: { readTrendyol(html: string, text: string): TrendyolRead } }
).StudioTrendyol;

const perfumeHtml = readFileSync(new URL("./fixtures/trendyol-perfume.html", import.meta.url), "utf8");
// برش از صفحه‌ی واقعی Trendyol که کاربر ذخیره کرد (کاپشن U.S. Polo).
const montHtml = readFileSync(new URL("./fixtures/trendyol-mont.html", import.meta.url), "utf8");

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

  it("قیمت مخصوص Plus در چند خط («Trendyol Plus'a Özel / Sepette / …») خوانده می‌شود", () => {
    const text = "Trendyol Plus'a Özel\nSepette\n1.980,10 TL";
    expect(readTrendyol(montHtml, text).sourcePrice).toBe("1980.1");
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

  it("قیمت سبد یا Plus در متن صفحه اگر کمتر است، همان قیمت مبدأ است", () => {
    const text = "Bleu de Chanel\n8.200 TL\n7.450 TL\nSepette 7.190,50 TL\nPlus'a Özel 6.980,25 TL";
    expect(readTrendyol(perfumeHtml, text).sourcePrice).toBe("6980.25");
  });

  it("نقطه در قیمت ترکی جداکننده‌ی هزارگان است: «Sepette 7.450 TL» یعنی ۷٬۴۵۰", () => {
    // وقتی داده‌ی صفحه قیمتی ندارد، قیمت سبد از متن خوانده می‌شود.
    expect(readTrendyol("<html></html>", "Sepette\n7.150 TL").sourcePrice).toBe("7150");
  });

  it("متن تبلیغی «Plus ile 50 TL kazan» قیمت نیست", () => {
    const text = "Trendyol Plus ile 50 TL kazan\nSepette 50 TL indirim";
    expect(readTrendyol(perfumeHtml, text).sourcePrice).toBe("7450");
  });

  it("قیمت سبدی که از نصف قیمت کالا کمتر است، مال کالای دیگری است", () => {
    expect(readTrendyol(perfumeHtml, "Plus'a Özel 1.200 TL").sourcePrice).toBe("7450");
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
  ])("حدس دسته از مسیر %j → %s", (path, id) => {
    const items = path.map((name, i) => ({ "@type": "ListItem", position: i + 1, name }));
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "BreadcrumbList", itemListElement: items })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe(id);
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
