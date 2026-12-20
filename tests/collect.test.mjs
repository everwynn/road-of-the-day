import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARKS, ACHIEVEMENTS, ACHIEVEMENT_IDS, PAINTS, PAINT_IDS,
  CAR_COLORS, CAR_COLOR_IDS, ALL_PAINTS, ALL_PAINT_IDS,
  unlockAchievements, hasAchievement, getPaint, paintState, stampCount,
} from '../src/collect.js';
import {
  createDefaultProfile, normalizeProfile, recordRun, loadProfile, saveProfile, PROFILE_KEY,
} from '../src/profile.js';
import { STAMP_ORDER } from '../src/route.js';
import { hasKey } from '../src/i18n.js';

const ALL_STAMPS = [...STAMP_ORDER];

function dailyRun(overrides = {}) {
  return {
    mode: 'daily',
    completed: true,
    routeDate: '2026-12-19',
    seed: 20261219,
    distance: 2200,
    timeSec: 86,
    maxSpeed: 38,
    hits: 0,
    offroadTime: 0,
    softHits: 0,
    weather: 'clear',
    wind: 'calm',
    encounter: 'cropCircle',
    stamps: ALL_STAMPS,
    ...overrides,
  };
}

test('图鉴地标覆盖五个风景带，成就 10–30 个且含隐藏成就、id 不重复', () => {
  assert.equal(LANDMARKS.length, 5);
  assert.deepEqual(LANDMARKS.map((l) => l.stamp).sort(), [...STAMP_ORDER].sort());
  assert.ok(ACHIEVEMENTS.length >= 10 && ACHIEVEMENTS.length <= 30, `成就数量 ${ACHIEVEMENTS.length}`);
  assert.equal(new Set(ACHIEVEMENT_IDS).size, ACHIEVEMENTS.length);
  assert.ok(ACHIEVEMENTS.some((a) => a.hidden), '至少有一个隐藏成就');
  for (const a of ACHIEVEMENTS) {
    assert.equal(typeof a.check, 'function');
    assert.ok(hasKey('zh', `ach.${a.id}.title`) && hasKey('en', `ach.${a.id}.title`), `缺成就标题: ${a.id}`);
    assert.ok(hasKey('zh', `ach.${a.id}.desc`) && hasKey('en', `ach.${a.id}.desc`), `缺成就描述: ${a.id}`);
  }
  for (const key of ['ach.hidden.title', 'ach.hidden.desc']) {
    assert.ok(hasKey('zh', key) && hasKey('en', key), `缺隐藏成就文案: ${key}`);
  }
  for (const l of LANDMARKS) {
    assert.ok(hasKey('zh', `landmark.${l.key}`) && hasKey('en', `landmark.${l.key}`), `缺地标文案: ${l.key}`);
  }
});

test('完美完成首次今日一程：解锁抵达/零碰撞/零出界/完美/集齐邮戳，并记录日期', () => {
  const fresh = createDefaultProfile();
  const run = dailyRun();
  const profile = recordRun(fresh, run, { today: '2026-12-19' });
  const res = unlockAchievements(profile, run, { today: '2026-12-19' });
  assert.ok(res.unlocked.includes('firstArrival'));
  assert.ok(res.unlocked.includes('noHit'));
  assert.ok(res.unlocked.includes('noOffroad'));
  assert.ok(res.unlocked.includes('perfectRun'));
  assert.ok(res.unlocked.includes('allStamps'));
  assert.ok(!res.unlocked.includes('challengeRun'));
  assert.ok(!res.unlocked.includes('rainRun'));
  assert.ok(!res.unlocked.includes('snowRun'));
  assert.ok(!res.unlocked.includes('streak3'));
  for (const id of res.unlocked) {
    assert.equal(res.profile.achievements[id], '2026-12-19');
    assert.equal(hasAchievement(res.profile, id), true);
  }
  assert.equal(hasAchievement(res.profile, 'rainRun'), false);

  // 重复结算幂等：已解锁不会再次列为新成就，日期也不会被覆盖
  const again = unlockAchievements({ ...res.profile, bestStreak: 3 }, run, { today: '2026-12-20' });
  assert.ok(!again.unlocked.includes('firstArrival'));
  assert.ok(!again.unlocked.includes('noHit'));
  assert.ok(again.unlocked.includes('streak3'));
  assert.equal(again.profile.achievements.firstArrival, '2026-12-19');
  assert.equal(again.profile.achievements.streak3, '2026-12-20');
});

