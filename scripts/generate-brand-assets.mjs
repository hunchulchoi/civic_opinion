import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

// Resolve against this script so regeneration also works outside the repo root.
const target = (path) => new URL(`../${path}`, import.meta.url);
const svg = await readFile(target("public/brand/symbol.svg"));
await writeFile(target("app/icon.svg"), svg);

const sizes = [16, 32, 48];
const frames = await Promise.all(sizes.map((size) => sharp(svg).resize(size, size).png().toBuffer()));
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2); // ICO image type
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
frames.forEach((frame, index) => {
  const entry = 6 + index * 16;
  directory[entry] = sizes[index];
  directory[entry + 1] = sizes[index];
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});
await writeFile(target("app/favicon.ico"), Buffer.concat([directory, ...frames]));
await sharp(svg).resize(180, 180).flatten({ background: "#ffffff" }).png().toFile(target("app/apple-icon.png").pathname);
await sharp(svg).resize(512, 512).png().toFile(target("public/brand/symbol-512.png").pathname);

// Embed the master symbol so the standalone logo has no external image dependency.
const mark = svg.toString().replace(/<\/?svg\b[^>]*>/g, "").replace(/<title>.*?<\/title>/, "");
const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="64" viewBox="0 0 280 64" fill="none" role="img" aria-labelledby="title">
  <title id="title">시민의견 — CIVIC OPINION</title>
  ${mark.trim()}
  <text x="80" y="34" fill="#0f172a" font-family="Apple SD Gothic Neo, Malgun Gothic, Noto Sans KR, sans-serif" font-size="30" font-weight="800" letter-spacing="-1">시민의견</text>
  <text x="82" y="53" fill="#64748b" font-family="Arial, sans-serif" font-size="10" font-weight="700" letter-spacing="2.5">CIVIC OPINION</text>
</svg>
`;
await writeFile(target("public/brand/logo.svg"), logo);
console.log("Generated logo, SVG/ICO favicons, Apple touch icon, and 512px symbol.");
