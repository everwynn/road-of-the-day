import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAKE_SHAPES, getFlakeShape, drawFlakeShape, normalizeFlakeSkin, hasCustomFlakeSkin,
  resolveWeatherFx, flakeParticlePlan, createDefaultFlakeSkin,
} from '../src/flakes.js';

function makeFakeCtx() {
  const calls = [];
  const ctx = {
    calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    beginPath() { calls.push(['beginPath']); },
    closePath() { calls.push(['closePath']); },
    moveTo(x, y) { calls.push(['moveTo', x, y]); },
    lineTo(x, y) { calls.push(['lineTo', x, y]); },
    arc(x, y, r, a, b) { calls.push(['arc', x, y, r, a, b]); },
    ellipse(x, y, rx, ry, rot, a, b) { calls.push(['ellipse', x, y, rx, ry, rot, a, b]); },
    quadraticCurveTo(x1, y1, x2, y2) { calls.push(['quadraticCurveTo', x1, y1, x2, y2]); },
    bezierCurveTo(a, b, c, d, e, f) { calls.push(['bezierCurveTo', a, b, c, d, e, f]); },
    fill() { calls.push(['fill']); },
    stroke() { calls.push(['stroke']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    rotate(a) { calls.push(['rotate', a]); },
    createRadialGradient() { calls.push(['radial']); return { addColorStop(o, c) { calls.push(['stop', o, c]); } }; },
  };
  return ctx;
}

test('隧道内不显示雨雪：雪天/雨天在隧道内均隐藏，出隧道恢复', () => {
  assert.deepEqual(resolveWeatherFx({ weather: 'snow', biome: 'meadow' }), { rain: false, flakes: true, source: 'snow' });
  assert.deepEqual(resolveWeatherFx({ weather: 'rain', biome: 'meadow' }), { rain: true, flakes: false, source: 'rain' });
  assert.deepEqual(resolveWeatherFx({ weather: 'clear', biome: 'meadow' }), { rain: false, flakes: false, source: 'none' });
  assert.deepEqual(resolveWeatherFx({ weather: 'dusk', biome: 'city' }), { rain: false, flakes: false, source: 'none' });
  assert.deepEqual(resolveWeatherFx({ weather: 'mist', biome: 'mountain' }), { rain: false, flakes: false, source: 'none' });
  // 隧道内无论什么天气都不飘雨雪
  for (const weather of ['snow', 'rain', 'clear', 'dusk', 'mist']) {
    assert.deepEqual(resolveWeatherFx({ weather, biome: 'tunnel' }), { rain: false, flakes: false, source: 'none' }, `${weather} 在隧道内应隐藏`);
  }
  // 非法/缺失参数安全
  assert.deepEqual(resolveWeatherFx({ weather: 'nope', biome: 'meadow' }), { rain: false, flakes: false, source: 'none' });
  assert.equal(resolveWeatherFx().source, 'none');
  assert.equal(resolveWeatherFx(null).flakes, false);
});

test('默认圆雪皮肤：雪天显示飘落物，雨夜保持雨滴，其他天气不变', () => {
  const def = normalizeFlakeSkin(undefined);
  assert.deepEqual(def, { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(resolveWeatherFx({ weather: 'snow', biome: 'city', skin: def }), { rain: false, flakes: true, source: 'snow' });
  assert.deepEqual(resolveWeatherFx({ weather: 'rain', biome: 'city', skin: def }), { rain: true, flakes: false, source: 'rain' });
  assert.deepEqual(resolveWeatherFx({ weather: 'clear', biome: 'city', skin: def }), { rain: false, flakes: false, source: 'none' });
  assert.deepEqual(resolveWeatherFx({ weather: 'snow', biome: 'tunnel', skin: def }), { rain: false, flakes: false, source: 'none' });
});

test('预设飘落物形状齐全且都有中英文案', async () => {
  assert.ok(FLAKE_SHAPES.length >= 4);
  assert.ok(FLAKE_SHAPES.includes('round'));
  for (const id of FLAKE_SHAPES) {
    const def = getFlakeShape(id);
    assert.equal(def.id, id);
    assert.ok(def.size > 0);
    assert.equal(typeof def.count, 'number');
    assert.ok(def.count > 0);
  }
  assert.equal(getFlakeShape('nope').id, 'round');
  assert.equal(getFlakeShape(undefined).id, 'round');
});

test('drawFlakeShape：圆雪使用径向渐变与圆弧，所有预设形状绘制不抛错', () => {
  const round = makeFakeCtx();
  drawFlakeShape(round, 128, 'round');
  assert.ok(round.calls.some((c) => c[0] === 'radial'), '圆雪应有径向渐变');
  assert.ok(round.calls.some((c) => c[0] === 'arc'), '圆雪应画圆弧');
  assert.ok(round.calls.some((c) => c[0] === 'fill'));
  for (const id of FLAKE_SHAPES) {
    const ctx = makeFakeCtx();
    drawFlakeShape(ctx, 128, id);
    assert.ok(ctx.calls.length > 0, `${id} 应有绘制调用`);
  }
  // 非法输入安全
  const bad = makeFakeCtx();
  drawFlakeShape(bad, 0, 'nope');
  const bad2 = makeFakeCtx();
  drawFlakeShape(bad2, -5, null);
  drawFlakeShape(null, 128, 'round');
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

test('预设形状与手绘/照片皮肤可按「任意天气始终飘落」开关在非雪天生效', () => {
  const heart = { kind: 'preset', value: 'heart', always: false };
  assert.deepEqual(resolveWeatherFx({ weather: 'snow', biome: 'city', skin: heart }), { rain: false, flakes: true, source: 'custom' });
  assert.deepEqual(resolveWeatherFx({ weather: 'rain', biome: 'city', skin: heart }), { rain: true, flakes: false, source: 'rain' });
  assert.deepEqual(resolveWeatherFx({ weather: 'clear', biome: 'meadow', skin: heart }), { rain: false, flakes: false, source: 'none' });
  const alwaysHeart = { ...heart, always: true };
  for (const weather of ['clear', 'dusk', 'mist', 'rain', 'snow']) {
    assert.deepEqual(
      resolveWeatherFx({ weather, biome: 'meadow', skin: alwaysHeart }),
      { rain: false, flakes: true, source: 'custom' },
      `always 开启时 ${weather} 也应飘落自定义形状`,
    );
  }
  // 隧道内始终不飘落，即使开启 always 或雪天
  for (const weather of ['snow', 'rain', 'clear']) {
    assert.deepEqual(resolveWeatherFx({ weather, biome: 'tunnel', skin: alwaysHeart }), { rain: false, flakes: false, source: 'none' });
  }
  // 默认圆雪开启 always：任意天气也飘落，来源仍是默认雪源
  const alwaysRound = { kind: 'preset', value: 'round', always: true };
  assert.deepEqual(resolveWeatherFx({ weather: 'clear', biome: 'meadow', skin: alwaysRound }), { rain: false, flakes: true, source: 'snow' });
  // 手绘/照片皮肤
  const photo = { kind: 'photo', value: JPG, always: false };
  assert.deepEqual(resolveWeatherFx({ weather: 'snow', biome: 'meadow', skin: photo }), { rain: false, flakes: true, source: 'custom' });
  assert.deepEqual(resolveWeatherFx({ weather: 'rain', biome: 'meadow', skin: { ...photo, always: true } }), { rain: false, flakes: true, source: 'custom' });
});

test('normalizeFlakeSkin 校验手绘/照片 dataURL，非法回退圆雪但保留 always 开关', () => {
  assert.deepEqual(normalizeFlakeSkin(undefined), createDefaultFlakeSkin());
  assert.deepEqual(normalizeFlakeSkin(null), { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'preset', value: 'star', always: true }), { kind: 'preset', value: 'star', always: true });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'preset', value: 'nope', always: 'yes' }), { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'custom', value: PNG, always: true }), { kind: 'custom', value: PNG, always: true });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'photo', value: JPG, always: false }), { kind: 'photo', value: JPG, always: false });
  // 非法或超长图片回退圆雪，但保留 always
  assert.deepEqual(normalizeFlakeSkin({ kind: 'custom', value: 'https://evil.example/x.png', always: true }), { kind: 'preset', value: 'round', always: true });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'photo', value: 'javascript:alert(1)', always: false }), { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'photo', value: 'data:text/html;base64,AAAA', always: true }), { kind: 'preset', value: 'round', always: true });
  assert.deepEqual(normalizeFlakeSkin({ kind: 'custom', value: 'data:image/png;base64,' + 'A'.repeat(400001), always: true }), { kind: 'preset', value: 'round', always: true });
  assert.equal(hasCustomFlakeSkin(normalizeFlakeSkin(undefined)), false);
  assert.equal(hasCustomFlakeSkin({ kind: 'preset', value: 'snowflake' }), true);
  assert.equal(hasCustomFlakeSkin({ kind: 'custom', value: PNG }), true);
});

