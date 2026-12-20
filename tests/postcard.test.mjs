import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShareText, postcardFilename, postcardExtraLine, renderPostcard } from '../src/postcard.js';

const summary = {
  mode: 'daily',
  routeDate: '2026-12-19',
  seed: 123456,
  distance: 2200,
  timeSec: 82,
  maxSpeed: 38,
  hits: 0,
  offroadTime: 0,
  stars: 3,
  badges: ['零碰撞', '零出界', '完美抵达'],
  stamps: ['meadow', 'tunnel', 'city', 'desert', 'mountain'],
};

test('分享文案包含日期、里程、碰撞、邮戳与挑战链接', () => {
  const text = buildShareText(summary, 'https://everwynn.github.io/road-of-the-day/?date=2026-12-19&seed=123456');
  assert.match(text, /Road of the Day/);
  assert.match(text, /2026-12-19/);
  assert.match(text, /2\.20 km/);
  assert.match(text, /0 碰撞/);
  assert.match(text, /5 枚邮戳/);
  assert.match(text, /来跑同一条/);
  assert.match(text, /https:\/\/everwynn\.github\.io\/road-of-the-day\/\?date=2026-12-19&seed=123456/);
});

test('分享文案在无链接时仍可用，缺省字段不出现 undefined', () => {
  const text = buildShareText({ routeDate: '2026-12-19', distance: 2200, hits: 0, stamps: [] });
  assert.doesNotMatch(text, /undefined/);
  assert.match(text, /0 枚邮戳/);
});

test('明信片文件名包含路线日期与里程', () => {
  assert.equal(postcardFilename(summary), 'roadoftheday-2026-12-19-2.20km.png');
  assert.equal(postcardFilename({ routeDate: '../bad date', distance: 0 }), 'roadoftheday-road-date-0.00km.png');
  assert.equal(postcardFilename({}), 'roadoftheday-road-0.00km.png');
});

test('英文分享文案包含英文关键词且不混入中文', () => {
  const text = buildShareText(summary, 'https://everwynn.github.io/road-of-the-day/?date=2026-12-19&seed=123456', 'en');
  assert.match(text, /Road of the Day/);
  assert.match(text, /2026-12-19/);
  assert.match(text, /2\.20 km/);
  assert.match(text, /0 hits/);
  assert.match(text, /5 stamps/);
  assert.match(text, /same road/);
  assert.doesNotMatch(text, /碰撞|邮戳|来跑同一条/);
  const noDate = buildShareText({ distance: 0, hits: 0, stamps: [] }, '', 'en');
  assert.match(noDate, /Today/);
  assert.doesNotMatch(noDate, /undefined/);
});

test('分享文案在有今日偶遇时带上偶遇名，无偶遇时不拼空段', () => {
  const zh = buildShareText({ ...summary, weather: 'dusk', wind: 'tail', encounter: 'snowman' }, '');
  assert.match(zh, /今日偶遇：雪人/);
  assert.match(zh, /5 枚邮戳/);
  const en = buildShareText({ ...summary, encounter: 'exitRainbow' }, '', 'en');
  assert.match(en, /Today's find: Exit rainbow/);
  assert.doesNotMatch(en, /undefined/);
  const plain = buildShareText({ ...summary, encounter: '' }, '');
  assert.doesNotMatch(plain, /今日偶遇/);
  const invalid = buildShareText({ ...summary, encounter: 'nope' }, '');
  assert.doesNotMatch(invalid, /偶遇/);
});

test('明信片附加行展示今日路况与偶遇，并随语言切换', () => {
  assert.equal(postcardExtraLine({}, 'zh'), '');
  const zh = postcardExtraLine({ weather: 'dusk', wind: 'tail', encounter: 'cropCircle' }, 'zh');
  assert.match(zh, /今日路况：黄昏 · 顺风/);
  assert.match(zh, /今日偶遇：麦田怪圈/);
  const en = postcardExtraLine({ weather: 'rain', wind: 'calm', encounter: 'oasisBirds' }, 'en');
  assert.match(en, /Today's road: Rainy night · Calm/);
  assert.match(en, /Today's find: Oasis birds/);
  assert.doesNotMatch(en, /[\u4e00-\u9fa5]/);
  const onlyWeather = postcardExtraLine({ weather: 'snow', wind: 'bogus' }, 'zh');
  assert.equal(onlyWeather, '今日路况：雪线');
});

function makePostcardCtx() {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = {
    calls,
    fillStyle: '', strokeStyle: '', font: '', textAlign: 'left', textBaseline: 'alphabetic', lineWidth: 1,
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    scale() {},
    createLinearGradient() { return grad; },
    fillRect() {},
    beginPath() {}, closePath() {}, arc() {}, arcTo() {}, moveTo() {}, lineTo() {},
    fill() {}, stroke() {}, drawImage() {},
    fillText(text, x, y) { calls.push(['fillText', text, x, y, ctx.font]); },
    measureText(text) { return { width: text.length * 10 }; },
  };
  return ctx;
}

test('明信片顶部品牌条：绘制新品牌字并用实测宽度定位模式标签，避免重叠', () => {
  const ctx = makePostcardCtx();
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  renderPostcard({ canvas, sceneCanvas: null, summary, lang: 'zh' });
  const brand = ctx.calls.find((c) => c[0] === 'fillText' && c[1] === 'ROAD OF THE DAY');
  assert.ok(brand, '顶部品牌条应绘制 ROAD OF THE DAY');
  const mode = ctx.calls.find((c) => c[0] === 'fillText' && /^· 每日一程$/.test(c[1]));
  assert.ok(mode, '顶部品牌条应绘制模式标签');
  const brandWidth = 'ROAD OF THE DAY'.length * 10;
  assert.ok(mode[2] >= brand[2] + brandWidth, '模式标签应排在品牌实测宽度之后，不能与品牌字重叠');
  assert.ok(mode[2] < 400, '模式标签不应挤到右侧日期区域');
});
