// Versione di prova in un solo file HTML, per claude.ai. Uso: node tools/build-artifact.mjs uscita.html
// Richiede esbuild, percorso in ESBUILD se non è nel progetto.
import { readFileSync as R, writeFileSync as W } from 'node:fs';
const { build } = await import(process.env.ESBUILD || 'esbuild'), root = new URL('../', import.meta.url).pathname;
const js = async (f, format) => (await build({ entryPoints: [root + f], bundle: true, minify: true, format, target: 'es2022', write: false, charset: 'utf8', define: format === 'iife' ? { 'import.meta.url': '""' } : {}, logOverride: { 'empty-import-meta': 'silent' } })).outputFiles[0].text;
const safe = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = R(root + 'css/app.css', 'utf8').replace(/url\(\.\.\/(fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${R(root + f).toString('base64')})`);
const worker = await js('js/worker.js', 'iife'), app = await js('js/app.js', 'iife');
const html = R(root + 'index.html', 'utf8').replace(/^<link rel="(manifest|icon|apple-touch-icon|preload)".*\n/gm, '').replace(/<link rel="stylesheet".*>/, () => `<style>${css}</style>`)
  .replace(/src="(icons\/[^"]+)"/g, (_, f) => `src="data:image/png;base64,${R(root + f).toString('base64')}"`).replace(/^<script>addEventListener\("beforeinstall.*\n/m, '')
  .replace(/<script type="module".*<\/script>/, () => `<script>globalThis.QO_EMBED=true;globalThis.QO_WORKER=${safe(JSON.stringify(worker))};</script>\n<script>${safe(app)}</script>`);
W(process.argv[2], html); console.log(process.argv[2], html.length);
