// 内置车型纯逻辑：车辆部件表、默认值与车型、拍照与贴图参数（不依赖 DOM/three，可在 Node 中测试）
// 坐标约定：车头朝 -z、车尾朝 +z、y 向上；部件几何 g = [类型, ...尺寸]，位置 p = [x, y, z]，旋转 r = [rx, ry, rz]

export const CAR_MODELS = ['sedan', 'suv', 'sports', 'offroad'];
export const DEFAULT_CAR_MODEL = 'sedan';

// BoxGeometry 顶点面顺序：+x, -x, +y, -y, +z, -z
// 返回六面按真实尺寸（宽 x、高 y、长 z）的 UV 尺度，让贴图按物理比例平铺而不是每面挤满整张图
export function worldFaceUVs(w, h, d) {
  const dim = (v) => (Number.isFinite(v) && v > 0 ? v : 1);
  const W = dim(w);
  const H = dim(h);
  const D = dim(d);
  return [
    [D, H], // +x 侧面：长 × 高
    [D, H], // -x 侧面
    [D, W], // +y 顶面（车顶/引擎盖）：长 × 宽
    [D, W], // -y 底面
    [W, H], // +z 车尾：宽 × 高
    [W, H], // -z 车头：宽 × 高
  ];
}

// 将部件分为可合批的组：车轮各自独立（需随车速滚动），
// 其余静态部件按「容器 + 材质」合并为少量网格，大幅减少每帧 draw call
export function groupCarParts(parts = []) {
  const merged = [];
  const byKey = new Map();
  const wheels = [];
  for (const p of Array.isArray(parts) ? parts : []) {
    if (!p) continue;
    if (p.tag === 'wheel') { wheels.push(p); continue; }
    const group = p.tag === 'rack' ? 'rack' : 'body';
    const key = `${group}:${p.m}`;
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = { group, material: p.m, parts: [] };
      byKey.set(key, bucket);
      merged.push(bucket);
    }
    bucket.parts.push(p);
  }
  return { merged, wheels };
}

// 轮子统一为圆柱：构建时对 wheel 几何绕 Z 旋转 90° 让轮轴沿 x，之后可直接绕 x 滚动
function wheelParts(xs, zs, radius, width, seg = 12) {
  const parts = [];
  for (const z of zs) {
    for (const x of xs) {
      parts.push({
        g: ['cyl', radius, radius, width, seg],
        m: 'wheel',
        p: [x, radius, z],
        tag: 'wheel',
      });
    }
  }
  return parts;
}

function roofRack(y, z, boxY, boxH, width = 1.34, railX = 0.62) {
  const parts = [];
  for (const dz of [-0.5, 0.74]) {
    parts.push({ g: ['box', width, 0.05, 0.05], m: 'rack', p: [0, y, z + dz], tag: 'rack' });
  }
  for (const x of [-railX, railX]) {
    parts.push({ g: ['box', 0.05, 0.05, 1.5], m: 'rack', p: [x, y, z], tag: 'rack' });
  }
  parts.push({ g: ['box', 0.9, 0.24, 0.62], m: 'rack', p: [0, boxY, z], tag: 'rack' });
  return parts;
}

// 前大灯本体（常显，head 材质）；左右灯位同时作为聚光灯与地面光池的安装点
function headLamps(lampGeo, x, y, z, lampR) {
  const lamp = (sx) => ({
    g: lampGeo, m: 'head', p: [sx * x, y, z], tag: 'head', ...(lampR ? { r: lampR } : {}),
  });
  return [lamp(-1), lamp(1)];
}

function archParts(xs, zs, y, len, width = 0.1, height = 0.14) {
  const parts = [];
  for (const z of zs) {
    for (const x of xs) {
      parts.push({ g: ['box', width, height, len], m: 'trim', p: [x, y, z], tag: 'arch' });
    }
  }
  return parts;
}

