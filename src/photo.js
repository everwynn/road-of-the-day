// 拍照模式纯逻辑：视角限制、风格（滤镜/相框）参数与 Canvas 2D 合成（不依赖 DOM/three，可在 Node 中测试）
export const PHOTO_STYLE_IDS = ['original', 'golden', 'film', 'cool', 'noir'];
export const DEFAULT_PHOTO_STYLE = 'original';

// 拍照视角限制：支持 360° 环绕与更宽的缩放/高度范围；隧道与地形约束由 constrainPhotoCamera 处理
export const PHOTO_LIMITS = {
  yaw: Math.PI, zoomMin: 0.4, zoomMax: 2.4, heightMin: -2.2, heightMax: 6, minY: 0.55,
};

// 拍照相机的空间约束参数：横向活动范围、贴地余量、隧道拱形截面与出口缓冲
export const PHOTO_SPACE = {
  maxLateral: 14,
  groundMargin: 0.4,
  tunnelRadius: 6.4,
  tunnelHeightScale: 0.82,
  tunnelBaseY: 0.15,
  tunnelMargin: 0.9,
  tunnelLatMax: 5.2,
  tunnelExitMargin: 8,
  minY: 0.55,
};

const STYLES = {
  original: { id: 'original', nameKey: 'photo.style.original', filter: 'none', frame: 'none', overlay: null, vignette: 0, grain: 0 },
  golden: {
    id: 'golden', nameKey: 'photo.style.golden',
    filter: 'saturate(1.08) sepia(0.18) brightness(1.04)', frame: 'polaroid',
    overlay: { color: 'rgba(255, 170, 92, 0.18)', mode: 'soft-light' }, vignette: 0.12, grain: 0,
  },
  film: {
    id: 'film', nameKey: 'photo.style.film',
    filter: 'saturate(0.82) contrast(1.1) brightness(0.98)', frame: 'film',
    overlay: { color: 'rgba(255, 214, 160, 0.08)', mode: 'soft-light' }, vignette: 0.34, grain: 0.16,
  },
  cool: {
    id: 'cool', nameKey: 'photo.style.cool',
    filter: 'saturate(0.92) brightness(1.05) contrast(0.96)', frame: 'thin',
    overlay: { color: 'rgba(130, 184, 255, 0.16)', mode: 'soft-light' }, vignette: 0.1, grain: 0,
  },
  noir: {
    id: 'noir', nameKey: 'photo.style.noir',
    filter: 'grayscale(1) contrast(1.16)', frame: 'black',
    overlay: null, vignette: 0.42, grain: 0.12,
  },
};

export function getPhotoStyle(id) {
  return STYLES[id] && PHOTO_STYLE_IDS.includes(id) ? STYLES[id] : STYLES.original;
}

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createPhotoView() {
  return { yaw: 0, zoom: 1, height: 0 };
}

// 将环视角度回绕到 (-π, π]，π 保留在车正前方
export function wrapYaw(value) {
  const v = num(value, 0);
  if (!Number.isFinite(v)) return 0;
  let y = v % (Math.PI * 2);
  if (y > Math.PI) y -= Math.PI * 2;
  if (y <= -Math.PI) y += Math.PI * 2;
  return y;
}

export function clampPhotoView(view) {
  const v = view && typeof view === 'object' ? view : {};
  return {
    yaw: wrapYaw(v.yaw),
    zoom: clamp(num(v.zoom, 1), PHOTO_LIMITS.zoomMin, PHOTO_LIMITS.zoomMax),
    height: clamp(num(v.height, 0), PHOTO_LIMITS.heightMin, PHOTO_LIMITS.heightMax),
  };
}

export function nudgePhotoView(view, delta = {}) {
  const base = clampPhotoView(view);
  const d = delta && typeof delta === 'object' ? delta : {};
  return clampPhotoView({
    yaw: base.yaw + num(d.yaw, 0),
    zoom: base.zoom + num(d.zoom, 0),
    height: base.height + num(d.height, 0),
  });
}

// 拖拽构图：右拖 → 向左环视；上拖 → 抬高相机（像素位移按视口尺寸归一化，yaw 支持 360° 回绕）
export function photoViewFromDrag(view, dx, dy, viewSize) {
  const base = clampPhotoView(view);
  const size = num(viewSize, 0);
  if (size <= 0) return base;
  const yaw = -num(dx, 0) / size * 1.8;
  const height = -num(dy, 0) / size * 2.4;
  return nudgePhotoView(base, { yaw, height });
}

// 滚轮缩放：向上滚（deltaY<0）拉近，向下滚拉远
export function photoViewFromWheel(view, deltaY) {
  const base = clampPhotoView(view);
  const d = num(deltaY, 0);
  return nudgePhotoView(base, { zoom: d * 0.0016 });
}

// 车身特写参数：拉近（zoom<1）时把注视点从远方拉回车身，并降低机位到车头高度，
// 避免近景俯拍只看到车顶；zoom≥1 保持原构图
const CLOSE_EYE_OFFSET = -0.45;
const CLOSE_LOOK_OFFSET = -0.6;

