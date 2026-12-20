// 刹车灯纯逻辑：高位刹车灯数据校验、刹车触发条件、平滑淡入淡出与配色（不依赖 DOM/three，可在 Node 中测试）

export const BRAKE_TUNING = {
  fadeIn: 14, // 亮起速度（1/s）：踩下瞬间快速点亮
  fadeOut: 8, // 熄灭速度（1/s）：松开后稍慢回落
  tailColor: 0xff9a7a, // 主尾灯刹车增亮色（在涂装尾灯色上叠加）
  lampOffColor: 0x4a1210, // 高位刹车灯熄灭底色（暗红罩壳）
  lampOnColor: 0xff5a40, // 高位刹车灯点亮色
};

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const hex = (v) => (Number.isFinite(v) ? (Math.trunc(v) & 0xffffff) : 0);

// 高位刹车灯部件：只接受合法 box（四参数几何 + 有限位置），返回独立副本供合批构建
export function brakeLampSpec(def) {
  const raw = def && typeof def === 'object' ? def.brake : null;
  if (!raw || typeof raw !== 'object') return null;
  const g = raw.g;
  const p = raw.p;
  if (!Array.isArray(g) || g.length !== 4 || g[0] !== 'box') return null;
  if (!g.slice(1).every((v) => Number.isFinite(v) && v > 0)) return null;
  if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return null;
  return { g: [...g], p: [...p], m: 'brake' };
}

// 刹车灯触发条件：踩刹车（↓/S/触屏减速）、正面撞停、撞击瞬间、抵达终点
export function brakeDemand(input) {
  const i = input && typeof input === 'object' ? input : {};
  if (i.pressing || i.frontBlocked || i.finished) return true;
  return Number.isFinite(i.hitTimer) && i.hitTimer > 0;
}

// 刹车淡入淡出：current 夹紧到 [0,1]，按 active 以 fadeIn/fadeOut 线性逼近目标，接近目标时吸附
export function nextBrakeFade(current, active, dt) {
  const cur = clamp01(current);
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const target = active ? 1 : 0;
  const speed = active ? BRAKE_TUNING.fadeIn : BRAKE_TUNING.fadeOut;
  const dist = Math.abs(target - cur);
  const next = cur + Math.sign(target - cur) * Math.min(dist, step * speed);
  const clamped = clamp01(next);
  return Math.abs(target - clamped) < 0.002 ? target : clamped;
}

// 两个 0xRRGGBB 颜色按 amount（0..1）线性混合
export function mixHex(fromHex, toHex, amount) {
  const t = clamp01(amount);
  const a = hex(fromHex);
  const b = hex(toHex);
  const ch = (shift) => {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    return Math.round(ca + (cb - ca) * t);
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// 主尾灯：以涂装色为基准叠加刹车亮色
export function tailBrakeColor(baseHex, amount) {
  return mixHex(baseHex, BRAKE_TUNING.tailColor, amount);
}

// 高位刹车灯：暗红罩壳 → 亮红
export function brakeLampColor(amount) {
  return mixHex(BRAKE_TUNING.lampOffColor, BRAKE_TUNING.lampOnColor, amount);
}