function mirrorParts(x, y, z, w = 0.16, h = 0.09, d = 0.1) {
  return [-x, x].map((mx) => ({ g: ['box', w, h, d], m: 'trim', p: [mx, y, z], tag: 'mirror' }));
}

function plateParts(front, rear, w = 0.42, h = 0.11) {
  return [
    { g: ['box', w, h, 0.025], m: 'plate', p: front, tag: 'plate' },
    { g: ['box', w, h, 0.025], m: 'plate', p: rear, tag: 'plate' },
  ];
}

// 圆管排气：外层金属管 + 略微突出的深色内腔口，让尾端呈现「亮环 + 暗孔」
function exhaustPipe(x, y, z, { r = 0.056, len = 0.18, seg = 10, mat = 'exhaust', innerMat = 'trim', innerRatio = 0.72 } = {}) {
  const innerLen = len * 1.02;
  const tipEnd = z + len / 2 + 0.004;
  return [
    { g: ['cyl', r, r, len, seg], m: mat, p: [x, y, z], r: [Math.PI / 2, 0, 0], tag: 'exhaust' },
    { g: ['cyl', r * innerRatio, r * innerRatio, innerLen, seg], m: innerMat, p: [x, y, tipEnd - innerLen / 2], r: [Math.PI / 2, 0, 0], tag: 'exhaustTip' },
  ];
}

// 矩形排气罩（SUV 双边风格）：外层矩形镀铬罩 + 圆形尾口内腔
function exhaustShroud(x, y, z, { w = 0.22, h = 0.1, depth = 0.08, tipR = 0.038, tipLen = 0.03, mat = 'exhaust', innerMat = 'trim' } = {}) {
  return [
    { g: ['box', w, h, depth], m: mat, p: [x, y, z], tag: 'exhaust' },
    { g: ['cyl', tipR, tipR, tipLen, 10], m: innerMat, p: [x, y, z + depth / 2 + 0.002], r: [Math.PI / 2, 0, 0], tag: 'exhaustTip' },
  ];
}

function handleParts(x, y, z, w = 0.035, h = 0.035, d = 0.16) {
  return [-x, x].map((hx) => ({ g: ['box', w, h, d], m: 'trim', p: [hx, y, z], tag: 'handle' }));
}

