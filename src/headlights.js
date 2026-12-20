// 车灯纯逻辑：开灯条件、每车型灯光参数、地面光池几何与贴图函数（不依赖 DOM/three，可在 Node 中测试）
// 坐标约定沿用 cars.js：车头朝 -z，灯位直接取自车型 head 部件

export const LIGHT_TUNING = {
  color: 0xfff0d2,
  poolColor: 0xfff2d6,
  baseIntensity: 360,
  penumbra: 0.42, // 半影收窄，扩大全亮内锥，让近地进入真实照明区
  decay: 1.6,
  targetY: 0.06,
  aimRatio: 0.5, // 聚光灯瞄准点位于灯前「光池长度 × 该比例」的地面
  nearGap: 0.04, // 光池近端几乎贴住保险杠下沿（m）
  rows: 12, // 光池沿路采样行数（贴合弯道）
  peakAlpha: 0.32, // 光池叠加峰值透明度（近端高亮后避免第一人称过曝）
  fadeSpeed: 4, // 开灯 / 关灯淡入淡出速度（1/s）
  volumeLengthRatio: 0.42, // 体积光束长度占光池长度的比例
  volumeStartRadius: 0.09, // 体积光束灯口半径（m）
  volumeEndBase: 0.35, // 体积光束远端半径基础值（m）
  volumeSpread: 0.13, // 体积光束每米扩张半径（m/m）
  volumeOpacity: 0.09, // 体积光束叠加透明度上限
};

const OPEN_WEATHER = new Set(['dusk', 'rain', 'mist']);
const FALLBACK_LAMPS = [
  { x: -0.63, y: 0.7, z: -2.26 },
  { x: 0.63, y: 0.7, z: -2.26 },
];

const positive = (v, fallback) => (Number.isFinite(v) && v > 0 ? v : fallback);
const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

// 开灯条件：隧道内不分天气都开；露天只在黄昏 / 雨 / 雾开
export function headlightsOn(weather, biome) {
  if (biome === 'tunnel') return true;
  return OPEN_WEATHER.has(weather);
}

function meanLamp(list) {
  if (!list.length) return null;
  const sum = (i) => list.reduce((acc, p) => acc + p.p[i], 0) / list.length;
  return { x: sum(0), y: sum(1), z: sum(2) };
}

// 从车型部件表提取左右大灯位置（同侧多灯取均值，缺失时回退轿车灯位）
export function headlightLamps(def) {
  const heads = (Array.isArray(def?.parts) ? def.parts : []).filter(
    (p) => p && p.tag === 'head' && Array.isArray(p.p) && p.p.every(Number.isFinite),
  );
  const left = meanLamp(heads.filter((p) => p.p[0] < 0));
  const right = meanLamp(heads.filter((p) => p.p[0] > 0));
  return [left || { ...FALLBACK_LAMPS[0] }, right || { ...FALLBACK_LAMPS[1] }];
}

// 汇总某车型的灯光参数：聚光灯射程 / 张角 / 强度与地面光池长度 / 宽度，均来自车型 def.lights
export function headlightSpec(def) {
  const lamps = headlightLamps(def);
  const l = def?.lights || {};
  const range = positive(l.range, 38);
  const angle = positive(l.angle, 0.46);
  const length = positive(l.poolLength, 16);
  const nearWidth = positive(l.nearWidth, 2.0);
  const farWidth = positive(l.farWidth, Math.max(nearWidth + 2, 8.6));
  const intensity = LIGHT_TUNING.baseIntensity * positive(l.intensity, 1);
  const lampZ = lamps.reduce((acc, p) => acc + p.z, 0) / lamps.length;
  const lampHeight = lamps.reduce((acc, p) => acc + p.y, 0) / lamps.length;
  const nearDistance = Math.abs(lampZ) + LIGHT_TUNING.nearGap;
  const farDistance = nearDistance + length;
  const aimAhead = length * LIGHT_TUNING.aimRatio;
  return {
    id: def?.id || 'sedan',
    lamps,
    lampHeight,
    range,
    angle,
    penumbra: LIGHT_TUNING.penumbra,
    decay: LIGHT_TUNING.decay,
    intensity,
    color: LIGHT_TUNING.color,
    target: { x: 0, y: LIGHT_TUNING.targetY, z: -(Math.abs(lampZ) + aimAhead) },
    pool: {
      length,
      nearWidth,
      farWidth,
      nearDistance,
      farDistance,
      rows: LIGHT_TUNING.rows,
      peakAlpha: LIGHT_TUNING.peakAlpha,
    },
  };
}

