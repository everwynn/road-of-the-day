import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { translate } from '../src/i18n.js';

const templatePath = new URL('../src/index.template.html', import.meta.url);
const buildPath = new URL('../scripts/build.mjs', import.meta.url);

test('首屏加载：模板内置不透明启动画面并覆盖在默认 UI 之上', async () => {
  const html = await readFile(templatePath, 'utf8');
  assert.match(html, /<div id="boot"[^>]*role="status"/);
  assert.match(html, /data-i18n="boot\.loading"/);
  assert.match(html, /#boot\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;[^}]*z-index:\s*\d+/);
  assert.match(html, /body\.ready #boot\s*\{[^}]*opacity:\s*0/);
  assert.ok(html.indexOf('id="boot"') < html.indexOf('/*__APP_JS__*/'), '启动画面必须在应用脚本之前');
  assert.ok(translate('zh', 'boot.loading').trim().length > 0);
  assert.ok(translate('en', 'boot.loading').trim().length > 0);
});

test('首屏加载：应用脚本包装为延迟启动函数，首帧绘制后再执行', async () => {
  const html = await readFile(templatePath, 'utf8');
  const build = await readFile(buildPath, 'utf8');
  assert.match(build, /window\.__roadBoot\s*=\s*function/);
  assert.match(html, /window\.__roadBoot/);
  const tail = html.slice(html.indexOf('/*__APP_JS__*/'));
  assert.match(tail, /requestAnimationFrame/);
  assert.match(tail, /setTimeout/);
});