export const CAR_MODEL_DEFS = [
  {
    id: 'sedan',
    height: 1.42,
    wheelRadius: 0.37,
    pivotY: 1.35,
    shadow: [1.5, 2.4],
    skinRepeat: { body: [0.55, 0.55], roof: [0.6, 0.6] },
    // 车灯：灯位由 head 部件决定，射程/光池按轿车中等水平
    lights: { range: 38, angle: 0.46, poolLength: 16, nearWidth: 2.0, farWidth: 8.6, intensity: 1.0 },
    // 高位刹车灯：后备箱上沿 / 后窗下沿细灯条
    brake: { g: ['box', 0.52, 0.04, 0.035], p: [0, 0.95, 1.4] },
    parts: [
      // 三厢车身：主体 + 引擎盖 + 后备箱
      { g: ['box', 1.9, 0.5, 4.5], m: 'body', p: [0, 0.62, 0] },
      { g: ['box', 1.8, 0.1, 1.1], m: 'body', p: [0, 0.88, -1.58] },
      { g: ['box', 1.78, 0.1, 0.85], m: 'body', p: [0, 0.88, 1.76] },
      // 梯形棱柱座舱：前挡风倾斜、后窗短促
      { g: ['trap', 1.56, 0.46, 2.5, 1.42, 0.16], m: 'cabin', p: [0, 0.87, 0.15], tag: 'glass' },
      { g: ['box', 1.42, 0.07, 1.52], m: 'roof', p: [0, 1.36, 0.31] },
      // B 柱与窗下沿饰条
      { g: ['box', 0.04, 0.42, 0.12], m: 'trim', p: [-0.792, 1.12, 0.3] },
      { g: ['box', 0.04, 0.42, 0.12], m: 'trim', p: [0.792, 1.12, 0.3] },
      { g: ['box', 0.03, 0.045, 2.1], m: 'trim', p: [-0.795, 0.9, 0.15] },
      { g: ['box', 0.03, 0.045, 2.1], m: 'trim', p: [0.795, 0.9, 0.15] },
      // 前后保险杠、横条格栅、尾灯、侧裙
      { g: ['box', 1.86, 0.18, 0.14], m: 'trim', p: [0, 0.42, -2.24], tag: 'bumper' },
      { g: ['box', 1.86, 0.18, 0.14], m: 'trim', p: [0, 0.42, 2.24], tag: 'bumper' },
      { g: ['box', 0.62, 0.18, 0.06], m: 'trim', p: [0, 0.68, -2.26], tag: 'grille' },
      { g: ['box', 0.56, 0.035, 0.03], m: 'rim', p: [0, 0.69, -2.295], tag: 'grille' },
      { g: ['box', 0.44, 0.13, 0.06], m: 'tail', p: [-0.6, 0.78, 2.26], tag: 'tail' },
      { g: ['box', 0.44, 0.13, 0.06], m: 'tail', p: [0.6, 0.78, 2.26], tag: 'tail' },
      { g: ['box', 0.06, 0.08, 2.5], m: 'trim', p: [-0.94, 0.34, 0], tag: 'skirt' },
      { g: ['box', 0.06, 0.08, 2.5], m: 'trim', p: [0.94, 0.34, 0], tag: 'skirt' },
      ...mirrorParts(1.0, 1.0, -0.82),
      ...handleParts(0.96, 0.8, 0.15),
      ...plateParts([0, 0.43, -2.325], [0, 0.46, 2.325]),
      // 右单出镀铬圆管（家用轿车常见布局）
      ...exhaustPipe(0.55, 0.3, 2.3, { r: 0.056, len: 0.18 }),
      ...wheelParts([-0.86, 0.86], [-1.42, 1.38], 0.37, 0.26),
      ...archParts([-0.97, 0.97], [-1.42, 1.38], 0.72, 0.96),
      ...roofRack(1.44, 0.31, 1.62, 0.24, 1.34, 0.62),
      ...headLamps(['box', 0.4, 0.14, 0.06], 0.63, 0.7, -2.26),
    ],
  },
  {
    id: 'suv',
    height: 1.83,
    wheelRadius: 0.44,
    pivotY: 1.58,
    shadow: [1.58, 2.42],
    skinRepeat: { body: [0.52, 0.52], roof: [0.56, 0.56] },
    // SUV 灯位更高，照射更远、光池更长更宽
    lights: { range: 44, angle: 0.44, poolLength: 18, nearWidth: 2.2, farWidth: 9.4, intensity: 1.07 },
    // 高位刹车灯：车顶后缘扰流板下沿宽灯条
    brake: { g: ['box', 0.7, 0.045, 0.05], p: [0, 1.7, 1.475] },
    parts: [
      // 高车身 + 引擎盖 + 下包围
      { g: ['box', 2.0, 0.58, 4.45], m: 'body', p: [0, 0.88, 0] },
      { g: ['box', 1.9, 0.1, 1.05], m: 'body', p: [0, 1.2, -1.6] },
      { g: ['box', 2.04, 0.22, 4.5], m: 'trim', p: [0, 0.5, 0], tag: 'cladding' },
      // 直立尾门座舱
      { g: ['trap', 1.78, 0.56, 2.85, 2.25, 0.1], m: 'cabin', p: [0, 1.17, 0.2], tag: 'glass' },
      { g: ['box', 1.86, 0.08, 2.36], m: 'roof', p: [0, 1.77, 0.3] },
      // B / C 柱
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [-0.905, 1.46, 0.0] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [0.905, 1.46, 0.0] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [-0.905, 1.46, 0.85] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [0.905, 1.46, 0.85] },
      // 前后保险杠、双横条格栅、纵向尾灯
      { g: ['box', 1.94, 0.22, 0.16], m: 'trim', p: [0, 0.5, -2.24], tag: 'bumper' },
      { g: ['box', 1.94, 0.22, 0.16], m: 'trim', p: [0, 0.5, 2.24], tag: 'bumper' },
      { g: ['box', 0.86, 0.26, 0.06], m: 'trim', p: [0, 0.92, -2.25], tag: 'grille' },
      { g: ['box', 0.8, 0.035, 0.03], m: 'rim', p: [0, 0.97, -2.285], tag: 'grille' },
      { g: ['box', 0.8, 0.035, 0.03], m: 'rim', p: [0, 0.87, -2.285], tag: 'grille' },
      { g: ['box', 0.24, 0.34, 0.06], m: 'tail', p: [-0.8, 0.98, 2.255], tag: 'tail' },
      { g: ['box', 0.24, 0.34, 0.06], m: 'tail', p: [0.8, 0.98, 2.255], tag: 'tail' },
      ...mirrorParts(1.06, 1.28, -1.02, 0.18, 0.1, 0.1),
      ...handleParts(1.005, 1.02, 0.15, 0.035, 0.04, 0.17),
      ...plateParts([0, 0.55, -2.335], [0, 0.62, 2.335]),
      // 双边矩形镀铬排气罩（SUV 常见双边装饰口）
      ...exhaustShroud(-0.62, 0.38, 2.31),
      ...exhaustShroud(0.62, 0.38, 2.31),
      ...wheelParts([-0.88, 0.88], [-1.42, 1.42], 0.44, 0.3),
      ...archParts([-1.04, 1.04], [-1.42, 1.42], 0.86, 1.08, 0.12, 0.18),
      ...roofRack(1.84, 0.3, 2.02, 0.26, 1.4, 0.68),
      ...headLamps(['box', 0.38, 0.16, 0.06], 0.72, 0.96, -2.26),
    ],
  },
  {
    id: 'sports',
    height: 1.16,
    wheelRadius: 0.34,
    pivotY: 1.15,
    shadow: [1.55, 2.4],
    skinRepeat: { body: [0.58, 0.58], roof: [0.66, 0.66] },
    // 跑车灯位最低趴：射程最短，但光束更宽更扁
    lights: { range: 32, angle: 0.5, poolLength: 13.5, nearWidth: 2.1, farWidth: 9.0, intensity: 0.95 },
    // 高位刹车灯：尾翼后缘下方细灯条
    brake: { g: ['box', 0.56, 0.03, 0.03], p: [0, 0.893, 2.245] },
    parts: [
      // 低趴楔形车身：长引擎盖 + 后甲板
      { g: ['box', 1.96, 0.36, 4.55], m: 'body', p: [0, 0.5, 0] },
      { g: ['box', 1.84, 0.1, 1.55], m: 'body', p: [0, 0.7, -1.45] },
      { g: ['box', 1.8, 0.08, 0.55], m: 'body', p: [0, 0.69, 1.85] },
      // 大倾角座舱
      { g: ['trap', 1.52, 0.4, 1.95, 1.12, 0.22], m: 'cabin', p: [0, 0.68, 0.62], tag: 'glass' },
      { g: ['box', 1.34, 0.06, 1.18], m: 'roof', p: [0, 1.1, 0.84] },
      // 侧窗下沿
      { g: ['box', 0.03, 0.035, 1.5], m: 'trim', p: [-0.77, 0.72, 0.62] },
      { g: ['box', 0.03, 0.035, 1.5], m: 'trim', p: [0.77, 0.72, 0.62] },
      // 前铲、后包围 + 扩散器、进气格栅
      { g: ['box', 1.9, 0.07, 0.22], m: 'trim', p: [0, 0.3, -2.22], tag: 'bumper' },
      { g: ['box', 1.86, 0.14, 0.16], m: 'trim', p: [0, 0.36, 2.22], tag: 'bumper' },
      { g: ['box', 1.2, 0.1, 0.16], m: 'trim', p: [0, 0.28, 2.25], tag: 'bumper' },
      { g: ['box', 1.15, 0.14, 0.06], m: 'trim', p: [0, 0.46, -2.29], tag: 'grille' },
      { g: ['box', 0.28, 0.12, 0.05], m: 'trim', p: [-0.73, 0.45, -2.29], tag: 'grille' },
      { g: ['box', 0.28, 0.12, 0.05], m: 'trim', p: [0.73, 0.45, -2.29], tag: 'grille' },
      // 固定尾翼 + 支架
      { g: ['box', 0.07, 0.18, 0.08], m: 'trim', p: [-0.68, 0.83, 2.02] },
      { g: ['box', 0.07, 0.18, 0.08], m: 'trim', p: [0.68, 0.83, 2.02] },
      { g: ['box', 1.7, 0.055, 0.32], m: 'trim', p: [0, 0.94, 2.08], tag: 'wing' },
      { g: ['box', 0.52, 0.085, 0.06], m: 'tail', p: [-0.5, 0.64, 2.28], tag: 'tail' },
      { g: ['box', 0.52, 0.085, 0.06], m: 'tail', p: [0.5, 0.64, 2.28], tag: 'tail' },
      // 侧裙
      { g: ['box', 0.09, 0.09, 2.5], m: 'trim', p: [-0.985, 0.3, 0], tag: 'skirt' },
      { g: ['box', 0.09, 0.09, 2.5], m: 'trim', p: [0.985, 0.3, 0], tag: 'skirt' },
      ...mirrorParts(0.99, 0.86, -0.32, 0.15, 0.075, 0.09),
      ...handleParts(0.985, 0.62, 0.35, 0.03, 0.03, 0.14),
      ...plateParts([0, 0.57, -2.305], [0, 0.52, 2.3], 0.4, 0.1),
      // 中置双出大口径圆管（性能跑车典型布局）
      ...exhaustPipe(-0.13, 0.32, 2.31, { r: 0.062, len: 0.18 }),
      ...exhaustPipe(0.13, 0.32, 2.31, { r: 0.062, len: 0.18 }),
      ...wheelParts([-0.88, 0.88], [-1.48, 1.44], 0.34, 0.3),
      ...archParts([-1.02, 1.02], [-1.48, 1.44], 0.67, 0.92, 0.09, 0.12),
      ...roofRack(1.16, 0.84, 1.33, 0.16, 1.16, 0.56),
      ...headLamps(['box', 0.46, 0.09, 0.06], 0.62, 0.64, -2.27),
    ],
  },
  {
    id: 'offroad',
    height: 1.98,
    wheelRadius: 0.46,
    pivotY: 1.68,
    shadow: [1.6, 2.35],
    skinRepeat: { body: [0.5, 0.5], roof: [0.54, 0.54] },
    // 越野车圆灯位置最高：射程最远、光池最长、亮度最高
    lights: { range: 46, angle: 0.48, poolLength: 19, nearWidth: 2.4, farWidth: 9.6, intensity: 1.12 },
    // 高位刹车灯：车顶后缘窄灯条（硬派越野常置于尾门/车顶后沿）
    brake: { g: ['box', 0.46, 0.055, 0.05], p: [0, 1.835, 1.54] },
    parts: [
      // 高离地车身 + 引擎盖
      { g: ['box', 2.0, 0.62, 4.15], m: 'body', p: [0, 1.0, 0] },
      { g: ['box', 1.88, 0.1, 1.0], m: 'body', p: [0, 1.34, -1.6] },
      // 方正座舱（前后窗接近直立）
      { g: ['trap', 1.84, 0.56, 2.85, 2.55, 0.04], m: 'cabin', p: [0, 1.31, 0.18], tag: 'glass' },
      { g: ['box', 1.9, 0.08, 2.6], m: 'roof', p: [0, 1.9, 0.22] },
      // B / C 柱
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [-0.935, 1.6, 0.1] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [0.935, 1.6, 0.1] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [-0.935, 1.6, 0.95] },
      { g: ['box', 0.045, 0.5, 0.13], m: 'trim', p: [0.935, 1.6, 0.95] },
      // 钢制前后保险杠、防撞杠、直瀑格栅、尾灯
      { g: ['box', 1.98, 0.24, 0.26], m: 'trim', p: [0, 0.78, -2.1], tag: 'bumper' },
      { g: ['box', 1.98, 0.24, 0.26], m: 'trim', p: [0, 0.78, 2.1], tag: 'bumper' },
      { g: ['box', 0.08, 0.4, 0.08], m: 'trim', p: [-0.6, 0.92, -2.27], tag: 'bullbar' },
      { g: ['box', 0.08, 0.4, 0.08], m: 'trim', p: [0.6, 0.92, -2.27], tag: 'bullbar' },
      { g: ['box', 1.36, 0.08, 0.08], m: 'trim', p: [0, 1.08, -2.27], tag: 'bullbar' },
      { g: ['box', 0.78, 0.24, 0.06], m: 'trim', p: [0, 1.02, -2.09], tag: 'grille' },
      { g: ['box', 0.045, 0.2, 0.03], m: 'rim', p: [-0.27, 1.02, -2.12], tag: 'grille' },
      { g: ['box', 0.045, 0.2, 0.03], m: 'rim', p: [-0.09, 1.02, -2.12], tag: 'grille' },
      { g: ['box', 0.045, 0.2, 0.03], m: 'rim', p: [0.09, 1.02, -2.12], tag: 'grille' },
      { g: ['box', 0.045, 0.2, 0.03], m: 'rim', p: [0.27, 1.02, -2.12], tag: 'grille' },
      { g: ['box', 0.18, 0.28, 0.06], m: 'tail', p: [-0.8, 1.16, 2.09], tag: 'tail' },
      { g: ['box', 0.18, 0.28, 0.06], m: 'tail', p: [0.8, 1.16, 2.09], tag: 'tail' },
      // 外挂备胎（竖直贴在车尾）
      { g: ['cyl', 0.34, 0.34, 0.2, 12], m: 'trim', p: [0, 1.12, 2.2], r: [Math.PI / 2, 0, 0], tag: 'spare' },
      // 侧踏板
      { g: ['box', 0.14, 0.07, 1.9], m: 'trim', p: [-1.0, 0.55, 0.05], tag: 'skirt' },
      { g: ['box', 0.14, 0.07, 1.9], m: 'trim', p: [1.0, 0.55, 0.05], tag: 'skirt' },
      ...mirrorParts(1.03, 1.38, -1.1, 0.18, 0.12, 0.1),
      ...handleParts(1.01, 1.08, 0.1, 0.04, 0.045, 0.16),
      ...plateParts([0, 0.78, -2.25], [-0.62, 0.78, 2.25]),
      // 右后高置哑光暗色单出（硬派越野涉水风格）
      ...exhaustPipe(0.68, 0.58, 2.16, { r: 0.06, len: 0.18, mat: 'trim', innerMat: 'exhaustDark' }),
      ...wheelParts([-0.9, 0.9], [-1.32, 1.3], 0.46, 0.34),
      ...archParts([-1.06, 1.06], [-1.32, 1.3], 0.88, 1.16, 0.12, 0.18),
      ...roofRack(1.97, 0.22, 2.16, 0.26, 1.46, 0.7),
      ...headLamps(['cyl', 0.14, 0.14, 0.07, 10], 0.66, 1.06, -2.11, [Math.PI / 2, 0, 0]),
    ],
  },
];

export function normalizeCarModel(raw) {
  return typeof raw === 'string' && CAR_MODELS.includes(raw) ? raw : DEFAULT_CAR_MODEL;
}

export function getCarModel(id) {
  const modelId = normalizeCarModel(id);
  return CAR_MODEL_DEFS.find((m) => m.id === modelId) || CAR_MODEL_DEFS[0];
}
