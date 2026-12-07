// Bilder lesen und schreiben für die Tests (Node, sharp). Der Rechenkern selbst kennt nur {w, h, data}.
import sharp from 'sharp';

export async function lese(pfad) {
  const { data, info } = await sharp(pfad).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
}
export async function schreibe(pfad, bild, opt = {}) {
  const s = sharp(Buffer.from(bild.data.buffer, bild.data.byteOffset, bild.data.length), { raw: { width: bild.w, height: bild.h, channels: 4 } }).removeAlpha();
  if (pfad.endsWith('.png')) await s.png().toFile(pfad); else await s.jpeg({ quality: opt.qualitaet ?? 88 }).toFile(pfad);
}
// einmal durch JPEG schicken, wie es ein Handyfoto erlebt
export async function alsJpeg(bild, qualitaet = 85) {
  const buf = await sharp(Buffer.from(bild.data.buffer, bild.data.byteOffset, bild.data.length), { raw: { width: bild.w, height: bild.h, channels: 4 } }).removeAlpha().jpeg({ quality: qualitaet }).toBuffer();
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
}
