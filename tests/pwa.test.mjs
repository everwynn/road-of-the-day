import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const templatePath = new URL('../src/index.template.html', import.meta.url);

test('PWA 元信息：内联 manifest/icons 与主屏 meta，不引入外部资源', async () => {
  const html = await readFile(templatePath, 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<meta\s+name="theme-color"\s+content="#[0-9a-fA-F]{3,8}"\s*\/?>/i);
  assert.match(head, /<meta\s+name="apple-mobile-web-app-capable"\s+content="yes"\s*\/?>/i);
  assert.match(head, /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]+"\s*\/?>/i);
  assert.match(head, /<link\s+rel="apple-touch-icon"\s+href="data:image\/svg\+xml[^"]*"/i);
  assert.match(head, /<link\s+rel="icon"[^>]+href="data:image\/svg\+xml[^"]*"/i);
  const m = head.match(/<link[^>]+rel="manifest"[^>]+href="data:application\/manifest\+json,([^"]+)"/i);
  assert.ok(m, '缺少内联 manifest');
  const manifest = JSON.parse(decodeURIComponent(m[1]));
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.theme_color && manifest.background_color);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^data:image\/svg\+xml;base64,/);
    assert.equal(icon.type, 'image/svg+xml');
  }
  assert.equal(/href="https?:/.test(head), false);
  assert.equal(/src="https?:/.test(head), false);
});

test('低配模式样式：关闭界面模糊以降低开销', async () => {
  const html = await readFile(templatePath, 'utf8');
  assert.match(html, /body\.low-spec\s+[^{]*\{[^}]*backdrop-filter:\s*none/);
});
