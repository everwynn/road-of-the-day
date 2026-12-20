import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROFILE_KEY, createDefaultProfile, normalizeProfile, loadProfile, saveProfile,
  recordRun, getTodayStatus, computeStars, computeBadges, isYesterday,
} from '../src/profile.js';

function run(overrides = {}) {
  return {
    mode: 'daily',
    completed: true,
    date: '2026-12-19',
    seed: 123456,
    distance: 2200,
    timeSec: 80,
    maxSpeed: 40,
    hits: 0,
    offroadTime: 0,
    stamps: ['meadow', 'tunnel', 'city', 'desert', 'mountain'],
    ...overrides,
  };
}

test('默认档案包含完整字段与五枚未点亮邮戳', () => {
  const p = createDefaultProfile();
  assert.equal(p.version, 1);
  assert.equal(p.bestDistance, 0);
  assert.equal(p.bestToday, 0);
  assert.equal(p.todayDate, '');
  assert.equal(p.lastCheckinDate, '');
  assert.equal(p.streak, 0);
  assert.equal(p.bestStreak, 0);
  assert.deepEqual(p.stamps, { meadow: false, tunnel: false, city: false, desert: false, mountain: false });
  assert.deepEqual(p.settings, { muted: false, cameraMode: 0, guideSeen: false, lang: '' });
  assert.equal(p.radio, true);
});

test('电台开关默认开启，只有明确关闭才持久化为关', () => {
  assert.equal(createDefaultProfile().radio, true);
  assert.equal(normalizeProfile({}).radio, true);
  assert.equal(normalizeProfile({ radio: false }).radio, false);
  assert.equal(normalizeProfile({ radio: 'no' }).radio, true);
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const p = createDefaultProfile();
  p.radio = false;
  assert.equal(saveProfile(storage, p), true);
  assert.equal(loadProfile(storage).radio, false);
});

test('normalizeProfile 容忍脏数据并补全缺省字段', () => {
  assert.deepEqual(normalizeProfile(null), createDefaultProfile());
  assert.deepEqual(normalizeProfile('oops'), createDefaultProfile());
  const p = normalizeProfile({
    bestDistance: '1500',
    streak: -3,
    stamps: { city: true, nope: true },
    settings: { muted: true, guideSeen: 1 },
  });
  assert.equal(p.bestDistance, 1500);
  assert.equal(p.streak, 0);
  assert.equal(p.stamps.city, true);
  assert.equal(p.stamps.meadow, false);
  assert.equal('nope' in p.stamps, false);
  assert.equal(p.settings.muted, true);
  assert.equal(p.settings.guideSeen, true);
  assert.equal(p.settings.cameraMode, 0);
});

test('loadProfile/saveProfile 在正常与异常存储下都安全', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const saved = recordRun(createDefaultProfile(), run(), { today: '2026-12-19' });
  assert.equal(saveProfile(storage, saved), true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.bestDistance, 2200);
  assert.equal(loaded.stamps.meadow, true);

  store.set(PROFILE_KEY, '{not json');
  assert.deepEqual(loadProfile(storage), createDefaultProfile());

  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadProfile(broken), createDefaultProfile());
  assert.equal(saveProfile(broken, saved), false);
  assert.deepEqual(loadProfile(null), createDefaultProfile());
  assert.equal(saveProfile(null, saved), false);
});

test('isYesterday 跨月与跨年都正确', () => {
  assert.equal(isYesterday('2026-12-18', '2026-12-19'), true);
  assert.equal(isYesterday('2026-12-19', '2026-12-19'), false);
  assert.equal(isYesterday('2026-11-30', '2026-12-01'), true);
  assert.equal(isYesterday('2026-12-31', '2027-01-01'), true);
  assert.equal(isYesterday('', '2027-01-01'), false);
  assert.equal(isYesterday('2026-12-17', '2026-12-19'), false);
});

