import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await cp('docs', 'dist', { recursive: true });
await mkdir('dist/vendor', { recursive: true });
for (const family of ['dm-sans', 'manrope']) {
  const root = 'node_modules/@fontsource-variable/' + family;
  await copyFile(
    root + '/files/' + family + '-latin-wght-normal.woff2',
    'dist/vendor/' + family + '.woff2',
  );
  await copyFile(root + '/LICENSE', 'dist/vendor/' + family + '-license.txt');
}
const root = 'node_modules/@wllama/wllama';
await copyFile(root + '/esm/single-thread/wllama.wasm', 'dist/vendor/wllama.wasm');
await copyFile(root + '/LICENCE', 'dist/vendor/wllama-license.txt');
await copyFile('node_modules/@noble/hashes/LICENSE', 'dist/vendor/hashes-license.txt');
await build({
  entryPoints: ['bankrag/generator.mjs'],
  outfile: 'dist/generator.mjs',
  format: 'esm',
  bundle: true,
  target: 'es2022',
  legalComments: 'inline',
});

// Pages caches static assets for several minutes. Give the entry point and its
// imports the same content stamp so an updated page never uses a cached index.
const files = [
  'app.mjs',
  'questions.mjs',
  'retrieval.mjs',
  'everyday.mjs',
  'places.mjs',
  'place-data.mjs',
  'text.mjs',
  'grounding.mjs',
  'generator.mjs',
  'knowledge.json',
  'style.css',
  'icon.svg',
  'amman.svg',
  'vendor/wllama.wasm',
  'vendor/dm-sans.woff2',
  'vendor/manrope.woff2',
];
const hash = createHash('sha256');
for (const name of files) hash.update(await readFile('dist/' + name));
const version = hash.digest('hex').slice(0, 12);
for (const entry of [
  'index.html',
  'app.mjs',
  'questions.mjs',
  'retrieval.mjs',
  'everyday.mjs',
  'places.mjs',
  'style.css',
  'generator.mjs',
]) {
  const path = 'dist/' + entry;
  const source = await readFile(path, 'utf8');
  const updated = source.replace(/(["'])(\.\/)?([\w./-]+)\1/g, (match, quote, prefix = '', name) =>
    files.includes(name) ? quote + prefix + name + '?v=' + version + quote : match,
  );
  await writeFile(path, updated);
}