// 以枢轴（车身）为中心应用环视/缩放/高度；相机高度夹到最低安全高度之上
export function orbitPhotoView({ pos, look, pivot, view } = {}) {
  const v = clampPhotoView(view);
  const p = pivot && typeof pivot === 'object' ? pivot : { x: 0, y: 0, z: 0 };
  const c = Math.cos(v.yaw);
  const s = Math.sin(v.yaw);
  const rotate = (pt) => {
    const src = pt && typeof pt === 'object' ? pt : {};
    const rx = num(src.x, 0) - num(p.x, 0);
    const ry = num(src.y, 0) - num(p.y, 0);
    const rz = num(src.z, 0) - num(p.z, 0);
    return { x: rx * c + rz * s, y: ry, z: -rx * s + rz * c };
  };
  const rp = rotate(pos);
  const rl = rotate(look);
  const px = num(p.x, 0);
  const py = num(p.y, 0);
  const pz = num(p.z, 0);
  // 0 → 原构图（zoom≥1）；1 → 车身特写（zoomMin），中间平滑过渡
  const close = clamp((1 - v.zoom) / (1 - PHOTO_LIMITS.zoomMin), 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  return {
    pos: {
      x: px + rp.x * v.zoom,
      y: Math.max(PHOTO_LIMITS.minY, lerp(py + rp.y + v.height, py + CLOSE_EYE_OFFSET + v.height, close)),
      z: pz + rp.z * v.zoom,
    },
    look: {
      x: lerp(px + rl.x, px, close),
      y: Math.max(PHOTO_LIMITS.minY - 0.2, lerp(py + rl.y + v.height * 0.2, py + CLOSE_LOOK_OFFSET + v.height * 0.2, close)),
      z: lerp(pz + rl.z, pz, close),
    },
  };
}

// 拍照相机的空间约束：洞内被限制在隧道拱形截面内；车在隧道深处时相机不能离开隧道；
// 车在隧道口/洞外时按相机所在区段约束（可到入口外取景，也可贴近洞口取景）
export function constrainPhotoCamera(input, env) {
  const src = input && typeof input === 'object' ? input : {};
  const posIn = src.pos && typeof src.pos === 'object' ? src.pos : {};
  const lookIn = src.look && typeof src.look === 'object' ? src.look : {};
  const e = env && typeof env === 'object' ? env : {};
  const dist = num(e.dist, 0);
  const minY = PHOTO_LIMITS.minY;
  let x = num(posIn.x, 0);
  let y = num(posIn.y, minY);
  let z = num(posIn.z, 0);
  const lx = num(lookIn.x, x);
  let ly = num(lookIn.y, 1.35);
  const lz = num(lookIn.z, z - 10);
  const sectionTypeAt = typeof e.sectionTypeAt === 'function'
    ? e.sectionTypeAt
    : () => (e.carInTunnel ? 'tunnel' : 'meadow');
  const centerXAt = typeof e.centerX === 'function' ? e.centerX : () => 0;
  const groundAt = typeof e.groundHeight === 'function' ? e.groundHeight : () => 0;
  const carInTunnel = e.carInTunnel === true;
  const start = num(e.tunnelStart, NaN);
  const end = num(e.tunnelEnd, NaN);
  const hasSpan = Number.isFinite(start) && Number.isFinite(end) && end > start;
  let sCam = dist - z;
  const deep = carInTunnel && hasSpan
    && (dist - start) > PHOTO_SPACE.tunnelExitMargin
    && (end - dist) > PHOTO_SPACE.tunnelExitMargin;
  let typeCam;
  if (deep) {
    sCam = clamp(sCam, start + 0.5, end - 0.5);
    typeCam = 'tunnel';
  } else {
    const t = sectionTypeAt(sCam);
    typeCam = typeof t === 'string' && t ? t : 'meadow';
  }
  const cx = num(centerXAt(sCam), 0);
  let lat = x - cx;
  if (typeCam === 'tunnel') {
    lat = clamp(lat, -PHOTO_SPACE.tunnelLatMax, PHOTO_SPACE.tunnelLatMax);
    const rEff = Math.max(0, PHOTO_SPACE.tunnelRadius - PHOTO_SPACE.tunnelMargin);
    const top = PHOTO_SPACE.tunnelBaseY
      + PHOTO_SPACE.tunnelHeightScale * Math.sqrt(Math.max(0, rEff * rEff - lat * lat));
    y = clamp(y, minY, Math.max(minY, top));
  } else {
    lat = clamp(lat, -PHOTO_SPACE.maxLateral, PHOTO_SPACE.maxLateral);
    const ground = num(groundAt(typeCam, sCam, Math.abs(lat), lat >= 0 ? 1 : -1), 0);
    y = Math.max(y, minY, ground + PHOTO_SPACE.groundMargin);
  }
  x = cx + lat;
  z = dist - sCam;
  ly = Math.max(ly, minY - 0.2);
  return { pos: { x, y, z }, look: { x: lx, y: ly, z: lz } };
}

function safeRouteDate(value) {
  const s = String(value ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return s ? 'road-date' : 'road';
}

export function photoShotFilename(summary = {}, styleId = DEFAULT_PHOTO_STYLE) {
  const s = summary && typeof summary === 'object' ? summary : {};
  const date = safeRouteDate(s.routeDate);
  const km = (Math.max(0, Number(s.distance) || 0) / 1000).toFixed(2);
  const style = PHOTO_STYLE_IDS.includes(styleId) ? styleId : DEFAULT_PHOTO_STYLE;
  return `roadoftheday-photo-${date}-${km}km-${style}.png`;
}

function drawFrame(ctx, w, h, frame) {
  const base = Math.min(w, h);
  if (frame === 'polaroid') {
    const side = Math.max(2, base * 0.035);
    const bottom = Math.max(6, base * 0.12);
    ctx.fillStyle = '#f7f3ea';
    ctx.fillRect(0, 0, w, side);
    ctx.fillRect(0, h - bottom, w, bottom);
    ctx.fillRect(0, 0, side, h);
    ctx.fillRect(w - side, 0, side, h);
    ctx.fillStyle = '#8a8172';
    ctx.font = `700 ${Math.round(Math.max(12, base * 0.03))}px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ROAD OF THE DAY', w / 2, h - bottom / 2);
    return;
  }
  if (frame === 'film') {
    const bar = Math.max(4, base * 0.075);
    const vSide = Math.max(2, base * 0.03);
    ctx.fillStyle = '#0c0c0e';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
    ctx.fillRect(0, 0, vSide, h);
    ctx.fillRect(w - vSide, 0, vSide, h);
    const holeW = Math.max(4, base * 0.022);
    const holeH = Math.max(3, base * 0.014);
    const gap = holeW * 0.7;
    ctx.fillStyle = '#f5efe2';
    for (let x = gap; x + holeW < w; x += holeW + gap) {
      ctx.fillRect(x, bar * 0.5 - holeH / 2, holeW, holeH);
      ctx.fillRect(x, h - bar * 0.5 - holeH / 2, holeW, holeH);
    }
    return;
  }
  if (frame === 'thin') {
    const gap = Math.max(2, base * 0.022);
    const b = Math.max(2, base * 0.014);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gap, gap, w - gap * 2, b);
    ctx.fillRect(gap, h - gap - b, w - gap * 2, b);
    ctx.fillRect(gap, gap, b, h - gap * 2);
    ctx.fillRect(w - gap - b, gap, b, h - gap * 2);
    const g2 = gap + b + Math.max(2, base * 0.008);
    const b2 = Math.max(1, b * 0.4);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.fillRect(g2, g2, w - g2 * 2, b2);
    ctx.fillRect(g2, h - g2 - b2, w - g2 * 2, b2);
    ctx.fillRect(g2, g2, b2, h - g2 * 2);
    ctx.fillRect(w - g2 - b2, g2, b2, h - g2 * 2);
    return;
  }
  if (frame === 'black') {
    const b = Math.max(2, base * 0.045);
    ctx.fillStyle = '#08090c';
    ctx.fillRect(0, 0, w, b);
    ctx.fillRect(0, h - b, w, b);
    ctx.fillRect(0, 0, b, h);
    ctx.fillRect(w - b, 0, b, h);
    const g2 = b + Math.max(2, base * 0.012);
    const b2 = Math.max(1, base * 0.005);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.8)';
    ctx.fillRect(g2, g2, w - g2 * 2, b2);
    ctx.fillRect(g2, h - g2 - b2, w - g2 * 2, b2);
    ctx.fillRect(g2, g2, b2, h - g2 * 2);
    ctx.fillRect(w - g2 - b2, g2, b2, h - g2 * 2);
  }
}

// 在已绘制好的画面（含源图滤镜）上叠加色调、暗角、颗粒与相框；不改写 ctx.filter
export function applyPhotoStyle(ctx, width, height, styleId, options = {}) {
  const style = getPhotoStyle(styleId);
  const frame = options.frame !== false;
  const w = Math.max(1, Number.isFinite(Number(width)) ? Number(width) : 1);
  const h = Math.max(1, Number.isFinite(Number(height)) ? Number(height) : 1);
  ctx.save();

  if (style.overlay) {
    ctx.save();
    ctx.globalCompositeOperation = style.overlay.mode || 'soft-light';
    ctx.fillStyle = style.overlay.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (style.vignette > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${style.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  if (style.grain > 0) {
    ctx.save();
    const size = Math.max(1, Math.round(Math.min(w, h) / 700));
    const count = Math.round(120 + 600 * style.grain);
    let seed = 20261219;
    for (let i = 0; i < count; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = ((seed % 10000) / 10000) * w;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = ((seed % 10000) / 10000) * h;
      ctx.globalAlpha = 0.05 + (((seed >>> 8) % 100) / 100) * 0.12;
      ctx.fillStyle = (seed & 1) ? '#ffffff' : '#000000';
      ctx.fillRect(x, y, size, size);
    }
    ctx.restore();
  }

  if (frame && style.frame !== 'none') drawFrame(ctx, w, h, style.frame);
  ctx.restore();
  return ctx;
}
