import { build } from 'esbuild';
import { cp, copyFile, mkdir, rm } from 'node:fs/promises';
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