test('挑战/雨雪/软障碍/隐藏偶遇成就按条件分别触发', () => {
  const base = createDefaultProfile();
  const run = dailyRun({
    mode: 'challenge', hits: 2, offroadTime: 1.5, softHits: 12,
    weather: 'snow', encounter: 'exitRainbow', stamps: ['meadow', 'tunnel'],
  });
  const res = unlockAchievements(base, run, { today: '2026-12-19' });
  assert.ok(res.unlocked.includes('firstArrival'));
  assert.ok(res.unlocked.includes('snowRun'));
  assert.ok(res.unlocked.includes('challengeRun'));
  assert.ok(res.unlocked.includes('secretRainbow'));
  assert.ok(!res.unlocked.includes('noHit'));
  assert.ok(!res.unlocked.includes('noOffroad'));
  assert.ok(!res.unlocked.includes('perfectRun'));
  assert.ok(!res.unlocked.includes('allStamps'));
  assert.ok(!res.unlocked.includes('secretFireworks'));

  const fireworks = unlockAchievements(base, dailyRun({ encounter: 'rooftopFireworks', softHits: 50, weather: 'rain' }), { today: '2026-12-19' });
  assert.ok(fireworks.unlocked.includes('secretFireworks'));
  assert.ok(fireworks.unlocked.includes('rainRun'));
  assert.ok(fireworks.unlocked.includes('softCrush'));

  const almost = unlockAchievements(base, dailyRun({ softHits: 49 }), { today: '2026-12-19' });
  assert.ok(!almost.unlocked.includes('softCrush'));
});

test('累计与连续类成就按档案阈值解锁', () => {
  const base = createDefaultProfile();
  const has = (p, id) => unlockAchievements(p, dailyRun({ stamps: [] }), { today: '2026-12-19' }).unlocked.includes(id);
  assert.equal(has({ ...base, bestStreak: 2 }, 'streak3'), false);
  assert.equal(has({ ...base, bestStreak: 3 }, 'streak3'), true);
  assert.equal(has({ ...base, bestStreak: 7 }, 'streak7'), true);
  assert.equal(has({ ...base, totalDistance: 9999 }, 'dist10'), false);
  assert.equal(has({ ...base, totalDistance: 10000 }, 'dist10'), true);
  assert.equal(has({ ...base, totalDistance: 99999 }, 'dist100'), false);
  assert.equal(has({ ...base, totalDistance: 100000 }, 'dist100'), true);
  assert.equal(has({ ...base, totalRuns: 4 }, 'runs5'), false);
  assert.equal(has({ ...base, totalRuns: 5 }, 'runs5'), true);
});

test('车辆涂装至少 3 套，默认解锁经典款，其余按里程/邮戳/连续打卡/成就解锁', () => {
  assert.ok(PAINTS.length >= 3, `涂装数量 ${PAINTS.length}`);
  assert.equal(new Set(PAINT_IDS).size, PAINTS.length);
  assert.ok(PAINT_IDS.includes('classic'));
  for (const p of PAINTS) {
    assert.equal(typeof p.body, 'number');
    assert.equal(typeof p.roof, 'number');
    assert.ok(hasKey('zh', `paint.${p.id}.name`) && hasKey('en', `paint.${p.id}.name`), `缺涂装名: ${p.id}`);
  }
  assert.deepEqual(getPaint('nope'), getPaint('classic'));

  const fresh = createDefaultProfile();
  assert.equal(paintState('classic', fresh).unlocked, true);
  assert.equal(paintState('wheat', { ...fresh, totalDistance: 4399 }).unlocked, false);
  assert.equal(paintState('wheat', { ...fresh, totalDistance: 4400 }).unlocked, true);
  assert.equal(paintState('dune', { ...fresh, bestStreak: 2 }).unlocked, false);
  assert.equal(paintState('dune', { ...fresh, bestStreak: 3 }).unlocked, true);
  assert.equal(paintState('snow', fresh).unlocked, false);
  assert.equal(paintState('snow', { ...fresh, stamps: { meadow: true, tunnel: true, city: true, desert: true, mountain: true } }).unlocked, true);
  assert.equal(paintState('neon', fresh).unlocked, false);
  assert.equal(paintState('neon', { ...fresh, achievements: { noHit: '2026-12-19' } }).unlocked, true);
  assert.equal(stampCount(fresh), 0);
});

