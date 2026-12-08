// خواندن عددهایی که کاربر تایپ می‌کند، با ارقام فارسی، عربی یا انگلیسی.

import { UserError } from "./errors.ts";

export class InvalidNumberError extends UserError {
  constructor(readonly raw: string) {
    super(`عدد نامعتبر: «${raw}». فقط عدد بنویس.`);
  }
}

function normalize(raw: string): string {
  return raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٬,\s]/g, "") // جداکننده‌ی هزارگان
    .replace(/٫/g, "."); // ممیز
}

/**
 * عدد اعشاری را بدون خطای اعشار به عدد صحیح در واحد کوچک‌تر تبدیل می‌کند.
 * مثال: toMinorUnits("۱٬۹۸۹٫۰۶", 2) === 198906
 */
export function toMinorUnits(raw: string, decimals: number): number {
  const s = normalize(raw);
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] ?? "").length > decimals) throw new InvalidNumberError(raw);
  const frac = (m[2] ?? "").padEnd(decimals, "0");
  return Number(m[1]! + frac);
}
