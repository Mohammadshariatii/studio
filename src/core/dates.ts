// تاریخ‌ها در پایگاه داده میلادی (YYYY-MM-DD) و به وقت تهران‌اند، نه وقت سیستم.

const tehranIso = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** تاریخ همان لحظه در تهران، به شکل YYYY-MM-DD. */
export function tehranDate(instant: Date): string {
  return tehranIso.format(instant);
}

/** تعداد روزهای تقویمی بین دو تاریخ YYYY-MM-DD. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
