// 低配模式纯逻辑：设备/帧率检测、DPR 上限与粒子密度（不依赖 DOM，便于测试）

export const LOW_SPEC = {
  maxDpr: 1,
  particleScale: 0.4,
  fpsThreshold: 26,
  fpsSamples: 3,
};

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

// 设备信号：省流模式、设备内存 <= 2GB、逻辑核心 <= 2
export function detectDeviceLowSpec(env = {}) {
  const e = env && typeof env === 'object' ? env : {};
  if (e.saveData === true) return true;
  const mem = num(e.deviceMemory);
  if (Number.isFinite(mem) && mem > 0 && mem <= 2) return true;
  const cores = num(e.hardwareConcurrency);
  if (Number.isFinite(cores) && cores > 0 && cores <= 2) return true;
  return false;
}

// 档案偏好：true=手动开启，false=手动关闭，null/其它=自动检测
export function resolveLowSpec(pref, env = {}) {
  if (pref === true) return true;
  if (pref === false) return false;
  return detectDeviceLowSpec(env);
}

export function pixelRatioFor(lowSpec, dpr, width) {
  const raw = Number(dpr);
  const ratio = Number.isFinite(raw) && raw > 0 ? raw : 1;
  if (lowSpec) return Math.min(ratio, LOW_SPEC.maxDpr);
  const w = Number(width);
  const cap = Number.isFinite(w) && w < 768 ? 1.5 : 1.75;
  return Math.min(ratio, cap);
}

export function scaledCount(total, lowSpec) {
  const n = Number(total);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return lowSpec ? Math.max(1, Math.round(n * LOW_SPEC.particleScale)) : Math.floor(n);
}

// 自动模式下连续多次低帧率采样才开启低配，避免偶发卡顿误判
export function shouldAutoEnableLowSpec({ pref, lowSpec, fps, lowStreak } = {}) {
  if (pref === true || pref === false || lowSpec) return false;
  const f = num(fps);
  const streak = Number(lowStreak);
  return Number.isFinite(f) && f > 0 && f < LOW_SPEC.fpsThreshold && Number.isFinite(streak) && streak >= LOW_SPEC.fpsSamples;
}
