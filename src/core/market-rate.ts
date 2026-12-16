// نرخ لیر بازار آزاد از صفحه‌ی لیر ترکیه در tgju.org (به انتخاب کاربر، ۲۵ آذر ۱۴۰۵).
// فقط برای مقایسه با نرخ واسطه است؛ قیمت‌گذاری همیشه با نرخ واسطه حساب می‌شود.

export const TGJU_TRY_URL = "https://www.tgju.org/profile/price_try";

/** «نرخ فعلی» صفحه (ریال) را به تومان برمی‌گرداند؛ اگر پیدا نشد، undefined. */
export function parseTgjuRate(html: string): number | undefined {
  const m = /data-col="info\.last_trade\.PDrCotVal"[^>]*>\s*([0-9۰-۹,٬]+)\s*</.exec(html);
  if (!m) return undefined;
  const digits = m[1]!.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٬]/g, "");
  const rial = Number(digits);
  if (!Number.isFinite(rial) || rial <= 0) return undefined;
  return Math.round(rial / 10);
}

/** صفحه را می‌گیرد و نرخ را می‌خواند؛ اگر نشد، خطا با پیام فارسی. */
export async function fetchMarketRate(fetchFn: typeof fetch = fetch): Promise<number> {
  const res = await fetchFn(TGJU_TRY_URL, {
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", accept: "text/html" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`سایت tgju جواب نداد (${res.status})`);
  const toman = parseTgjuRate(await res.text());
  if (toman === undefined) throw new Error("نرخ در صفحه‌ی tgju پیدا نشد");
  return toman;
}