test('档案扩展：默认字段、脏数据归一化与记录邮戳日期', () => {
  const def = createDefaultProfile();
  assert.deepEqual(def.stampDates, { meadow: '', tunnel: '', city: '', desert: '', mountain: '' });
  assert.deepEqual(def.achievements, {});
  assert.equal(def.carPaint, 'classic');

  const dirty = normalizeProfile({
    stamps: { city: true },
    stampDates: { city: '2026-12-18', meadow: 123 },
    achievements: { noHit: '2026-12-18', bogus: 'x', rainRun: true },
    carPaint: 'neon',
  });
  assert.equal(dirty.stampDates.city, '2026-12-18');
  assert.equal(dirty.stampDates.meadow, '');
  assert.deepEqual(dirty.achievements, { noHit: '2026-12-18', rainRun: '' });
  assert.equal(dirty.carPaint, 'neon');
  assert.equal(normalizeProfile({ carPaint: 'spaceship' }).carPaint, 'classic');
  assert.equal(normalizeProfile({ stampDates: 'bad' }).stampDates.meadow, '');

  const day1 = recordRun(createDefaultProfile(), dailyRun({ stamps: ['meadow', 'tunnel'] }), { today: '2026-12-18' });
  assert.equal(day1.stampDates.meadow, '2026-12-18');
  assert.equal(day1.stampDates.tunnel, '2026-12-18');
  assert.equal(day1.stampDates.city, '');
  const day2 = recordRun(day1, dailyRun({ stamps: ['meadow', 'city'] }), { today: '2026-12-19' });
  assert.equal(day2.stampDates.meadow, '2026-12-18', '已有日期不被覆盖');
  assert.equal(day2.stampDates.city, '2026-12-19');

  // 成就与涂装经 save/load 持久化
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const withAch = unlockAchievements(day2, dailyRun(), { today: '2026-12-19' }).profile;
  assert.equal(saveProfile(storage, { ...withAch, carPaint: 'wheat' }), true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.achievements.firstArrival, '2026-12-19');
  assert.equal(loaded.carPaint, 'wheat');
  assert.equal(loaded.stampDates.city, '2026-12-19');
  assert.ok(store.get(PROFILE_KEY).includes('firstArrival'));
});

test('常见车漆色 6 色全部免费，与原有解锁涂装并存且中英文案齐全', () => {
  assert.equal(CAR_COLORS.length, 6, `常见车漆色数量 ${CAR_COLORS.length}`);
  assert.equal(new Set(CAR_COLOR_IDS).size, 6);
  for (const id of CAR_COLOR_IDS) assert.equal(PAINT_IDS.includes(id), false, `基础色不应混入涂装解锁列表: ${id}`);
  assert.equal(ALL_PAINTS.length, PAINT_IDS.length + CAR_COLOR_IDS.length);
  assert.equal(ALL_PAINT_IDS.length, ALL_PAINTS.length);
  // 原始 5 套解锁涂装保持不变
  assert.equal(PAINTS.length, 5);
  const fresh = createDefaultProfile();
  for (const c of CAR_COLORS) {
    assert.equal(c.unlock, null, `${c.id} 应为免费`);
    assert.equal(typeof c.body, 'number');
    assert.equal(typeof c.roof, 'number');
    assert.equal(typeof c.cabin, 'number');
    assert.equal(typeof c.wheel, 'number');
    assert.equal(typeof c.tail, 'number');
    assert.equal(typeof c.head, 'number');
    assert.ok(hasKey('zh', `color.${c.id}`) && hasKey('en', `color.${c.id}`), `缺颜色名: ${c.id}`);
    assert.equal(getPaint(c.id).id, c.id);
    assert.equal(paintState(c.id, fresh).unlocked, true);
  }
  // 原有涂装的解锁条件不受新增基础色影响
  assert.equal(paintState('classic', fresh).unlocked, true);
  assert.equal(paintState('neon', fresh).unlocked, false);
  assert.equal(paintState('wheat', fresh).unlocked, false);
  // 基础色可写入档案
  assert.equal(normalizeProfile({ carPaint: 'white' }).carPaint, 'white');
  assert.equal(normalizeProfile({ carPaint: 'yellow' }).carPaint, 'yellow');
  assert.equal(normalizeProfile({ carPaint: 'spaceship' }).carPaint, 'classic');
});
