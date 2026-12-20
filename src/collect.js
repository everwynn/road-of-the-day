// P1 B2/B3：邮戳图鉴、成就与车辆外观的纯逻辑（不依赖 DOM / Three.js，可在 Node 中测试）

import { STAMP_ORDER } from './route.js';

// 五处风景地标：到过对应风景带（点亮邮戳）即收下
export const LANDMARKS = [
  { key: 'windmill', stamp: 'meadow' },
  { key: 'tunnelLights', stamp: 'tunnel' },
  { key: 'neonTower', stamp: 'city' },
  { key: 'oasisArch', stamp: 'desert' },
  { key: 'snowPeak', stamp: 'mountain' },
];

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function completed(run) {
  return Boolean(run && run.completed);
}

// 成就表：check(profile, run, ctx) 基于「已入档的档案 + 本局数据」判定
export const ACHIEVEMENTS = [
  { id: 'firstArrival', check: (p, run) => completed(run) },
  { id: 'noHit', check: (p, run) => completed(run) && num(run.hits) === 0 },
  { id: 'noOffroad', check: (p, run) => completed(run) && num(run.offroadTime) === 0 },
  { id: 'perfectRun', check: (p, run) => completed(run) && num(run.hits) === 0 && num(run.offroadTime) === 0 },
  { id: 'streak3', check: (p) => num(p.bestStreak) >= 3 },
  { id: 'streak7', check: (p) => num(p.bestStreak) >= 7 },
  { id: 'allStamps', check: (p) => STAMP_ORDER.every((key) => Boolean(p.stamps && p.stamps[key])) },
  { id: 'rainRun', check: (p, run) => completed(run) && run.weather === 'rain' },
  { id: 'snowRun', check: (p, run) => completed(run) && run.weather === 'snow' },
  { id: 'softCrush', check: (p, run) => completed(run) && num(run.softHits) >= 50 },
  { id: 'dist10', check: (p) => num(p.totalDistance) >= 10000 },
  { id: 'dist100', check: (p) => num(p.totalDistance) >= 100000 },
  { id: 'challengeRun', check: (p, run) => completed(run) && run.mode === 'challenge' },
  { id: 'runs5', check: (p) => num(p.totalRuns) >= 5 },
  { id: 'secretFireworks', hidden: true, check: (p, run) => completed(run) && run.encounter === 'rooftopFireworks' },
  { id: 'secretRainbow', hidden: true, check: (p, run) => completed(run) && run.encounter === 'exitRainbow' },
];

export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((a) => a.id);

export function hasAchievement(profile, id) {
  if (!profile || typeof profile !== 'object') return false;
  const map = profile.achievements;
  return Boolean(map && typeof map === 'object' && typeof map[id] === 'string');
}

// 依据已更新的档案与本局结果解锁新成就；返回 { unlocked, achievements, profile }
export function unlockAchievements(profile, run, options = {}) {
  const base = profile && typeof profile === 'object' ? profile : {};
  const existing = base.achievements && typeof base.achievements === 'object' ? base.achievements : {};
  const today = typeof options.today === 'string' ? options.today : '';
  const achievements = { ...existing };
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (typeof existing[a.id] === 'string') continue;
    let ok = false;
    try {
      ok = Boolean(a.check(base, run || {}, options));
    } catch {
      ok = false;
    }
    if (ok) {
      achievements[a.id] = today;
      unlocked.push(a.id);
    }
  }
  return { unlocked, achievements, profile: { ...base, achievements } };
}

