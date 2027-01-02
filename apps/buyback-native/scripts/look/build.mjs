// The app in a browser, to draw the store pictures without a Mac: LOOK_TOOLS=<folder with esbuild, react-native-web and react-dom> node scripts/look/build.mjs <out>
// Native modules are stand-ins (stubs.mjs). The bar is the one the kit draws itself (Android's), on every device.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { STUBS } from './stubs.mjs';

const HERE = import.meta.dirname, APP = path.resolve(HERE, '../..'), OUT = path.resolve(process.argv[2] ?? '/tmp/buyback-look');
const TOOLS = process.env.LOOK_TOOLS ?? APP, app = createRequire(`${APP}/package.json`), tools = createRequire(`${TOOLS}/x.js`);
const esbuild = tools('esbuild'), dom = (p) => (p === 'react' || p.startsWith('react/') ? app.resolve(p) : tools.resolve(p));
await esbuild.build({
  entryPoints: [`${HERE}/entry.jsx`], bundle: true, outfile: `${OUT}/app.js`, format: 'iife', jsx: 'automatic', platform: 'browser', logLevel: 'error', target: 'chrome120',
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', 'process.env.EXPO_OS': '"web"', global: 'globalThis' },
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'], mainFields: ['browser', 'module', 'main'], loader: { '.js': 'jsx', '.png': 'dataurl', '.jpg': 'dataurl', '.ttf': 'dataurl' },
  nodePaths: [`${APP}/node_modules`, `${TOOLS}/node_modules`],
  plugins: [{ name: 'phone', setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: `${HERE}/rn.js` }));
    b.onResolve({ filter: /^rnw$/ }, () => ({ path: tools.resolve('react-native-web').replace('/dist/cjs/', '/dist/') }));
    b.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, (a) => ({ path: dom(a.path) }));
    b.onResolve({ filter: /.*/ }, (a) => (a.path in STUBS ? { path: a.path, namespace: 'stub' } : /^react-native\/|^@expo\/ui|^@maplibre\/|^(react-native-pdf|react-native-blob-util|expo-(audio|camera|image-picker|document-picker|web-browser|auth-session|file-system|sharing|widgets|application))($|\/)/.test(a.path) ? { path: 'any', namespace: 'stub' } : null));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: STUBS[a.path] ?? STUBS.any, loader: 'jsx', resolveDir: APP }));
  } }]
});
fs.writeFileSync(`${OUT}/index.html`, '<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0}#root{display:flex}body{font-family:Inter,-apple-system,"Helvetica Neue",Arial,sans-serif;overflow:hidden}::-webkit-scrollbar{display:none}div[dir=auto],div[dir=ltr],span{font-family:Inter,Arial,sans-serif!important}</style></head><body><div id=root></div><script src=/app.js></script></body></html>');
console.log(OUT, `${(fs.statSync(`${OUT}/app.js`).size / 1e6).toFixed(2)} MB`);
