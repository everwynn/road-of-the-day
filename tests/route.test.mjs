import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOAL_DISTANCE, STAMP_ORDER, STAMP_INFO,
  todayUTC8, isValidDateStr, seedForDate, normalizeSeed, randomSeed,
  parseRouteParams, buildChallengeUrl, formatDistance, formatDuration,
} from '../src/route.js';

test('todayUTC8 按东八区零点切换日期', () => {
  assert.equal(todayUTC8(Date.parse('2026-12-18T15:59:59Z')), '2026-12-18');
  assert.equal(todayUTC8(Date.parse('2026-12-18T16:00:00Z')), '2026-12-19');
  assert.equal(todayUTC8(Date.parse('2026-12-31T15:59:59Z')), '2026-12-31');
  assert.equal(todayUTC8(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01');
});

test('日期校验拒绝不存在的日期与非法格式', () => {
  assert.equal(isValidDateStr('2026-12-19'), true);
  assert.equal(isValidDateStr('2028-02-29'), true);
  assert.equal(isValidDateStr('2026-02-29'), false);
  assert.equal(isValidDateStr('2026-13-01'), false);
  assert.equal(isValidDateStr('2026-1-1'), false);
  assert.equal(isValidDateStr(''), false);
  assert.equal(isValidDateStr(null), false);
});

test('每日种子由日期确定性派生，范围 1..999999', () => {
  const a = seedForDate('2026-12-19');
  assert.equal(seedForDate('2026-12-19'), a);
  assert.ok(Number.isInteger(a) && a >= 1 && a <= 999999);
  assert.notEqual(seedForDate('2026-12-20'), a);
  for (let d = 1; d <= 31; d++) {
    const s = seedForDate(`2026-01-${String(d).padStart(2, '0')}`);
    assert.ok(s >= 1 && s <= 999999);
  }
});

test('normalizeSeed 只接受数字并归一到 1..999999', () => {
  assert.equal(normalizeSeed('123456'), 123456);
  assert.equal(normalizeSeed(' 42 '), 42);
  assert.equal(normalizeSeed(999999), 999999);
  assert.equal(normalizeSeed('abc'), null);
  assert.equal(normalizeSeed('-5'), null);
  assert.equal(normalizeSeed('1.5'), null);
  assert.equal(normalizeSeed(''), null);
  assert.equal(normalizeSeed(null), null);
  assert.ok(normalizeSeed('1000000') >= 1 && normalizeSeed('1000000') <= 999999);
});

test('randomSeed 使用注入随机源并落在 1..999999', () => {
  assert.equal(randomSeed(() => 0), 1);
  assert.equal(randomSeed(() => 0.9999999), 1000000 - 1);
  const v = randomSeed(() => 0.5);
  assert.ok(v >= 1 && v <= 999999);
});

test('parseRouteParams：无参数时进入今日一程', () => {
  const now = Date.parse('2026-12-19T04:00:00Z');
  const r = parseRouteParams('', now);
  assert.deepEqual(r, {
    date: '2026-12-19',
    seed: seedForDate('2026-12-19'),
    daily: true,
    shared: false,
  });
});

test('parseRouteParams：指定历史日期进入同路挑战', () => {
  const now = Date.parse('2026-12-19T04:00:00Z');
  const r = parseRouteParams('?date=2026-12-18', now);
  assert.equal(r.date, '2026-12-18');
  assert.equal(r.seed, seedForDate('2026-12-18'));
  assert.equal(r.daily, false);
  assert.equal(r.shared, true);
});

test('parseRouteParams：显式 seed 优先并标记为 challenge', () => {
  const now = Date.parse('2026-12-19T04:00:00Z');
  const r = parseRouteParams('?date=2026-12-18&seed=123456', now);
  assert.deepEqual(r, { date: '2026-12-18', seed: 123456, daily: false, shared: true });

  const onlySeed = parseRouteParams('?seed=42', now);
  assert.deepEqual(onlySeed, { date: '2026-12-19', seed: 42, daily: false, shared: true });
});

test('parseRouteParams：非法参数回退到今日', () => {
  const now = Date.parse('2026-12-19T04:00:00Z');
  const r = parseRouteParams('?date=2026-02-30&seed=abc', now);
  assert.deepEqual(r, {
    date: '2026-12-19',
    seed: seedForDate('2026-12-19'),
    daily: true,
    shared: false,
  });
});

test('buildChallengeUrl 清掉旧参数并只保留 date/seed', () => {
  const url = buildChallengeUrl('https://everwynn.github.io/road-of-the-day/?foo=1#x', {
    date: '2026-12-19',
    seed: 123456,
  });
  assert.equal(url, 'https://everwynn.github.io/road-of-the-day/?date=2026-12-19&seed=123456');
  const parsed = parseRouteParams(new URL(url).search, Date.parse('2026-12-20T04:00:00Z'));
  assert.equal(parsed.date, '2026-12-19');
  assert.equal(parsed.seed, 123456);
});

test('格式化里程与用时', () => {
  assert.equal(formatDistance(2200), '2.20 km');
  assert.equal(formatDistance(0), '0.00 km');
  assert.equal(formatDuration(52), '0:52');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(0), '0:00');
});

test('P0 常量：目标 2.2km 覆盖五类邮戳', () => {
  assert.equal(GOAL_DISTANCE, 2200);
  assert.deepEqual(STAMP_ORDER, ['meadow', 'tunnel', 'city', 'desert', 'mountain']);
  for (const key of STAMP_ORDER) {
    assert.ok(STAMP_INFO[key]?.name);
    assert.ok(STAMP_INFO[key]?.color);
  }
});
