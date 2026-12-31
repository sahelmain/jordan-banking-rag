import { refineScan } from './digits.mjs';
// Only fingerprinted public assets are fetched. File bytes stay in memory on this device.
const directory = typeof READER_FOLDER === 'string' ? READER_FOLDER : 'reader';
const base = () => new URL('./' + directory + '/', document.baseURI).href;
const limit = 8 * 1024 * 1024;
export const accepts = '.txt,.csv,.tsv,.pdf,.png,.jpeg,.jpg,.webp';
class ReadError extends Error {}
function check(signal) {
  if (signal.aborted) throw new ReadError('Reading cancelled.');
}
function clean(s) {
  return s
    .normalize('NFKC')
    .replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
}
export function pageText(items) {
  // Join fragments of the same physical line. Keep column boundaries for PDF tables.
  const rows = [];
  const spans = items
    .filter((i) => i.str?.trim())
    .map((i) => ({
      x: i.transform[4],
      y: i.transform[5],
      w: i.width,
      h: Math.max(4, i.height || 10),
      str: clean(i.str),
      rtl: i.dir === 'rtl',
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  for (const span of spans) {
    let r = rows.at(-1);
    if (!r || Math.abs(r.y - span.y) > Math.min(5, span.h * 0.34)) {
      r = { y: span.y, spans: [] };
      rows.push(r);
    }
    r.spans.push(span);
  }
  return rows
    .map((r) => {
      const spans = r.spans.sort((a, b) => a.x - b.x);
      const rtl = spans.some((t) => t.rtl) && spans.at(-1).rtl;
      if (rtl) spans.reverse();
      let text = '',
        last;
      for (const s of spans) {
        const gap = last ? (rtl ? last.x - s.x - s.w : s.x - last.x - last.w) : 0;
        if (last) text += gap > s.h * 1.6 ? '\t' : gap > s.h * 0.13 ? ' ' : '';
        text += s.str;
        last = s;
      }
      return text.replace(/\s*[:：]\s*/g, ': ').trim();
    })
    .join('\n');
}
function canvasFor(w, h, scale = 1) {
  if (!Number.isFinite(w + h) || w < 1 || h < 1 || w * h > 25000000)
    throw new ReadError('Use an image or PDF page under 25 megapixels.');
  const factor = Math.min(scale, 2600 / Math.max(w, h), Math.sqrt(4800000 / w / h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(w * factor));
  canvas.height = Math.max(1, Math.floor(h * factor));
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw new ReadError('Use plain text or CSV in this browser.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx, factor };
}
async function raster(page) {
  const { width, height } = page.getViewport({ scale: 1 });
  const { canvas, ctx, factor } = canvasFor(width, height, 2.3);
  try {
    await page.render({ canvasContext: ctx, canvas, viewport: page.getViewport({ scale: factor }) })
      .promise;
    return canvas;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  }
}
// A preview always renders pixels, never an embedded PDF or its links.
// Render at most one selected page, using the same restrictions as the reader.
export async function readDocument(
  file,
  { signal, progress = () => {}, forceScan = false, language = 'both', previewPage = 0 } = {},
) {
  signal ??= new AbortController().signal;
  check(signal);
  if (!file || file.size < 1 || file.size > limit)
    throw new ReadError('Choose a nonempty file up to 8 MB.');
  const ext = file.name.split('.').pop().toLowerCase();
  if (!accepts.split(',').includes('.' + ext))
    throw new ReadError('Choose PDF, PNG, JPEG, WebP, CSV, TSV or plain text.');
  if (['txt', 'csv', 'tsv'].includes(ext)) {
    if (file.size > 520000) throw new ReadError('Split this text into smaller files.');
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!value.trim() || value.length > 160000 || value.includes('\0')) throw Error();
      check(signal);
      return { text: value, method: 'UTF-8 text', pages: 1, confidence: null };
    } catch {
      throw new ReadError('Check that the file is UTF-8 text with up to 160,000 characters.');
    }
  }
  if (!/^https?:$/.test(location.protocol))
    throw new ReadError(
      'For PDFs and photos use the live guide or a locally served build. Pasted text and CSV work here.',
    );
  let worker,
    pdf,
    task,
    ocrError,
    stopped = false;
  const scores = [],
    corrections = [];
  const stop = () => {
    if (stopped) return;
    stopped = true;
    worker?.terminate().catch(() => {});
    task?.destroy()?.catch(() => {});
  };
  // Cancellation must unblock even if a worker is still loading or a network is unavailable.
  let rejectStop;
  const cancelled = new Promise((_, reject) => {
    rejectStop = reject;
  });
  const cancel = () => {
    stop();
    rejectStop(new ReadError('Reading cancelled.'));
  };
  const timeout = setTimeout(() => {
    stop();
    rejectStop(new ReadError('Reading timed out. Try one clear page, or paste its text.'));
  }, 120000);
  signal.addEventListener('abort', cancel, { once: true });
  async function ocr(canvas) {
    check(signal);
    if (!worker) {
      progress('Loading the local Arabic and English reader…');
      const { default: tess } = await import(base() + 'tesseract.mjs');
      check(signal);
      const lang =
        language === 'eng' ? ['eng'] : language === 'ara' ? ['ara', 'eng'] : ['eng', 'ara'];
      worker = await tess.createWorker(lang, 1, {
        workerPath: base() + 'worker.min.js',
        workerBlobURL: false,
        corePath: base() + 'tesseract-core-lstm.wasm.js',
        langPath: base(),
        cacheMethod: 'none',
        gzip: true,
        logger: (e) => {
          if (!stopped && e.status === 'recognizing text')
            progress('Reading this page on your device · ' + Math.round(e.progress * 100) + '%');
        },
        errorHandler: () => {
          ocrError = true;
          rejectStop(
            new ReadError(
              'The local scan engine could not read this file. Try a clearer image or paste text.',
            ),
          );
        },
      });
      if (stopped) {
        await worker.terminate();
        throw new ReadError('Reading cancelled.');
      }
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '1',
        user_defined_dpi: '220',
      });
    }
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
    check(signal);
    scores.push(Math.round(data.confidence));
    const refined = refineScan(canvas, data);
    corrections.push(...refined.edits.map((e) => ({ before: clean(e.before), after: e.after })));
    return clean(refined.text).replace(/ {5,}/g, '\t');
  }
  async function extract() {
    const pages = [];
    if (ext === 'pdf') {
      progress('Opening the PDF on your device…');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-'))
        throw new ReadError('This file has no PDF header. Choose a valid PDF.');
      const lib = await import(base() + 'pdf.mjs');
      check(signal);
      lib.GlobalWorkerOptions.workerSrc = base() + 'pdf.worker.mjs';
      task = lib.getDocument({
        data: bytes,
        isEvalSupported: false,
        enableXfa: false,
        disableAutoFetch: true,
        useWorkerFetch: false,
        useWasm: false,
        enableHWA: false,
        maxImageSize: 25000000,
        canvasMaxAreaInBytes: 20000000,
        isOffscreenCanvasSupported: false,
        useSystemFonts: true,
        verbosity: 0,
      });
      task.onPassword = () =>
        rejectStop(
          new ReadError('Use a masked PDF without a password. Never enter passwords here.'),
        );
      pdf = await task.promise;

      if (pdf.numPages > 8) throw new ReadError('Choose up to 8 PDF pages at a time.');
      if (previewPage) {
        if (!Number.isInteger(previewPage) || previewPage < 1 || previewPage > pdf.numPages)
          throw new ReadError('Choose an existing page.');
        return raster(await pdf.getPage(previewPage));
      }
      for (let n = 1; n <= pdf.numPages; n++) {
        check(signal);
        progress('Reading page ' + n + ' of ' + pdf.numPages + '…');
        const page = await pdf.getPage(n);
        let text = forceScan ? '' : pageText((await page.getTextContent()).items);
        if (text.replace(/\s/g, '').length < 10) {
          const canvas = await raster(page);
          try {
            text = await ocr(canvas);
          } finally {
            canvas.width = canvas.height = 0;
          }
        }
        if (!text.trim())
          throw new ReadError(
            'No readable text on page ' + n + '. Try a clearer scan or paste the text.',
          );
        pages.push(text);
        page.cleanup();
      }
    } else {
      progress('Opening the image locally…');
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (
        !(
          (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) ||
          (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
          (new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP' &&
            new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF')
        )
      )
        throw new ReadError('Use a real PNG, JPEG or WebP image.');
      const bmp = await createImageBitmap(file);
      try {
        const { ctx, canvas } = canvasFor(bmp.width, bmp.height, Math.min(2, 1900 / bmp.width));
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        if (previewPage) return canvas;
        try {
          pages.push(await ocr(canvas));
        } finally {
          canvas.width = canvas.height = 0;
        }
      } finally {
        bmp.close();
      }
    }
    const text = pages.join('\n');
    if (!text.trim() || text.length > 160000)
      throw new ReadError('No readable text, or the document is too long. Try one clear page.');
    const starts = [];
    let start = 1;
    for (const page of pages) {
      starts.push(start);
      start += page.split('\n').length;
    }
    return {
      text,
      pages: pages.length,
      corrections,
      starts,
      method: scores.length ? 'On-device OCR' : 'PDF text',
      confidence: scores.length ? Math.min(...scores) : null,
    };
  }
  try {
    return await Promise.race([extract(), cancelled]);
  } catch (e) {
    if (e instanceof ReadError) throw e;
    if (e?.name === 'PasswordException')
      throw new ReadError('Use a masked PDF without a password.');
    throw new ReadError(
      ocrError
        ? 'Could not read this scan. Paste the text instead.'
        : 'This document could not be opened. Check the file and connection for the first use, or paste text.',
    );
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
    stop();
  }
}