test('首次完成今日一程：累计、最佳、打卡与邮戳更新', () => {
  const p = recordRun(createDefaultProfile(), run(), { today: '2026-12-19' });
  assert.equal(p.totalRuns, 1);
  assert.equal(p.totalDistance, 2200);
  assert.equal(p.bestDistance, 2200);
  assert.equal(p.bestToday, 2200);
  assert.equal(p.todayDate, '2026-12-19');
  assert.equal(p.lastCheckinDate, '2026-12-19');
  assert.equal(p.streak, 1);
  assert.equal(p.bestStreak, 1);
  for (const s of ['meadow', 'tunnel', 'city', 'desert', 'mountain']) assert.equal(p.stamps[s], true);
});

test('同一天重复完成不重复累加连续天数，保留今日最佳', () => {
  const first = recordRun(createDefaultProfile(), run({ distance: 2200 }), { today: '2026-12-19' });
  const second = recordRun(first, run({ distance: 2200, hits: 2 }), { today: '2026-12-19' });
  assert.equal(second.streak, 1);
  assert.equal(second.totalRuns, 2);
  assert.equal(second.totalDistance, 4400);
  assert.equal(second.bestToday, 2200);
  assert.equal(second.bestDistance, 2200);
});

test('连续两天完成：streak 递增并重置今日最佳起点', () => {
  const day1 = recordRun(createDefaultProfile(), run(), { today: '2026-12-19' });
  const day2 = recordRun(day1, run({ distance: 2200, stamps: ['meadow'] }), { today: '2026-12-20' });
  assert.equal(day2.streak, 2);
  assert.equal(day2.bestStreak, 2);
  assert.equal(day2.todayDate, '2026-12-20');
  assert.equal(day2.bestToday, 2200);
  assert.equal(day2.bestDistance, 2200);
});

test('中断一天后再次完成：连续天数重置为 1，历史最佳保留', () => {
  const day1 = recordRun(createDefaultProfile(), run(), { today: '2026-12-19' });
  const day2 = recordRun(day1, run(), { today: '2026-12-20' });
  const day4 = recordRun(day2, run({ distance: 1500 }), { today: '2026-12-23' });
  assert.equal(day4.streak, 1);
  assert.equal(day4.bestStreak, 2);
  assert.equal(day4.bestDistance, 2200);
  assert.equal(day4.bestToday, 1500);
});

test('挑战模式不计今日打卡与连续天数，但累计邮戳与里程', () => {
  const base = recordRun(createDefaultProfile(), run(), { today: '2026-12-19' });
  const challenge = recordRun(base, run({
    mode: 'challenge',
    date: '2026-12-10',
    distance: 2200,
    stamps: ['desert'],
  }), { today: '2026-12-20' });
  assert.equal(challenge.streak, 1);
  assert.equal(challenge.lastCheckinDate, '2026-12-19');
  assert.equal(challenge.todayDate, '2026-12-19');
  assert.equal(challenge.totalRuns, 2);
  assert.equal(challenge.totalDistance, 4400);
  assert.equal(challenge.stamps.desert, true);
});

test('getTodayStatus 处理今日已打卡、昨日可续、断档与旧最佳', () => {
  const fresh = createDefaultProfile();
  assert.deepEqual(getTodayStatus(fresh, '2026-12-19'), {
    playedToday: false, streak: 0, bestToday: 0, stampCount: 0,
  });

  const day1 = recordRun(fresh, run(), { today: '2026-12-19' });
  const sameDay = getTodayStatus(day1, '2026-12-19');
  assert.equal(sameDay.playedToday, true);
  assert.equal(sameDay.streak, 1);
  assert.equal(sameDay.bestToday, 2200);
  assert.equal(sameDay.stampCount, 5);

  const nextDay = getTodayStatus(day1, '2026-12-20');
  assert.equal(nextDay.playedToday, false);
  assert.equal(nextDay.streak, 1);
  assert.equal(nextDay.bestToday, 0);

  const missed = getTodayStatus(day1, '2026-12-21');
  assert.equal(missed.streak, 0);
  assert.equal(missed.bestToday, 0);
});

