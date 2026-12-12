import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * عکس‌های کالا که افزونه از مرورگر خود کاربر می‌فرستد (همان عکس‌هایی که مرورگر نشان داده).
 * استودیو خودش از Trendyol چیزی نمی‌گیرد. اسم فایل هش محتواست، پس عکس تکراری دو بار ذخیره نمی‌شود.
 */
const MAX_BYTES = 6 * 1024 * 1024;
const KINDS: { ext: string; type: string; magic: (b: Buffer) => boolean }[] = [
  { ext: "jpg", type: "image/jpeg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", type: "image/png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: "webp", type: "image/webp", magic: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
];

/** آدرس عکس ذخیره‌شده در استودیو، مثل «/img/ab12….jpg». */
export const LOCAL_IMAGE = /^\/img\/[0-9a-f]{64}\.(?:jpg|png|webp)$/;

export function createImageStore(dir: string) {
  return {
    /** عکس را ذخیره می‌کند و آدرسش را می‌دهد؛ اگر عکس نیست یا خیلی بزرگ است، undefined. */
    save(bytes: Buffer): string | undefined {
      if (bytes.length === 0 || bytes.length > MAX_BYTES) return undefined;
      const kind = KINDS.find((k) => k.magic(bytes));
      if (!kind) return undefined;
      const name = `${createHash("sha256").update(bytes).digest("hex")}.${kind.ext}`;
      mkdirSync(dir, { recursive: true });
      const file = join(dir, name);
      if (!existsSync(file)) writeFileSync(file, bytes);
      return `/img/${name}`;
    },
    /** محتوا و نوع عکس برای یک آدرس «/img/…»؛ آدرس ناشناخته یا نبود فایل: undefined. */
    read(path: string): { bytes: Buffer; type: string } | undefined {
      if (!LOCAL_IMAGE.test(path)) return undefined;
      const name = path.slice("/img/".length);
      const file = join(dir, name);
      if (!existsSync(file)) return undefined;
      const ext = name.split(".").pop();
      return { bytes: readFileSync(file), type: KINDS.find((k) => k.ext === ext)!.type };
    },
  };
}
