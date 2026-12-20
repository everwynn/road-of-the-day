// 主驾引擎盖视角纯逻辑：四车型驾驶位、引擎盖、雨刷、A 柱与仪表台参数（不依赖 DOM/three，可在 Node 中测试）
// 坐标约定沿用 cars.js：车头朝 -z、车尾朝 +z、x 正为车右；主驾在左侧（x 为负）

export const DRIVE_TUNING = {
  lookAhead: 30, // 视线前瞻距离（m）
  lookDrop: 0.12, // 注视点比眼位低多少（m），轻微俯视路面
  rollFollow: 0.85, // 第一人称跟随车身侧倾（过弯/颠簸）的比例
};

const DEFAULT_ID = 'sedan';

export const COCKPIT_DEFS = {
  // 轿车：坐姿居中、长车头，仪表台贴近前挡风下沿
  sedan: {
    eye: [-0.36, 1.16, 0.05],
    hood: { g: ['box', 1.78, 0.028, 1.04], p: [0, 0.916, -1.58] },
    wipers: [
      { p: [-0.4, 0.943, -1.05], len: 0.46, rotY: 0.22 },
      { p: [0.4, 0.943, -1.05], len: 0.46, rotY: 0.22 },
    ],
    pillars: [
      { from: [-0.72, 0.93, -1.02], to: [-0.68, 1.3, -0.55] },
      { from: [0.72, 0.93, -1.02], to: [0.68, 1.3, -0.55] },
    ],
    // 仪表台把画面下方整幅遮住（顶面低于引擎盖视线，底部延伸出画面外）
    dash: { g: ['box', 2.4, 0.3, 0.32], p: [-0.3, 0.8, -0.7] },
    extras: [
      // 引擎盖双筋线（车身色）
      { g: ['box', 0.035, 0.014, 0.95], m: 'body', p: [-0.42, 0.936, -1.58], tag: 'crease' },
      { g: ['box', 0.035, 0.014, 0.95], m: 'body', p: [0.42, 0.936, -1.58], tag: 'crease' },
      // 驾驶员正前方的仪表罩
      { g: ['box', 0.42, 0.065, 0.24], m: 'trim', p: [-0.36, 0.98, -0.78], tag: 'binnacle' },
      // 圆形方向盘（只露出仪表台上沿）
      { g: ['torus', 0.18, 0.022, 8, 20], m: 'trim', p: [-0.36, 0.87, -0.57], r: [-0.32, 0, 0], tag: 'wheel' },
    ],
  },
  // SUV：眼位高、视野广，车头更平直，高位仪表台
  suv: {
    eye: [-0.38, 1.46, 0.05],
    hood: { g: ['box', 1.86, 0.03, 1.02], p: [0, 1.236, -1.6] },
    wipers: [
      { p: [-0.42, 1.264, -1.08], len: 0.5, rotY: 0.22 },
      { p: [0.42, 1.264, -1.08], len: 0.5, rotY: 0.22 },
    ],
    pillars: [
      { from: [-0.86, 1.25, -1.08], to: [-0.84, 1.7, -0.83] },
      { from: [0.86, 1.25, -1.08], to: [0.84, 1.7, -0.83] },
    ],
    dash: { g: ['box', 2.6, 0.36, 0.34], p: [-0.3, 1.06, -0.82] },
    extras: [
      // 引擎盖两侧轮拱隆起 + 中央筋线（车身色）
      { g: ['box', 0.1, 0.04, 0.9], m: 'body', p: [-0.8, 1.266, -1.62], tag: 'fender' },
      { g: ['box', 0.1, 0.04, 0.9], m: 'body', p: [0.8, 1.266, -1.62], tag: 'fender' },
      { g: ['box', 0.14, 0.028, 0.86], m: 'body', p: [0, 1.262, -1.62], tag: 'crease' },
      // 车顶前沿顶棚横梁
      { g: ['box', 1.56, 0.04, 0.11], m: 'trim', p: [0, 1.705, -0.88], tag: 'roof' },
      // 悬浮式中控屏（银边黑屏）+ 银色饰条
      { g: ['box', 0.31, 0.19, 0.03], m: 'rim', p: [0.02, 1.3, -0.775], tag: 'bezel' },
      { g: ['box', 0.27, 0.16, 0.05], m: 'trim', p: [0.02, 1.3, -0.765], tag: 'screen' },
      { g: ['box', 1.7, 0.025, 0.03], m: 'rim', p: [0, 1.246, -0.68], tag: 'trimline' },
      // 粗壮方向盘上沿
      { g: ['torus', 0.2, 0.026, 8, 20], m: 'trim', p: [-0.38, 1.15, -0.66], r: [-0.36, 0, 0], tag: 'wheel' },
    ],
  },
  // 跑车：低趴坐姿、长引擎盖、大倾角 A 柱
  sports: {
    eye: [-0.35, 0.93, 0.4],
    hood: { g: ['box', 1.8, 0.026, 1.5], p: [0, 0.738, -1.45] },
    wipers: [
      { p: [-0.4, 0.764, -0.7], len: 0.48, rotY: 0.22 },
      { p: [0.4, 0.764, -0.7], len: 0.48, rotY: 0.22 },
    ],
    // 大倾角 A 柱沿前挡风玻璃斜向后上方，柱顶贴近车顶前沿而不贴脸
    pillars: [
      { from: [-0.76, 0.69, -0.45], to: [-0.7, 1.07, 0.16] },
      { from: [0.76, 0.69, -0.45], to: [0.7, 1.07, 0.16] },
    ],
    dash: { g: ['box', 2.2, 0.3, 0.36], p: [-0.3, 0.61, -0.1] },
    extras: [
      // 宽体轮拱隆起（车身色）
      { g: ['box', 0.3, 0.085, 1.5], m: 'body', p: [-0.8, 0.772, -1.44], tag: 'fender' },
      { g: ['box', 0.3, 0.085, 1.5], m: 'body', p: [0.8, 0.772, -1.44], tag: 'fender' },
      // 引擎盖中央三道散热百叶
      { g: ['box', 0.5, 0.014, 0.075], m: 'trim', p: [0, 0.759, -1.15], tag: 'vent' },
      { g: ['box', 0.5, 0.014, 0.075], m: 'trim', p: [0, 0.759, -1.32], tag: 'vent' },
      { g: ['box', 0.5, 0.014, 0.075], m: 'trim', p: [0, 0.759, -1.49], tag: 'vent' },
      // 炮筒仪表罩
      { g: ['box', 0.34, 0.065, 0.2], m: 'trim', p: [-0.35, 0.795, -0.24], tag: 'binnacle' },
      // 小直径粗圈方向盘（拉远一点避免贴脸）
      { g: ['torus', 0.155, 0.027, 8, 20], m: 'trim', p: [-0.35, 0.689, -0.08], r: [-0.28, 0, 0], tag: 'wheel' },
    ],
  },
  // 越野车：最高坐姿，垂直 A 柱，高引擎盖
  offroad: {
    eye: [-0.4, 1.56, 0.08],
    hood: { g: ['box', 1.84, 0.03, 0.98], p: [0, 1.375, -1.6] },
    wipers: [
      { p: [-0.44, 1.405, -1.11], len: 0.5, rotY: 0.22 },
      { p: [0.44, 1.405, -1.11], len: 0.5, rotY: 0.22 },
    ],
    pillars: [
      { from: [-0.92, 1.39, -1.09], to: [-0.92, 1.84, -1.05] },
      { from: [0.92, 1.39, -1.09], to: [0.92, 1.84, -1.05] },
    ],
    dash: { g: ['box', 2.6, 0.4, 0.3], p: [-0.3, 1.18, -0.82] },
    extras: [
      // 黑色外扩轮眉 + 引擎盖黑色进气隆起
      { g: ['box', 0.2, 0.085, 0.92], m: 'trim', p: [-0.94, 1.41, -1.6], tag: 'fender' },
      { g: ['box', 0.2, 0.085, 0.92], m: 'trim', p: [0.94, 1.41, -1.6], tag: 'fender' },
      { g: ['box', 0.36, 0.04, 0.34], m: 'trim', p: [0, 1.41, -1.72], tag: 'vent' },
      // 外露引擎盖卡扣
      { g: ['box', 0.07, 0.03, 0.12], m: 'trim', p: [-0.78, 1.405, -1.2], tag: 'latch' },
      { g: ['box', 0.07, 0.03, 0.12], m: 'trim', p: [0.78, 1.405, -1.2], tag: 'latch' },
      { g: ['box', 0.07, 0.03, 0.12], m: 'trim', p: [-0.78, 1.405, -2.0], tag: 'latch' },
      { g: ['box', 0.07, 0.03, 0.12], m: 'trim', p: [0.78, 1.405, -2.0], tag: 'latch' },
      // 右侧涉水喉：立管 + 顶部进气罩
      { g: ['box', 0.09, 0.62, 0.09], m: 'trim', p: [0.78, 1.7, -1.4], tag: 'snorkel' },
      { g: ['box', 0.16, 0.12, 0.22], m: 'trim', p: [0.78, 2.04, -1.4], tag: 'snorkel' },
      // 副驾驶侧越野扶手（横杆 + 两端立柱）
      { g: ['box', 0.62, 0.055, 0.055], m: 'trim', p: [0.08, 1.45, -0.74], tag: 'grab' },
      { g: ['box', 0.05, 0.07, 0.06], m: 'trim', p: [-0.19, 1.415, -0.74], tag: 'grab' },
      { g: ['box', 0.05, 0.07, 0.06], m: 'trim', p: [0.35, 1.415, -0.74], tag: 'grab' },
      // 车顶前沿顶棚横梁
      { g: ['box', 1.6, 0.04, 0.11], m: 'trim', p: [0, 1.9, -1.02], tag: 'roof' },
      // 大直径细圈方向盘
      { g: ['torus', 0.21, 0.022, 8, 20], m: 'trim', p: [-0.4, 1.265, -0.64], r: [-0.3, 0, 0], tag: 'wheel' },
    ],
  },
};

