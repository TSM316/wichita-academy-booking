import { deflateSync } from "zlib";
import { writeFileSync, mkdirSync } from "fs";
import path from "path";

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const color = pixels(x, y, size);
      const i = row + 1 + x * 3;
      raw[i] = color[0];
      raw[i + 1] = color[1];
      raw[i + 2] = color[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function insideTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const ab = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  const bc = (px - bx) * (cy - by) - (py - by) * (cx - bx);
  const ca = (px - cx) * (ay - cy) - (py - cy) * (ax - cx);
  const same = area >= 0 ? ab >= 0 && bc >= 0 && ca >= 0 : ab <= 0 && bc <= 0 && ca <= 0;
  return same;
}

function paint(x, y, size) {
  const green = [31, 77, 58];
  const cream = [243, 239, 230];
  const gold = [166, 132, 61];
  const cx = (x + 0.5) / size;
  const cy = (y + 0.5) / size;
  const dx = cx - 0.5;
  const dy = cy - 0.5;
  if (dx * dx + dy * dy > 0.36 * 0.36) return green;
  const stick = Math.abs(cx - 0.46) < 0.018 && cy > 0.28 && cy < 0.74;
  const flag = insideTriangle(cx, cy, 0.46, 0.28, 0.72, 0.38, 0.46, 0.48);
  if (flag) return gold;
  if (stick) return green;
  return cream;
}

const root = path.join(process.cwd(), "public", "icons");
mkdirSync(root, { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(path.join(root, `icon-${size}.png`), png(size, paint));
}
console.log("Wrote public/icons/icon-192.png and icon-512.png");
