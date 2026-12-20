// 路线日期、种子、目标与分享链接的纯逻辑（不依赖 DOM / Three.js，可在 Node 中测试）

export const GOAL_DISTANCE = 2200; // 今日一程 2.2 km：覆盖 1875 m 五风景带循环
export const STAMP_ORDER = ['meadow', 'tunnel', 'city', 'desert', 'mountain'];

export const STAMP_INFO = {
  meadow: { name: '田园', full: '田园 · 麦浪', color: '#f2c14e' },
  tunnel: { name: '隧道', full: '隧道 · 穿越', color: '#9fb2cf' },
  city: { name: '城市', full: '城市 · 黄昏', color: '#ff8b5c' },
  desert: { name: '沙漠', full: '沙漠 · 绿洲', color: '#e6b567' },
  mountain: { name: '山脉', full: '山脉 · 雪线', color: '#c7ddff' },
};

const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SEED_MOD = 999999;

// 固定按东八区切换日期：同一天所有玩家得到同一条路线
export function todayUTC8(nowMs = Date.now()) {
  return new Date(nowMs + UTC8_OFFSET_MS).toISOString().slice(0, 10);
}

export function isValidDateStr(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 日期 -> 1..999999 的确定性种子
export function seedForDate(dateStr) {
  return (hashString(`road-of-the-day:${dateStr}`) % SEED_MOD) + 1;
}

// URL seed -> 1..999999 的整数；非法返回 null
export function normalizeSeed(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return (((Math.trunc(n) - 1) % SEED_MOD) + SEED_MOD) % SEED_MOD + 1;
}

export function randomSeed(rand = Math.random) {
  const raw = Number(rand());
  const r = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
  return Math.floor(r * SEED_MOD) + 1;
}

// 解析 URL 参数：
// - 无参数 / date=今天：daily
// - date=其他日期 或 带 seed：shared / challenge
// - 非法参数回退到今日
export function parseRouteParams(search = '', nowMs = Date.now()) {
  const raw = String(search || '').replace(/^\?/, '');
  const params = new URLSearchParams(raw);
  const today = todayUTC8(nowMs);
  const rawDate = params.get('date');
  const date = isValidDateStr(rawDate) ? rawDate : today;
  const explicitSeed = normalizeSeed(params.get('seed'));

  if (explicitSeed != null) {
    return { date, seed: explicitSeed, daily: false, shared: true };
  }
  return {
    date,
    seed: seedForDate(date),
    daily: date === today,
    shared: date !== today,
  };
}

export function buildChallengeUrl(baseUrl, { date, seed }) {
  const url = new URL(baseUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set('date', date);
  url.searchParams.set('seed', String(normalizeSeed(seed) ?? seed));
  return url.toString();
}

export function formatDistance(meters) {
  const n = Number(meters);
  return `${(Math.max(0, Number.isFinite(n) ? n : 0) / 1000).toFixed(2)} km`;
}

export function formatDuration(seconds) {
  const n = Number(seconds);
  const total = Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
