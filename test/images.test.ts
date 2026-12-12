import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createImageStore } from "../src/core/images.ts";

const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

describe("عکس‌های کالا در استودیو", () => {
  it("عکس ذخیره و با همان آدرس خوانده می‌شود؛ تکراری یک بار", () => {
    const store = createImageStore(join(mkdtempSync(join(tmpdir(), "img-")), "images"));
    const url = store.save(jpg)!;
    expect(url).toMatch(/^\/img\/[0-9a-f]{64}\.jpg$/);
    expect(store.save(jpg)).toBe(url);
    expect(store.read(url)).toEqual({ bytes: jpg, type: "image/jpeg" });
  });

  it("چیزی که عکس نیست یا آدرس عجیب، پذیرفته نمی‌شود", () => {
    const store = createImageStore(join(mkdtempSync(join(tmpdir(), "img-")), "images"));
    expect(store.save(Buffer.from("<html>"))).toBeUndefined();
    expect(store.save(Buffer.alloc(0))).toBeUndefined();
    expect(store.read("/img/../../etc/passwd")).toBeUndefined();
    expect(store.read(`/img/${"a".repeat(64)}.jpg`)).toBeUndefined();
  });
});