test('今日一程记录最快用时，慢于或等于纪录时不覆盖', () => {
  const first = recordRun(createDefaultProfile(), run({ timeSec: 95 }), { today: '2026-12-19' });
  assert.equal(first.bestTimeSec, 95);
  const slower = recordRun(first, run({ timeSec: 110 }), { today: '2026-12-19' });
  assert.equal(slower.bestTimeSec, 95);
  const faster = recordRun(first, run({ timeSec: 88 }), { today: '2026-12-19' });
  assert.equal(faster.bestTimeSec, 88);
  const challenge = recordRun(createDefaultProfile(), run({ mode: 'challenge', timeSec: 60 }), { today: '2026-12-19' });
  assert.equal(challenge.bestTimeSec, 0);
});

test('computeStars：0 碰撞 0 出界 3 星，轻微失误 2 星，其余 1 星', () => {
  assert.equal(computeStars(run({ completed: false })), 0);
  assert.equal(computeStars(run({ hits: 0, offroadTime: 0 })), 3);
  assert.equal(computeStars(run({ hits: 1, offroadTime: 0 })), 2);
  assert.equal(computeStars(run({ hits: 0, offroadTime: 2.5 })), 2);
  assert.equal(computeStars(run({ hits: 1, offroadTime: 4 })), 2);
  assert.equal(computeStars(run({ hits: 2, offroadTime: 0 })), 1);
  assert.equal(computeStars(run({ hits: 0, offroadTime: 4.1 })), 1);
});

test('computeBadges 组合徽章且不重复', () => {
  assert.deepEqual(computeBadges(run()), ['零碰撞', '零出界', '完美抵达']);
  assert.deepEqual(
    computeBadges(run(), { firstToday: true, streak: 3, newBest: true }),
    ['零碰撞', '零出界', '完美抵达', '今日首次抵达', '连续 3 天', '新纪录'],
  );
  assert.deepEqual(computeBadges(run({ hits: 2, offroadTime: 1 })), []);
  assert.deepEqual(computeBadges(run({ hits: 0, offroadTime: 1.5 })), ['零碰撞']);
  assert.deepEqual(computeBadges(run({ hits: 1, offroadTime: 0 })), ['零出界']);
  assert.deepEqual(computeBadges(run({ completed: false })), []);
});

test('computeBadges 支持英文徽章，中文仍为默认', () => {
  assert.deepEqual(computeBadges(run(), { lang: 'en' }), ['No hits', 'No off-road', 'Perfect arrival']);
  assert.deepEqual(
    computeBadges(run(), { lang: 'en', firstToday: true, streak: 3, newBest: true }),
    ['No hits', 'No off-road', 'Perfect arrival', 'First today', 'Streak 3 days', 'New record'],
  );
  assert.deepEqual(computeBadges(run(), { lang: 'fr' }), ['零碰撞', '零出界', '完美抵达']);
});

test('normalizeProfile 保留合法语言设置，非法值回退为空串', () => {
  assert.equal(normalizeProfile({ settings: { lang: 'en' } }).settings.lang, 'en');
  assert.equal(normalizeProfile({ settings: { lang: 'zh' } }).settings.lang, 'zh');
  assert.equal(normalizeProfile({ settings: { lang: 'fr' } }).settings.lang, '');
  assert.equal(normalizeProfile({ settings: { lang: 123 } }).settings.lang, '');
});

test('低配模式偏好默认自动（null），支持手动开/关并持久化', () => {
  assert.equal(createDefaultProfile().lowSpec, null);
  assert.equal(normalizeProfile({}).lowSpec, null);
  assert.equal(normalizeProfile({ lowSpec: true }).lowSpec, true);
  assert.equal(normalizeProfile({ lowSpec: false }).lowSpec, false);
  assert.equal(normalizeProfile({ lowSpec: 'yes' }).lowSpec, null);
  assert.equal(normalizeProfile({ lowSpec: 1 }).lowSpec, null);
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const p = createDefaultProfile();
  p.lowSpec = false;
  assert.equal(saveProfile(storage, p), true);
  assert.equal(loadProfile(storage).lowSpec, false);
  p.lowSpec = true;
  assert.equal(saveProfile(storage, p), true);
  assert.equal(loadProfile(storage).lowSpec, true);
  // 手动偏好不影响 settings 形状
  assert.deepEqual(loadProfile(storage).settings, { muted: false, cameraMode: 0, guideSeen: false, lang: '' });
});

