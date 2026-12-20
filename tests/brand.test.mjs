import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { translate } from '../src/i18n.js';
import { PROFILE_KEY } from '../src/profile.js';
import { seedForDate, hashString } from '../src/route.js';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
const OLD_BRAND = /open[\s-]?road|开放公路/i;

test('品牌更名：模板 title、主屏名、内联 manifest 与开始页文案均为新品牌', async () => {
  const html = await readFile(join(srcDir, 'index.template.html'), 'utf8');
  assert.match(html, /<title>今日公路 · Road of the Day<\/title>/);
  assert.match(html, /<meta\s+name="apple-mobile-web-app-title"\s+content="Road of the Day">/);
  assert.match(html, /<h1\s+data-i18n="overlay\.h1">今日公路<\/h1>/);
  const m = html.match(/<link[^>]+rel="manifest"[^>]+href="data:application\/manifest\+json,([^"]+)"/i);
  assert.ok(m, '缺少内联 manifest');
  const manifest = JSON.parse(decodeURIComponent(m[1]));
  assert.equal(manifest.name, '今日公路 · Road of the Day');
  assert.equal(manifest.short_name, 'Road of the Day');
});

test('品牌更名：i18n 中英文案与分享/明信片署名使用新品牌', () => {
  assert.equal(translate('zh', 'meta.title'), '今日公路 · Road of the Day');
  assert.equal(translate('zh', 'overlay.h1'), '今日公路');
  assert.equal(translate('en', 'overlay.h1'), 'Road of the Day');
  assert.equal(translate('zh', 'credit'), 'Road of the Day · Everwynn');
  assert.equal(translate('zh', 'postcard.credit'), 'Road of the Day · Everwynn');
  const params = { date: '2026-12-19', dist: '2.20 km', hits: 0, stamps: 5 };
  assert.match(translate('zh', 'share.text', params), /^Road of the Day · 2026-12-19/);
  assert.match(translate('en', 'share.text', params), /^Road of the Day · 2026-12-19/);
  assert.match(translate('zh', 'overlay.eyebrow.daily'), /^ROAD OF THE DAY · /);
  assert.match(translate('en', 'finish.bannerSub'), /^ROAD OF THE DAY · /);
});

test('品牌更名：src 内不再残留旧品牌字样', async () => {
  const files = [];
  const walk = async (dir) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else if (/\.(js|mjs|html)$/.test(e.name)) files.push(full);
    }
  };
  await walk(srcDir);
  assert.ok(files.length > 5);
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, OLD_BRAND, `${file} 仍残留旧品牌字样`);
  }
});

test('品牌更名：本地档案键与每日种子命名空间更新', () => {
  assert.equal(PROFILE_KEY, 'roadofday.v1.profile');
  assert.equal(seedForDate('2026-12-19'), (hashString('road-of-the-day:2026-12-19') % 999999) + 1);
});