const vec3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
const copyBox = (b) => ({ g: [...b.g], p: [...b.p] });
const copyExtra = (e) => ({ g: [...e.g], p: [...e.p], m: e.m, tag: e.tag, ...(e.r ? { r: [...e.r] } : {}) });

// 取车型驾驶视图参数：非法或不存在的车型回退轿车，返回深拷贝避免调用方改动常量
export function driverViewSpec(def) {
  const id = typeof def?.id === 'string' && COCKPIT_DEFS[def.id] ? def.id : DEFAULT_ID;
  const src = COCKPIT_DEFS[id];
  return {
    id,
    eye: vec3(src.eye),
    hood: copyBox(src.hood),
    wipers: src.wipers.map((w) => ({ p: [...w.p], len: w.len, rotY: w.rotY })),
    pillars: src.pillars.map((pl) => ({ from: [...pl.from], to: [...pl.to] })),
    dash: copyBox(src.dash),
    extras: (src.extras || []).map(copyExtra),
    lookAhead: DRIVE_TUNING.lookAhead,
    lookDrop: DRIVE_TUNING.lookDrop,
    rollFollow: DRIVE_TUNING.rollFollow,
  };
}

// 引擎盖后沿到仪表台前沿之间的补缝盖板（车身色、与引擎盖同宽同厚），
// 避免第一人称视角透过引擎盖下方的缝隙看穿到路面；无需补缝或参数非法时返回 null
export function cockpitCowl(view) {
  const hood = view?.hood;
  const dash = view?.dash;
  if (!hood || !dash || !Array.isArray(hood.g) || !Array.isArray(dash.g) || !Array.isArray(hood.p) || !Array.isArray(dash.p)) return null;
  if (hood.g[0] !== 'box' || dash.g[0] !== 'box') return null;
  const [, width, height, depth] = hood.g;
  const hoodRearZ = hood.p[2] + depth / 2;
  const dashFrontZ = dash.p[2] - dash.g[3] / 2;
  const gap = dashFrontZ - hoodRearZ;
  if (!(gap > 0.005)) return null;
  return {
    g: ['box', width, height, gap + 0.02],
    p: [hood.p[0], hood.p[1], hoodRearZ + gap / 2],
  };
}

// 主驾座舱按材质分桶（供渲染合批）：body = 引擎盖 + 补缝盖板 + 车身色特征件，
// trim = 仪表台 + 双雨刷 + 深色附件，rim = 银色饰件；返回副本，非法参数回退轿车
export function cockpitParts(view) {
  const v = view && Array.isArray(view.extras) ? view : driverViewSpec(view);
  const out = { body: [], trim: [], rim: [] };
  out.body.push({ g: [...v.hood.g], p: [...v.hood.p], m: 'body', tag: 'hood' });
  const cowl = cockpitCowl(v);
  if (cowl) out.body.push({ g: cowl.g, p: cowl.p, m: 'body', tag: 'cowl' });
  out.trim.push({ g: [...v.dash.g], p: [...v.dash.p], m: 'trim', tag: 'dash' });
  for (const w of v.wipers) {
    out.trim.push({ g: ['box', w.len, 0.018, 0.03], p: [...w.p], r: [0, w.rotY, 0], m: 'trim', tag: 'wiper' });
  }
  for (const e of v.extras) {
    const bucket = out[e.m];
    if (bucket) bucket.push(copyExtra(e));
  }
  return out;
}
