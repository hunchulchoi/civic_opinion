import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

describe("시민의견 브랜드 자산", () => {
  it("SVG 파비콘은 헤더 심볼과 같은 원본을 사용한다", () => {
    const symbol = readFileSync("public/brand/symbol.svg", "utf8");
    expect(readFileSync("app/icon.svg", "utf8")).toBe(symbol);
    expect(symbol).toContain('viewBox="0 0 64 64"');
    expect(symbol).not.toMatch(/<script|<image|https?:\/\/(?!www.w3.org)/);
  });

  it("ICO는 16·32·48px의 올바른 PNG 프레임을 담는다", async () => {
    const ico = readFileSync("app/favicon.ico");
    expect([...ico.subarray(0, 6)]).toEqual([0, 0, 1, 0, 3, 0]);
    for (const [index, size] of [16, 32, 48].entries()) {
      const entry = 6 + index * 16;
      expect(ico[entry]).toBe(size);
      expect(ico[entry + 1]).toBe(size);
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      expect(offset + length).toBeLessThanOrEqual(ico.length);
      const frame = ico.subarray(offset, offset + length);
      const meta = await sharp(frame).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["png", size, size]);
      const expected = await sharp("public/brand/symbol.svg").resize(size, size).ensureAlpha().raw().toBuffer();
      expect(await sharp(frame).ensureAlpha().raw().toBuffer()).toEqual(expected);
    }
  });

  it.each([["app/apple-icon.png", 180], ["public/brand/symbol-512.png", 512]] as const)(
    "%s은 지정 크기의 PNG다", async (path, size) => {
      const meta = await sharp(path).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["png", size, size]);
    },
  );
});
