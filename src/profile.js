// 本地档案、连续打卡、评级与徽章的纯逻辑（存储对象可注入，便于测试）

import { STAMP_ORDER, todayUTC8 } from './route.js';
import { translate, normalizeLang } from './i18n.js';
import { ACHIEVEMENT_IDS, ALL_PAINT_IDS } from './collect.js';
import { normalizeCarSkin } from './car-skin.js';
import { normalizeCarModel } from './cars.js';
import { createDefaultFlakeSkin, normalizeFlakeSkin } from './flakes.js';

export const PROFILE_KEY = 'roadofday.v1.profile';

function nonNegative(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function intNonNegative(value) {
  return Math.floor(nonNegative(value));
}

export function createDefaultProfile() {
  const stamps = {};
  const stampDates = {};
  for (const key of STAMP_ORDER) {
    stamps[key] = false;
    stampDates[key] = '';
  }
  return {
    version: 1,
    bestDistance: 0,
    bestToday: 0,
    bestTimeSec: 0,
    todayDate: '',
    lastCheckinDate: '',
    streak: 0,
    bestStreak: 0,
    totalRuns: 0,
    totalDistance: 0,
    stamps,
    stampDates,
    achievements: {},
    carPaint: 'classic',
    carModel: 'sedan',
    carSkin: null,
    flakeSkin: createDefaultFlakeSkin(),
    radio: true,
    lowSpec: null,
    settings: { muted: false, cameraMode: 0, guideSeen: false, lang: '' },
  };
}

export function normalizeProfile(raw) {
  const def = createDefaultProfile();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;

  const stamps = {};
  const stampDates = {};
  const rawStamps = raw.stamps && typeof raw.stamps === 'object' ? raw.stamps : {};
  const rawDates = raw.stampDates && typeof raw.stampDates === 'object' ? raw.stampDates : {};
  for (const key of STAMP_ORDER) {
    stamps[key] = Boolean(rawStamps[key]);
    stampDates[key] = typeof rawDates[key] === 'string' ? rawDates[key] : '';
  }

  const achievements = {};
  const rawAch = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  for (const id of ACHIEVEMENT_IDS) {
    if (typeof rawAch[id] === 'string') achievements[id] = rawAch[id];
    else if (rawAch[id] === true) achievements[id] = '';
  }

  const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};

  return {
    version: 1,
    bestDistance: nonNegative(raw.bestDistance),
    bestToday: nonNegative(raw.bestToday),
    bestTimeSec: nonNegative(raw.bestTimeSec),
    todayDate: typeof raw.todayDate === 'string' ? raw.todayDate : '',
    lastCheckinDate: typeof raw.lastCheckinDate === 'string' ? raw.lastCheckinDate : '',
    streak: intNonNegative(raw.streak),
    bestStreak: intNonNegative(raw.bestStreak),
    totalRuns: intNonNegative(raw.totalRuns),
    totalDistance: nonNegative(raw.totalDistance),
    stamps,
    stampDates,
    achievements,
    carPaint: ALL_PAINT_IDS.includes(raw.carPaint) ? raw.carPaint : 'classic',
    carModel: normalizeCarModel(raw.carModel),
    carSkin: normalizeCarSkin(raw.carSkin),
    flakeSkin: normalizeFlakeSkin(raw.flakeSkin),
    radio: raw.radio !== false,
    lowSpec: raw.lowSpec === true ? true : raw.lowSpec === false ? false : null,
    settings: {
      muted: Boolean(rawSettings.muted),
      cameraMode: rawSettings.cameraMode === 1 ? 1 : 0,
      guideSeen: Boolean(rawSettings.guideSeen),
      lang: normalizeLang(rawSettings.lang),
    },
  };
}

export function loadProfile(storage) {
  try {
    const text = storage && typeof storage.getItem === 'function' ? storage.getItem(PROFILE_KEY) : null;
    if (!text) return createDefaultProfile();
    return normalizeProfile(JSON.parse(text));
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(storage, profile) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile)));
    return true;
  } catch {
    return false;
  }
}

