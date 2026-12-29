import { build } from 'vite';
import tailwindcss from '@tailwindcss/postcss';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const result = await build({
  configFile: false,
  publicDir: false,
  css: { postcss: { plugins: [tailwindcss()] } },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    lib: { entry: 'scripts/offline.jsx', name: 'Planner', formats: ['iife'] },
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const assets = (Array.isArray(result) ? result : [result]).flatMap(
  (item) => item.output,
);
const js = assets.find((a) => a.type === 'chunk').code;
const css = assets.find((a) => a.fileName.endsWith('.css')).source;
const data = {};
for (const [term, file] of Object.entries({
  fall2026: 'courses',
  spring2027: 'spring-2027',
})) {
  data[term] = JSON.parse(await readFile(`public/data/${file}.json`, 'utf8'));
}
await mkdir('out', { recursive: true });
await writeFile(
  'out/UCAS-planner.html',
  `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>国科大研究生选课规划</title><style>${css}</style></head>
<body><div id="root"></div><script>window.ucasData=${JSON.stringify(data).replaceAll('<', '\\u003c')};</script>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`,
);
console.log('已生成 out/UCAS-planner.html');
