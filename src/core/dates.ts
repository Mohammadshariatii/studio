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
