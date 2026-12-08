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
  discounted: boolean;
}
const { readTrendyol } = (
  globalThis as unknown as { StudioTrendyol: { readTrendyol(html: string, text: string): TrendyolRead } }
).StudioTrendyol;

const perfumeHtml = readFileSync(new URL("./fixtures/trendyol-perfume.html", import.meta.url), "utf8");

describe("خواندن صفحه‌ی کالای Trendyol (افزونه)", () => {
  it("قیمت، حجم، برند و دسته‌ی عطر را از داده‌ی صفحه می‌خواند", () => {
    const r = readTrendyol(perfumeHtml, "");
    expect(r.sourcePrice).toBe("7450");
    expect(r.volumeMl).toBe("100");
    expect(r.brand).toBe("Chanel");
    expect(r.categoryPath).toContain("Erkek Parfüm");
    expect(r.categoryId).toBe("cologne"); // عطر مردانه در بازار ایران «ادکلن» است
    expect(r.discounted).toBe(true); // ۸٬۲۰۰ → ۷٬۴۵۰
  });

  it("قیمت سبد یا Plus در متن صفحه اگر کمتر است، همان قیمت مبدأ است", () => {
    const text = "Bleu de Chanel\n8.200 TL\n7.450 TL\nSepette 7.190,50 TL\nPlus'a Özel 6.980,25 TL";
    expect(readTrendyol(perfumeHtml, text).sourcePrice).toBe("6980.25");
  });

  it("وزن «Ağırlık» را به کیلو می‌خواند", () => {
    const html = `<script>window.__PRODUCT_DETAIL_APP_INITIAL_STATE__={"product":{"name":"Bot","attributes":[{"key":{"name":"Ağırlık"},"value":{"name":"850 gr"}}],"price":{"sellingPrice":{"value":3200}}}};</script>`;
    expect(readTrendyol(html, "").weightKg).toBe("0.85");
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
    [["Kadın", "Giyim", "Jean"], "jeans"],
  ])("حدس دسته از مسیر %j → %s", (path, id) => {
    const items = path.map((name, i) => ({ "@type": "ListItem", position: i + 1, name }));
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "BreadcrumbList", itemListElement: items })}</script>`;
    expect(readTrendyol(html, "").categoryId).toBe(id);
  });

  it("صفحه‌ای که هیچ داده‌ای ندارد، چیزی حدس نمی‌زند", () => {
    const r = readTrendyol("<html><body>404</body></html>", "");
    expect(r.sourcePrice).toBeUndefined();
    expect(r.categoryId).toBeUndefined();
  });
});