// 日期字符串（YYYY-MM-DD）是否为后一天的「昨天」
export function isYesterday(prevDate, todayDate) {
  if (typeof prevDate !== 'string' || typeof todayDate !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prevDate) || !/^\d{4}-\d{2}-\d{2}$/.test(todayDate)) return false;
  const prev = Date.parse(`${prevDate}T00:00:00Z`);
  const today = Date.parse(`${todayDate}T00:00:00Z`);
  if (!Number.isFinite(prev) || !Number.isFinite(today)) return false;
  return today - prev === 24 * 60 * 60 * 1000;
}

// 只记录「已抵达终点」的一局（daily / challenge）；随机漫游不入档
export function recordRun(profile, run, options = {}) {
  const base = normalizeProfile(profile);
  const next = {
    ...base,
    stamps: { ...base.stamps },
    stampDates: { ...base.stampDates },
    achievements: { ...base.achievements },
    settings: { ...base.settings },
  };
  if (!run || typeof run !== 'object') return next;

  const today = typeof options.today === 'string' ? options.today : todayUTC8(options.nowMs ?? Date.now());
  const runStamps = Array.isArray(run.stamps) ? run.stamps : [];
  for (const key of runStamps) {
    if (key in next.stamps) {
      if (!next.stampDates[key]) next.stampDates[key] = today;
      next.stamps[key] = true;
    }
  }

  const distance = nonNegative(run.distance);
  next.totalRuns += 1;
  next.totalDistance += distance;

  if (run.mode === 'daily' && run.completed) {
    if (next.todayDate !== today) {
      next.todayDate = today;
      next.bestToday = 0;
    }
    next.bestToday = Math.max(next.bestToday, distance);
    next.bestDistance = Math.max(next.bestDistance, distance);
    const timeSec = nonNegative(run.timeSec);
    if (timeSec > 0 && (next.bestTimeSec === 0 || timeSec < next.bestTimeSec)) {
      next.bestTimeSec = timeSec;
    }

    if (next.lastCheckinDate !== today) {
      next.streak = isYesterday(next.lastCheckinDate, today) ? next.streak + 1 : 1;
      next.bestStreak = Math.max(next.bestStreak, next.streak);
      next.lastCheckinDate = today;
    }
  }

  return next;
}

export function getTodayStatus(profile, today = todayUTC8()) {
  const p = normalizeProfile(profile);
  const alive = p.lastCheckinDate === today || isYesterday(p.lastCheckinDate, today);
  return {
    playedToday: p.lastCheckinDate === today,
    streak: alive ? p.streak : 0,
    bestToday: p.todayDate === today ? p.bestToday : 0,
    stampCount: STAMP_ORDER.reduce((n, key) => n + (p.stamps[key] ? 1 : 0), 0),
  };
}

export function computeStars(run) {
  if (!run || !run.completed) return 0;
  const hits = intNonNegative(run.hits);
  const offroadTime = nonNegative(run.offroadTime);
  if (hits === 0 && offroadTime === 0) return 3;
  if (hits <= 1 && offroadTime <= 4) return 2;
  return 1;
}

export function computeBadges(run, context = {}) {
  if (!run || !run.completed) return [];
  const lang = context.lang === 'en' ? 'en' : 'zh';
  const hits = intNonNegative(run.hits);
  const offroadTime = nonNegative(run.offroadTime);
  const badges = [];
  if (hits === 0) badges.push(translate(lang, 'badge.noHit'));
  if (offroadTime === 0) badges.push(translate(lang, 'badge.noOffroad'));
  if (hits === 0 && offroadTime === 0) badges.push(translate(lang, 'badge.perfect'));
  if (context.firstToday) badges.push(translate(lang, 'badge.firstToday'));
  const streak = intNonNegative(context.streak);
  if (streak > 0) badges.push(translate(lang, 'badge.streak', { n: streak }));
  if (context.newBest) badges.push(translate(lang, 'badge.newBest'));
  return badges;
}