// 车辆外观：纯配色与配件（车顶架/轮毂/尾灯/车灯），不影响速度、碰撞与操控
export const PAINTS = [
  {
    id: 'classic', body: 0xe25a3d, roof: 0xf6efe0, cabin: 0x2b3d52,
    wheel: 0x1d1f24, tail: 0xff4a3a, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98,
    unlock: null,
  },
  {
    id: 'wheat', body: 0xf2b544, roof: 0xfff3d6, cabin: 0x4a3b2a,
    wheel: 0x2a2a30, tail: 0xff5a4a, head: 0xfff2c4, rack: true, rackColor: 0x9b6b3d,
    unlock: { type: 'distance', value: 4400 },
  },
  {
    id: 'dune', body: 0xd9b36c, roof: 0xf3e4c2, cabin: 0x3c4a5a,
    wheel: 0x2b2f36, tail: 0xff6a4a, head: 0xffeccb, rack: true, rackColor: 0x7d6548,
    unlock: { type: 'streak', value: 3 },
  },
  {
    id: 'snow', body: 0xe8eef5, roof: 0xffffff, cabin: 0x3a4c66,
    wheel: 0x3a4048, tail: 0xff5a5a, head: 0xfff6dc, rack: false, rackColor: 0xb9c0c6,
    unlock: { type: 'stamps', value: STAMP_ORDER.length },
  },
  {
    id: 'neon', body: 0x7b61ff, roof: 0x2de2e6, cabin: 0x1a1f33,
    wheel: 0x22252e, tail: 0xff4fd8, head: 0xb9f7ff, rack: true, rackColor: 0x2de2e6,
    unlock: { type: 'achievement', id: 'noHit' },
  },
];

export const PAINT_IDS = PAINTS.map((p) => p.id);

// 常见车漆色：全部免费，所有车型通用；原有 5 套解锁涂装（PAINTS）保留不变
export const CAR_COLORS = [
  {
    id: 'white', body: 0xf1f4f8, roof: 0xdde3ea, cabin: 0x263447,
    wheel: 0x1d1f24, tail: 0xff4a3a, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
  {
    id: 'black', body: 0x22262e, roof: 0x14171d, cabin: 0x11161f,
    wheel: 0x15171c, tail: 0xff5447, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
  {
    id: 'silver', body: 0xb7bfcb, roof: 0x8e98a8, cabin: 0x243041,
    wheel: 0x1d1f24, tail: 0xff4a3a, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
  {
    id: 'red', body: 0xd23a30, roof: 0xf2ebe0, cabin: 0x2b1d22,
    wheel: 0x1d1f24, tail: 0xff5447, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
  {
    id: 'blue', body: 0x2f6bd8, roof: 0xe7eef8, cabin: 0x16243a,
    wheel: 0x1d1f24, tail: 0xff4a3a, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
  {
    id: 'yellow', body: 0xf0b431, roof: 0x2b2f36, cabin: 0x1f2937,
    wheel: 0x1c1e22, tail: 0xff4a3a, head: 0xfff0c0, rack: false, rackColor: 0x8a8f98, unlock: null,
  },
];

export const CAR_COLOR_IDS = CAR_COLORS.map((c) => c.id);
export const ALL_PAINTS = [...CAR_COLORS, ...PAINTS];
export const ALL_PAINT_IDS = ALL_PAINTS.map((p) => p.id);

export function getPaint(id) {
  return ALL_PAINTS.find((p) => p.id === id) || PAINTS[0];
}

export function stampCount(profile) {
  const stamps = profile && typeof profile === 'object' && profile.stamps ? profile.stamps : {};
  return STAMP_ORDER.reduce((n, key) => n + (stamps[key] ? 1 : 0), 0);
}

// 返回 { unlocked, current, target }：current/target 用于车库展示解锁进度
export function paintState(id, profile) {
  const paint = getPaint(id);
  const unlock = paint.unlock;
  if (!unlock) return { unlocked: true, current: 0, target: 0 };
  if (unlock.type === 'distance') {
    const cur = num(profile && profile.totalDistance);
    return { unlocked: cur >= unlock.value, current: cur, target: unlock.value };
  }
  if (unlock.type === 'streak') {
    const cur = num(profile && profile.bestStreak);
    return { unlocked: cur >= unlock.value, current: cur, target: unlock.value };
  }
  if (unlock.type === 'stamps') {
    const cur = stampCount(profile);
    return { unlocked: cur >= unlock.value, current: cur, target: unlock.value };
  }
  if (unlock.type === 'achievement') {
    return { unlocked: hasAchievement(profile, unlock.id), current: 0, target: 0 };
  }
  return { unlocked: false, current: 0, target: 0 };
}
