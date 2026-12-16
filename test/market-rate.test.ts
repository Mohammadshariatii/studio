import { describe, expect, it } from "vitest";
import { parseTgjuRate } from "../src/core/market-rate.ts";

describe("خواندن نرخ لیر از صفحه‌ی tgju", () => {
  it("«نرخ فعلی» ریال است؛ به تومان برمی‌گردد", () => {
    const html = `<span class="title">نرخ فعلی::</span>
<span class="price" data-col="info.last_trade.PDrCotVal">56,100</span>`;
    expect(parseTgjuRate(html)).toBe(5610);
  });

  it("رقم فارسی هم خوانده می‌شود", () => {
    expect(parseTgjuRate(`<span data-col="info.last_trade.PDrCotVal">۵۶,۱۰۵</span>`)).toBe(5611);
  });

  it("اگر صفحه عوض شده و نرخ پیدا نشد، چیزی برنمی‌گرداند", () => {
    expect(parseTgjuRate("<html>Access denied</html>")).toBeUndefined();
    expect(parseTgjuRate(`<span data-col="info.last_trade.PDrCotVal">-</span>`)).toBeUndefined();
  });
});
