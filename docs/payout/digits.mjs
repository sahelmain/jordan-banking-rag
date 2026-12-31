// OCR often confuses a printed Arabic-Indic zero with a decimal separator.
// On clean horizontal Arabic amount lines only, compare the individual ink
// shapes with Arabic-Indic digits drawn on this device. Never auto-post them.
import { heading } from './reader.mjs';
const digits = '٠١٢٣٤٥٦٧٨٩٫';
let library;
function shapes(ctx, x, y, width, height) {
  if (width < 1 || height < 1 || width * height > 500000) return [];
  const pixels = ctx.getImageData(x, y, width, height).data;
  const ink = (x, y) => {
    const offset = 4 * (x + y * width);
    return pixels[offset] * 0.3 + pixels[offset + 1] * 0.59 + pixels[offset + 2] * 0.11 < 153;
  };
  const list = [];
  let start = -1,
    top = height,
    bottom = 0;
  for (let i = 0; i <= width; i++) {
    let active = false;
    if (i < width)
      for (let j = 0; j < height; j++)
        if (ink(i, j)) {
          active = true;
          top = Math.min(j, top);
          bottom = Math.max(j, bottom);
        }
    if (active && start === -1) start = i;
    if (active || start === -1) continue;
    const w = i - start,
      h = bottom - top + 1;
    if (h > 1 && w > 1) {
      const vector = [];
      for (let sy = 0; sy < 24; sy++)
        for (let sx = 0; sx < 16; sx++)
          vector.push(
            +ink(
              start + Math.floor(((sx + 0.5) * w) / 16),
              top + Math.floor(((sy + 0.5) * h) / 24),
            ),
          );
      list.push({ vector, ratio: w / h, w, h, top, bottom });
    }
    start = -1;
    top = height;
    bottom = 0;
  }
  return list;
}
function templates() {
  if (library) return library;
  library = [];
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 108;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (const font of ['Arial', 'Times New Roman', 'Tahoma', 'sans-serif', 'serif', 'Geeza Pro'])
    for (const size of [32, 53, 78]) {
      ctx.font = size + 'px "' + font + '"';
      ctx.textAlign = 'center';
      for (const symbol of digits) {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 120, 108);
        ctx.fillStyle = 'black';
        ctx.fillText(symbol, 60, 82);
        const chars = shapes(ctx, 0, 0, 120, 108);
        if (chars.length === 1) library.push({ ...chars[0], symbol });
      }
    }
  return library;
}
function nearest(shape) {
  const scores = new Map();
  for (const t of templates()) {
    let diff = 0;
    for (let i = 0; i < shape.vector.length; i++) diff += Math.abs(t.vector[i] - shape.vector[i]);
    const score = diff / shape.vector.length + 0.19 * Math.abs(Math.log(shape.ratio / t.ratio));
    if (score < (scores.get(t.symbol) ?? Infinity)) scores.set(t.symbol, score);
  }
  const [best, next] = [...scores.entries()].sort((a, b) => a[1] - b[1]);
  if (!best || best[1] > 0.235 || (next && next[1] - best[1] < 0.035)) return '';
  return best[0];
}
const arabic = /[\u0621-\u064A]/;
export function digitReading(canvas, line) {
  const words = line.words || [];
  const names = words.filter((w) => arabic.test(w.text));
  if (!names.length || !line.text.includes(':')) return null;
  const label = names
    .map((w) => w.text)
    .join(' ')
    .replace(/[^ء-ي\s]/g, '')
    .trim();
  const key = (heading(label, 'statements') || heading(label, 'credits'))?.key;
  if (!['gross', 'fee', 'net', 'amount'].includes(key)) return null;
  const { x0, y0, y1 } = line.bbox;
  const end = Math.min(...names.map((w) => w.bbox.x0));
  if (end - x0 < 5 || y1 - y0 < 10) return null;
  const left = Math.max(0, x0 - 2),
    top = Math.max(0, y0 - 2);
  const list = shapes(
    canvas.getContext('2d'),
    left,
    top,
    end - left,
    Math.min(canvas.height, y1 + 2) - top,
  );
  if (!list.length || list.length > 10) return null;
  const symbols = list.map(nearest);
  if (symbols.some((s) => !s)) return null;
  const text = symbols.join('');
  if (!/^[٠-٩]{1,6}(?:٫[٠-٩]{1,3})?$/.test(text)) return null;
  return label + ': ' + text;
}
export function refineScan(canvas, data) {
  const raw = data.text;
  const edits = [];
  let text = raw;
  for (const line of (data.blocks || []).flatMap((block) =>
    block.paragraphs.flatMap((p) => p.lines),
  )) {
    if (!arabic.test(line.text)) continue;
    const before = line.text.trim();
    const proposal = digitReading(canvas, line);
    if (!proposal || !before || !text.includes(before) || edits.length > 300) continue;
    edits.push({ before, after: proposal });
    text = text.replace(before, proposal);
  }
  return { text, edits };
}