// 光池在归一化长度 u 处的半宽（m）：近窄远宽线性展开
export function poolHalfWidth(u, spec) {
  const t = clamp01(u);
  const near = positive(spec?.pool?.nearWidth, 2.0) / 2;
  const far = positive(spec?.pool?.farWidth, 8.6) / 2;
  return near + (far - near) * t;
}

// 光池各行距车头原点的距离（m），从近端到远端单调递增，供几何贴合弯道
export function poolRowDistances(spec) {
  const rawRows = positive(spec?.pool?.rows, LIGHT_TUNING.rows);
  const n = Math.max(1, Math.floor(rawRows));
  const near = Number.isFinite(spec?.pool?.nearDistance) ? spec.pool.nearDistance : 2.6;
  const far = Number.isFinite(spec?.pool?.farDistance) ? spec.pool.farDistance : near + 16;
  const out = new Array(n + 1);
  for (let i = 0; i <= n; i++) out[i] = near + (far - near) * (i / n);
  return out;
}

// 光池贴图 alpha：u 沿长度（0 近车头 → 1 远端），v 横向（0 左 → 1 右）
// 贴近灯头即快速高亮并沿距离衰减，横向边缘羽化；双灯热区近端对准灯位（0.2 / 0.8），远端展开到 0.32 / 0.68
export function poolAlpha(u, v) {
  const t = clamp01(u);
  const s = clamp01(v);
  const enter = smooth(t / 0.025);
  const along = Math.pow(1 - t, 1.5) * enter;
  const edge = smooth(s / 0.16) * smooth((1 - s) / 0.16);
  const peak = 0.2 + 0.12 * t;
  const hot = Math.exp(-((s - peak) ** 2) / (2 * 0.11 * 0.11))
    + Math.exp(-((s - (1 - peak)) ** 2) / (2 * 0.11 * 0.11));
  const core = 0.72 + 0.28 * Math.min(1, hot);
  return clamp01(along * edge * core);
}

// 聚光灯有效强度：低配关闭真实光源只留贴花，其余按淡入淡出系数缩放
export function spotIntensity(spec, fade, lowSpec) {
  if (lowSpec || !spec || !Number.isFinite(spec.intensity)) return 0;
  return spec.intensity * clamp01(fade);
}

// 体积光束沿灯口→远端方向的 alpha：t=0 灯口、t=1 远端；灯口快速起亮、向远端渐隐
export function beamVolumeAlpha(t) {
  const x = clamp01(t);
  return clamp01(Math.pow(1 - x, 3) * smooth(x / 0.04));
}

// 体积光束是否显示：低配（只留地面贴花）与第一人称（看不到灯头、避免灰雾遮挡）隐藏
export function beamVolumeShown(lowSpec, firstPerson) {
  return !lowSpec && !firstPerson;
}

// 体积光束参数：低配或非法 spec 关闭；正常配置按车型光池长度生成锥形光束
// 只在暗场开灯时显示（由主循环结合 fade 与低配控制可见性）
export function beamVolumeSpec(spec, lowSpec) {
  if (lowSpec || !spec || !Number.isFinite(spec.angle)) return null;
  const poolLength = positive(spec?.pool?.length, 16);
  const length = poolLength * LIGHT_TUNING.volumeLengthRatio;
  return {
    length,
    startRadius: LIGHT_TUNING.volumeStartRadius,
    endRadius: LIGHT_TUNING.volumeEndBase + length * LIGHT_TUNING.volumeSpread,
    opacity: LIGHT_TUNING.volumeOpacity,
  };
}
