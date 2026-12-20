// 尾气纯逻辑：尾口提取、强度模型与生成间隔（不依赖 DOM/three，可在 Node 中测试）

export const EXHAUST_TUNING = {
  maxParticles: 32, // 粒子池上限（单 Points 一次绘制）
  lifeMin: 0.5, // 单颗粒子最短寿命（s）
  lifeMax: 1.0, // 单颗粒子最长寿命（s）
  intervalMax: 0.16, // 尾气最稀时的生成间隔（s）
  intervalMin: 0.06, // 尾气最浓时的生成间隔（s）
  backSpeedMin: 0.9, // 相对车身向后的初速度（m/s）
  backSpeedMax: 1.7,
  riseSpeed: 0.42, // 向上飘升速度（m/s）
  spreadX: 0.16, // 横向扩散速度范围（m/s）
  spreadZ: 0.12, // 前后速度抖动（m/s）
  sizeMin: 0.16, // 初始粒径下限（m）
  sizeMax: 0.4, // 初始粒径上限（m）
  alpha: 0.5, // 初始峰值透明度
  color: 0xdde4ec, // 淡灰白烟雾色
};

const POSITIVE = (v) => Number.isFinite(v) && v > 0;
const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

// 校验单个排气管/内腔口部件并转为尾口描述 { x, y, z, r }；z 为朝向车尾的端面位置
function toTip(part) {
  if (!part || !Array.isArray(part.g) || !Array.isArray(part.p)) return null;
  if (part.p.length !== 3 || !part.p.every(Number.isFinite)) return null;
  const [kind, a, b, c] = part.g;
  if (kind === 'cyl') {
    if (!POSITIVE(a) || !POSITIVE(c)) return null;
    return { x: part.p[0], y: part.p[1], z: part.p[2] + c / 2, r: a };
  }
  if (kind === 'box') {
    if (!POSITIVE(a) || !POSITIVE(b) || !POSITIVE(c)) return null;
    return { x: part.p[0], y: part.p[1], z: part.p[2] + c / 2, r: Math.max(0.01, Math.min(a, b) / 2) };
  }
  return null;
}

// 从车型部件表提取尾气发射点：优先深色内腔口（exhaustTip），缺失时回退外管（exhaust）
export function exhaustTips(def) {
  const parts = Array.isArray(def?.parts) ? def.parts : [];
  const pick = (tag) => parts.filter((p) => p && p.tag === tag).map(toTip).filter(Boolean);
  const tips = pick('exhaustTip');
  if (tips.length) return tips;
  return pick('exhaust');
}

// 尾气强度（0..1）：低速怠速/堵车更明显，高速风稀释变淡；加速与雪天加浓；低配关闭
export function exhaustIntensity({ speed = 24, accelerating = false, weather = 'clear', lowSpec = false } = {}) {
  if (lowSpec) return 0;
  const v = Number.isFinite(speed) ? speed : 24;
  const speedFactor = clamp01(1 - (v - 6) / 34);
  let value = 0.08 + 0.55 * speedFactor;
  if (accelerating) value += 0.35;
  if (weather === 'snow') value *= 1.5;
  return clamp01(value);
}

// 尾气生成间隔（s）：强度越高间隔越短；强度非正或非法时返回 Infinity（不生成）
export function exhaustSpawnInterval(intensity) {
  if (!Number.isFinite(intensity) || intensity <= 0) return Infinity;
  const k = clamp01(intensity);
  return EXHAUST_TUNING.intervalMax - (EXHAUST_TUNING.intervalMax - EXHAUST_TUNING.intervalMin) * k;
}
