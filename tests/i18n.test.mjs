import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANG_ORDER, normalizeLang, detectLang, resolveLang, translate, hasKey, getKeys,
} from '../src/i18n.js';

test('normalizeLang 只接受 zh / en，其余返回空串表示跟随浏览器', () => {
  assert.equal(normalizeLang('zh'), 'zh');
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang('fr'), '');
  assert.equal(normalizeLang(''), '');
  assert.equal(normalizeLang(null), '');
  assert.equal(normalizeLang(undefined), '');
});

test('detectLang 按浏览器语言识别中文与英文', () => {
  assert.equal(detectLang('zh-CN'), 'zh');
  assert.equal(detectLang('zh-TW'), 'zh');
  assert.equal(detectLang('zh'), 'zh');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang('en'), 'en');
  assert.equal(detectLang('ja-JP'), 'en');
  assert.equal(detectLang(''), 'en');
  assert.equal(detectLang(undefined), 'en');
});

test('resolveLang 优先使用已保存的语言，空值时回退浏览器语言', () => {
  assert.equal(resolveLang('en', 'zh-CN'), 'en');
  assert.equal(resolveLang('zh', 'en-US'), 'zh');
  assert.equal(resolveLang('', 'zh-CN'), 'zh');
  assert.equal(resolveLang('', 'en-US'), 'en');
  assert.equal(resolveLang(null, 'en-GB'), 'en');
});

test('translate 返回对应语言文案并替换所有参数占位', () => {
  assert.equal(translate('zh', 'overlay.start.daily'), '开始今日一程');
  assert.equal(translate('en', 'overlay.start.daily'), 'Start Daily Drive');
  assert.equal(translate('zh', 'badge.streak', { n: 3 }), '连续 3 天');
  assert.equal(translate('en', 'badge.streak', { n: 3 }), 'Streak 3 days');
  assert.equal(translate('zh', 'toast.milestone', { label: '500 m', tail: '继续向前' }), '500 m 里程牌 · 继续向前');
  assert.equal(translate('zh', 'trip.stamps', { n: 2 }), '邮戳 2/5');
  // 未知 key 回退为 key 本身，未知语言回退中文
  assert.equal(translate('zh', 'no.such.key'), 'no.such.key');
  assert.equal(translate('fr', 'overlay.start.daily'), '开始今日一程');
});

test('中英文案表键集合一致且无空文案', () => {
  assert.deepEqual(LANG_ORDER, ['zh', 'en']);
  const zhKeys = getKeys('zh').sort();
  const enKeys = getKeys('en').sort();
  assert.ok(zhKeys.length >= 100);
  assert.deepEqual(enKeys, zhKeys);
  for (const key of zhKeys) {
    assert.ok(hasKey('zh', key) && hasKey('en', key));
    assert.ok(translate('zh', key).trim().length > 0, `zh 空文案: ${key}`);
    assert.ok(translate('en', key).trim().length > 0, `en 空文案: ${key}`);
  }
  for (const lang of LANG_ORDER) {
    assert.ok(hasKey(lang, 'overlay.start.daily'));
    assert.ok(hasKey(lang, 'postcard.footer'));
    assert.ok(hasKey(lang, 'badge.newBest'));
  }
});
