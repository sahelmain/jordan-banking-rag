import { createReaderAssets } from './reader-assets.mjs';
import { page, styles } from './page.mjs';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import wabt from 'wabt';
import { publishedExamples } from './published.mjs';
import { splitLocations } from './split-locations.mjs';

await rm('dist', { recursive: true, force: true });
await cp('docs', 'dist', { recursive: true });
await writeFile('dist/index.html', await page());
await writeFile('dist/style.css', await styles());
// The scoped seller UI and matching rules are already in the page bundle.
await rm('dist/payout', { recursive: true, force: true });
await rm('dist/order-check', { recursive: true, force: true });
for (const asset of [
  'practice.html',
  'fare.html',
  'study.html',
  'practice.svg',
  'practice.css',
  'activities.css',
])
  await rm('dist/' + asset);
await mkdir('dist/vendor', { recursive: true });
const reader = await createReaderAssets();
for (const family of ['dm-sans', 'newsreader']) {
  const root = 'node_modules/@fontsource-variable/' + family;
  await copyFile(
    root + '/files/' + family + '-latin-wght-normal.woff2',
    'dist/vendor/' + family + '.woff2',
  );
  await copyFile(root + '/LICENSE', 'dist/vendor/' + family + '-license.txt');
}
await copyFile(
  'node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-italic.woff2',
  'dist/vendor/newsreader-italic.woff2',
);
await cp('model/guide.bin', 'dist/guide.bin');
for (const name of ['LICENSE.txt', 'NOTICE.txt'])
  await copyFile('model/' + name, 'dist/vendor/model-' + name);
const bytes = await readFile('dist/guide.bin');
const digest = createHash('sha256').update(bytes).digest('hex');
const assembler = await wabt();
const module = assembler.parseWat('matrix.wat', await readFile('bankrag/matrix.wat', 'utf8'));
module.validate();
const kernel = module.toBinary({}).buffer;
module.destroy();

const knowledge = await readFile('docs/knowledge.json', 'utf8');
const notes = JSON.parse(knowledge);
const examples = publishedExamples(notes);
const { source, cities } = splitLocations(knowledge);
await writeFile('dist/cities.mjs', cities);

// Independent downloads. A slow model host or a failed worker must
// never block the form, local retrieval, questions, or citations. Inline the
// notes in the app and the tiny SIMD kernel in the worker to avoid waterfalls.
await build({
  entryPoints: [
    'docs/app.mjs',
    'docs/payout.mjs',
    'docs/search.mjs',
    'docs/start.mjs',
    'bankrag/worker.mjs',
  ],
  bundle: true,
  external: ['./payout.mjs', './start.mjs', './worker.mjs', './cities.mjs', './search.mjs'],
  outdir: 'dist',
  entryNames: '[name]',
  outExtension: { '.js': '.mjs' },
  target: ['es2020', 'safari16.4'],
  loader: { '.html': 'text', '.css': 'text', '.svg': 'text' },
  charset: 'utf8',
  format: 'esm',
  minify: true,
  define: {
    READER_FOLDER: JSON.stringify(reader.dir),
    GUIDE_EXAMPLES: JSON.stringify(examples),
    MODEL_HASH: JSON.stringify(digest),
    MODEL_SIZE: String(bytes.length),
  },
  plugins: [
    {
      name: 'guide-assets',
      setup(builder) {
        builder.onLoad({ filter: /[\\/]city-index\.mjs$/ }, () => ({
          contents: source,
          loader: 'js',
        }));
        builder.onLoad({ filter: /\.wat$/ }, () => ({ contents: kernel, loader: 'binary' }));
      },
    },
  ],
});

// Page code and imports share a version. The weights use their own full
// SHA-256 in the URL so CSS and content edits do not evict the cached model.
const files = [
  'app.mjs',
  'payout.mjs',
  'search.mjs',
  'start.mjs',
  'worker.mjs',
  'cities.mjs',
  'index.html',
  'style.css',
  'icon.svg',
  'petra.svg',
  'plane.svg',
  'share.png',
  'vendor/dm-sans.woff2',
  'vendor/newsreader.woff2',
  'vendor/newsreader-italic.woff2',
];
const hash = createHash('sha256');
for (const name of files) hash.update(await readFile('dist/' + name));
hash.update(await readFile('scripts/return-worker.js'));
const version = hash.digest('hex').slice(0, 12);
for (const entry of ['index.html', 'app.mjs', 'search.mjs', 'start.mjs', 'style.css']) {
  const path = 'dist/' + entry;
  const source = await readFile(path, 'utf8');
  const updated = source.replace(/(["'])(\.\/)?([\w./-]+)\1/g, (match, quote, prefix = '', name) =>
    files.includes(name) ? quote + prefix + name + '?v=' + version + quote : match,
  );
  await writeFile(path, updated);
}
// Deliver the form, local notes, and immediately answerable questions in
// the first response. Leave the full search code, city list, worker and
// model independently cacheable. Esbuild escapes inline script endings.
const app = await readFile('dist/app.mjs', 'utf8');
const css = await readFile('dist/style.css', 'utf8');
if (/<\/script/i.test(app) || /<\/style/i.test(css)) throw Error('Invalid inline content');
const html = (await readFile('dist/index.html', 'utf8'))
  .replace(
    '<script type="module" src="app.mjs?v=' + version + '"></script>',
    '<meta name="guide-version" content="' + version + '" />',
  )
  .replace(
    '<link rel="stylesheet" href="style.css?v=' + version + '" />',
    () => '<style>' + css + '</style>',
  )
  .replace('/share.png"', '/share.png?v=' + version + '"')
  .replace('</body>', () => '<script type="module">' + app + '</script></body>');
await writeFile('dist/index.html', html);
// Only the public release is eligible for the return-visit cache. The
// model has its own verified store and independent update schedule.
const manifest = [];
for (const file of files) {
  if (['app.mjs', 'style.css', 'share.png'].includes(file)) continue;
  const name = file === 'index.html' ? './' : file + '?v=' + version;
  const digest = createHash('sha256')
    .update(await readFile('dist/' + file))
    .digest('base64');
  manifest.push([name, digest]);
}
await build({
  entryPoints: ['scripts/return-worker.js'],
  outfile: 'dist/guide-sw.js',
  target: ['es2020', 'safari16.4'],
  bundle: true,
  minify: true,
  define: {
    GUIDE_REVISION: JSON.stringify(version),
    READER_MANIFEST: JSON.stringify(reader.manifest),
    GUIDE_MANIFEST: JSON.stringify(manifest),
  },
});
console.log('Guide %s · model %d bytes · SHA-256 %s', version, bytes.length, digest);

if (process.argv.includes('--preview')) {
  const { writePreview } = await import('./preview.mjs');
  await writePreview({ examples, kernel });
}
