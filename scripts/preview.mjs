// An offline, double-clickable edition for design reviews. Normal Pages
// builds still stream search, weights and the worker independently.
import { page, styles } from './page.mjs';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

export async function writePreview({ examples, kernel }) {
  const bundle = await build({
    entryPoints: ['docs/app.mjs'],
    bundle: true,
    write: false,
    format: 'esm',
    charset: 'utf8',
    target: ['es2020', 'safari16.4'],
    minify: true,
    define: { GUIDE_EXAMPLES: JSON.stringify(examples) },
    loader: { '.bin': 'binary', '.html': 'text', '.css': 'text', '.svg': 'text' },
    plugins: [
      {
        name: 'inline-guide',
        setup(builder) {
          builder.onLoad({ filter: /\.wat$/ }, () => ({ contents: kernel, loader: 'binary' }));
          // Local files have no origin for a worker script or update cache.
          // Use the same model and delayed main-thread fallback as the site.
          builder.onLoad({ filter: /[\\/]start\.mjs$/ }, () => ({
            contents: [
              "import { startAI } from './local-ai.mjs';",
              "import weights from '../model/guide.bin';",
              "import { init } from '../bankrag/worker.mjs';",
              'export const localAI = startAI(async () => {',
              '  const model = await init(weights.buffer);',
              '  return { async generate(request) {',
              '    await new Promise((resolve) => setTimeout(resolve, 32));',
              '    return model.generate(request);',
              '  }};',
              '});',
            ].join('\n'),
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = bundle.outputFiles[0].text;
  const css = await styles();
  if (/<\/script/i.test(code) || /<\/style/i.test(css)) throw Error('Unsafe inline content');
  let html = (await page())
    .replace(/^\s*<link rel="(?:modulepreload|preload)"[^>]*>\s*$/gm, '')
    .replace(/^\s*<script [^>]*src="(?:start|app)\.mjs"><\/script>\s*$/gm, '')
    .replace('<link rel="stylesheet" href="style.css" />', () => '<style>' + css + '</style>');
  const assets = new Set(
    [...html.matchAll(/(["'])((?:vendor\/)?[\w-]+\.(?:svg|woff2))\1/g)].map((m) => m[2]),
  );
  for (const path of assets) {
    const type = path.endsWith('.svg') ? 'image/svg+xml' : 'font/woff2';
    const data = (await readFile('dist/' + path)).toString('base64');
    for (const quote of ['"', "'"])
      html = html.replaceAll(
        quote + path + quote,
        quote + 'data:' + type + ';base64,' + data + quote,
      );
  }
  if (
    /<script[^>]*\bsrc=|<(?:img|link)[^>]*(?:src|href)=["'](?!data:|https:)|url\((?!["']?(?:data:|#[a-z][\w-]*["']?\)))/i.test(
      html,
    )
  )
    throw Error('The review copy still references a separate file');
  const notices = await Promise.all(
    ['dm-sans-license.txt', 'newsreader-license.txt', 'model-NOTICE.txt', 'model-LICENSE.txt'].map(
      (name) => readFile('dist/vendor/' + name, 'utf8'),
    ),
  );
  const licenses = notices.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const final = html.replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses +
      '</template><script type="module">' +
      code +
      '</script></body>',
  );
  await writeFile('dist/Jordan-Pay-Guide.html', final);
  console.log('Offline review copy written to dist/Jordan-Pay-Guide.html');
}