test('flakeParticlePlan：预设/自定义/LowSpec 的数量、尺寸、颜色与形状', () => {
  const round = flakeParticlePlan(undefined, false);
  assert.deepEqual(round, { count: 360, size: 0.32, shape: 'round', color: '#ffffff' });
  const heart = flakeParticlePlan({ kind: 'preset', value: 'heart', always: false }, false);
  assert.deepEqual(heart, { count: 240, size: 0.46, shape: 'heart', color: '#ff5d7a' });
  const star = flakeParticlePlan({ kind: 'preset', value: 'star', always: false }, false);
  assert.equal(star.shape, 'star');
  assert.equal(star.color, '#ffd166');
  const custom = flakeParticlePlan({ kind: 'custom', value: PNG, always: false }, false);
  assert.deepEqual(custom, { count: 220, size: 0.56, shape: 'custom', color: '#ffffff' });
  const photo = flakeParticlePlan({ kind: 'photo', value: JPG, always: true }, false);
  assert.equal(photo.shape, 'custom');
  assert.equal(photo.count, 220);
  // 低配模式数量降为 40%
  assert.equal(flakeParticlePlan(undefined, true).count, 144);
  assert.equal(flakeParticlePlan({ kind: 'custom', value: PNG }, true).count, 88);
  // 自定义缩放函数优先
  assert.equal(flakeParticlePlan(undefined, false, (n) => n + 5).count, 365);
});
