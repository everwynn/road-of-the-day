import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  write: false,
});

// 包装成可延迟启动的函数：模板首屏先绘制加载画面，再在下一帧后调用 __roadBoot()
const js = `window.__roadBoot=function(){${result.outputFiles[0].text}};`.replace(/<\/script/gi, '<\\/script');
const template = await readFile(path.join(root, 'src/index.template.html'), 'utf8');
if (!template.includes('/*__APP_JS__*/')) {
  throw new Error('template missing /*__APP_JS__*/ placeholder');
}
const html = template.replace('/*__APP_JS__*/', () => js);
await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log(`index.html built: ${(html.length / 1024).toFixed(0)} KB (js ${(js.length / 1024).toFixed(0)} KB)`);