test('自定义车辆贴图默认无，仅接受合法本地图片 dataURL 并持久化', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal(createDefaultProfile().carSkin, null);
  assert.equal(normalizeProfile({}).carSkin, null);
  assert.equal(normalizeProfile({ carSkin: png }).carSkin, png);
  assert.equal(normalizeProfile({ carSkin: 'https://evil.example/x.png' }).carSkin, null);
  assert.equal(normalizeProfile({ carSkin: 'data:text/html;base64,PHNjcmlwdD4=' }).carSkin, null);
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const p = createDefaultProfile();
  p.carSkin = png;
  assert.equal(saveProfile(storage, p), true);
  assert.equal(loadProfile(storage).carSkin, png);
  // 贴图不影响 settings 形状
  assert.deepEqual(loadProfile(storage).settings, { muted: false, cameraMode: 0, guideSeen: false, lang: '' });
});

test('自定义飘落物默认圆雪仅雪天，合法皮肤持久化且不改变 settings 形状', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.deepEqual(createDefaultProfile().flakeSkin, { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(normalizeProfile({}).flakeSkin, { kind: 'preset', value: 'round', always: false });
  assert.deepEqual(normalizeProfile({ flakeSkin: { kind: 'preset', value: 'star', always: false } }).flakeSkin, { kind: 'preset', value: 'star', always: false });
  assert.deepEqual(normalizeProfile({ flakeSkin: { kind: 'preset', value: 'heart', always: true } }).flakeSkin, { kind: 'preset', value: 'heart', always: true });
  assert.deepEqual(normalizeProfile({ flakeSkin: { kind: 'photo', value: png, always: true } }).flakeSkin, { kind: 'photo', value: png, always: true });
  // 非法值回退默认圆雪（保留 always）
  assert.deepEqual(normalizeProfile({ flakeSkin: { kind: 'custom', value: 'https://evil.example/a.png', always: true } }).flakeSkin, { kind: 'preset', value: 'round', always: true });
  assert.deepEqual(normalizeProfile({ flakeSkin: 'heart' }).flakeSkin, { kind: 'preset', value: 'round', always: false });
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const p = createDefaultProfile();
  p.flakeSkin = { kind: 'custom', value: png, always: true };
  assert.equal(saveProfile(storage, p), true);
  assert.deepEqual(loadProfile(storage).flakeSkin, { kind: 'custom', value: png, always: true });
  // 飘落物偏好不影响 settings 形状
  assert.deepEqual(loadProfile(storage).settings, { muted: false, cameraMode: 0, guideSeen: false, lang: '' });
});

test('车型选择默认轿车，合法车型与常见车漆色持久化且不改变 settings 形状', () => {
  assert.equal(createDefaultProfile().carModel, 'sedan');
  assert.equal(normalizeProfile({}).carModel, 'sedan');
  assert.equal(normalizeProfile({ carModel: 'suv' }).carModel, 'suv');
  assert.equal(normalizeProfile({ carModel: 'sports' }).carModel, 'sports');
  assert.equal(normalizeProfile({ carModel: 'offroad' }).carModel, 'offroad');
  assert.equal(normalizeProfile({ carModel: 'tank' }).carModel, 'sedan');
  assert.equal(normalizeProfile({ carModel: 42 }).carModel, 'sedan');
  assert.equal(normalizeProfile({ carPaint: 'white' }).carPaint, 'white');
  assert.equal(normalizeProfile({ carPaint: 'black' }).carPaint, 'black');
  assert.equal(normalizeProfile({ carPaint: 'silver' }).carPaint, 'silver');
  assert.equal(normalizeProfile({ carPaint: 'blue' }).carPaint, 'blue');
  assert.equal(normalizeProfile({ carPaint: 'spaceship' }).carPaint, 'classic');
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  const p = createDefaultProfile();
  p.carModel = 'offroad';
  p.carPaint = 'silver';
  assert.equal(saveProfile(storage, p), true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.carModel, 'offroad');
  assert.equal(loaded.carPaint, 'silver');
  // 车型与车漆色不影响 settings 形状
  assert.deepEqual(loaded.settings, { muted: false, cameraMode: 0, guideSeen: false, lang: '' });
});
