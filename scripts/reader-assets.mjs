// Keep PDF.js and Tesseract's LSTM engine off the initial page path.
// The site ships all dependencies from its own origin. No document service or CDN.
import { createHash } from 'node:crypto';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
export async function createReaderAssets() {
  const files = {
    'pdf.mjs': 'pdfjs-dist/legacy/build/pdf.min.mjs',
    'pdf.worker.mjs': 'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
    'tesseract.mjs': 'tesseract.js/dist/tesseract.esm.min.js',
    'worker.min.js': 'tesseract.js/dist/worker.min.js',
    'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
    'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    'ara.traineddata.gz': '@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz',
  };
  const digest = createHash('sha256');
  const manifest = [];
  for (const [name, path] of Object.entries(files)) {
    const data = await readFile('node_modules/' + path);
    const hash = createHash('sha256').update(data).digest('base64');
    digest.update(name + hash);
    manifest.push([name, hash]);
  }
  const dir = 'reader-' + digest.digest('hex').slice(0, 12);
  await mkdir('dist/' + dir);
  for (const [name, path] of Object.entries(files))
    await copyFile('node_modules/' + path, 'dist/' + dir + '/' + name);
  for (const [name, path] of Object.entries({
    'pdfjs-license.txt': 'pdfjs-dist/LICENSE',
    'tesseract-license.txt': 'tesseract.js/LICENSE.md',
    'tesseract-core-license.txt': 'tesseract.js-core/LICENSE',
    'tesseract-min-license.txt': 'tesseract.js/dist/tesseract.min.js.LICENSE.txt',
    'tesseract-worker-license.txt': 'tesseract.js/dist/worker.min.js.LICENSE.txt',
  }))
    await copyFile('node_modules/' + path, 'dist/vendor/' + name);
  await copyFile('scripts/reader-notices.txt', 'dist/vendor/reader-notices.txt');
  return { dir, manifest: manifest.map(([name, digest]) => [dir + '/' + name, digest]) };
}
