// 天气粒子与自定义飘落物纯逻辑：可见性规则、皮肤归一化与形状绘制（不依赖 DOM/three，Node 可测）

export const FLAKE_SHAPES = ['round', 'snowflake', 'heart', 'rose', 'star'];

const FLAKE_DEFS = {
  round: { id: 'round', nameKey: 'flake.round', size: 0.32, color: '#ffffff', glow: 0, count: 360 },
  snowflake: { id: 'snowflake', nameKey: 'flake.snowflake', size: 0.42, color: '#f4fbff', glow: 0, count: 300 },
  heart: { id: 'heart', nameKey: 'flake.heart', size: 0.46, color: '#ff5d7a', glow: 0, count: 240 },
  rose: { id: 'rose', nameKey: 'flake.rose', size: 0.46, color: '#f24f78', glow: 0, count: 220 },
  star: { id: 'star', nameKey: 'flake.star', size: 0.48, color: '#ffd166', glow: 1, count: 220 },
};

export function getFlakeShape(id) {
  return FLAKE_DEFS[id] && FLAKE_SHAPES.includes(id) ? FLAKE_DEFS[id] : FLAKE_DEFS.round;
}

export function createDefaultFlakeSkin() {
  return { kind: 'preset', value: 'round', always: false };
}

// 皮肤三态：预设形状 / 手绘画板（custom）/ 上传图片（photo）；always 为「任意天气始终飘落」
export function normalizeFlakeSkin(raw) {
  const def = createDefaultFlakeSkin();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const always = raw.always === true;
  const kind = raw.kind === 'photo' ? 'photo' : raw.kind === 'custom' ? 'custom' : 'preset';
  if (kind === 'preset') {
    const value = FLAKE_SHAPES.includes(raw.value) ? raw.value : 'round';
    return { kind: 'preset', value, always };
  }
  const url = typeof raw.value === 'string' ? raw.value : '';
  const valid = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(url) && url.length <= 400000;
  if (!valid) return { ...def, always };
  return { kind, value: url, always };
}

export function hasCustomFlakeSkin(skin) {
  const s = normalizeFlakeSkin(skin);
  return s.kind !== 'preset' || s.value !== 'round';
}

// 天气粒子可见性：隧道内一律不飘雨雪；always 开启时任何天气都用自定义飘落物
export function resolveWeatherFx(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const { weather, biome, skin } = o;
  const s = normalizeFlakeSkin(skin);
  if (biome === 'tunnel') return { rain: false, flakes: false, source: 'none' };
  const custom = hasCustomFlakeSkin(s);
  if (s.always || weather === 'snow') {
    return { rain: false, flakes: true, source: custom ? 'custom' : 'snow' };
  }
  if (weather === 'rain') return { rain: true, flakes: false, source: 'rain' };
  return { rain: false, flakes: false, source: 'none' };
}

// 粒子的目标数量与尺寸：预设形状沿用各自定义；手绘/照片等图片型皮肤略减数量、放大尺寸让图片可辨认
export function flakeParticlePlan(skin, lowSpec = false, scaleFn) {
  const s = normalizeFlakeSkin(skin);
  const imageSkin = s.kind !== 'preset';
  const def = getFlakeShape(s.kind === 'preset' ? s.value : 'round');
  const total = imageSkin ? 220 : def.count;
  const size = imageSkin ? 0.56 : def.size;
  const scale = typeof scaleFn === 'function' ? scaleFn : (n, low) => (low ? Math.max(1, Math.round(n * 0.4)) : n);
  return { count: scale(total, Boolean(lowSpec)), size, shape: imageSkin ? 'custom' : s.value, color: imageSkin ? '#ffffff' : def.color };
}

function drawRound(ctx, s) {
  const c = s / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.94, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowflake(ctx, s) {
  const c = s / 2;
  const r = s * 0.42;
  const g = ctx.createRadialGradient(c, c, 0, c, c, r);
  g.addColorStop(0, 'rgba(240,250,255,0.55)');
  g.addColorStop(1, 'rgba(240,250,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = '#f4fbff';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, s * 0.045);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.24, -r * 0.84);
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(-r * 0.24, -r * 0.84);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeart(ctx, s) {
  const c = s / 2;
  const k = s * 0.42;
  const g = ctx.createRadialGradient(c, c, 0, c, c, k * 1.15);
  g.addColorStop(0, 'rgba(255,120,150,0.45)');
  g.addColorStop(1, 'rgba(255,120,150,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, k * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5d7a';
  ctx.beginPath();
  ctx.moveTo(c, c + k);
  ctx.bezierCurveTo(c - k * 1.5, c + k * 0.1, c - k * 1.1, c - k * 1.05, c, c - k * 0.35);
  ctx.bezierCurveTo(c + k * 1.1, c - k * 1.05, c + k * 1.5, c + k * 0.1, c, c + k);
  ctx.fill();
}

function drawRose(ctx, s) {
  const c = s / 2;
  const r = s * 0.4;
  const g = ctx.createRadialGradient(c, c, 0, c, c, r * 1.2);
  g.addColorStop(0, 'rgba(255,110,150,0.4)');
  g.addColorStop(1, 'rgba(255,110,150,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, r * 1.2, 0, Math.PI * 2);
  ctx.fill();
  const layers = [
    { rx: r * 0.92, ry: r * 0.62, color: '#e23a64', n: 5, off: 0.3 },
    { rx: r * 0.68, ry: r * 0.46, color: '#f24f78', n: 4, off: 0.8 },
    { rx: r * 0.44, ry: r * 0.3, color: '#ff6d92', n: 3, off: 1.1 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    for (let i = 0; i < layer.n; i++) {
      const a = (i / layer.n) * Math.PI * 2 + layer.off;
      const x = c + Math.cos(a) * layer.rx * 0.42;
      const y = c + Math.sin(a) * layer.ry * 0.42;
      ctx.beginPath();
      ctx.ellipse(x, y, layer.rx * 0.56, layer.ry * 0.56, a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(c, c, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawStar(ctx, s) {
  const c = s / 2;
  const r = s * 0.44;
  const g = ctx.createRadialGradient(c, c, 0, c, c, r);
  g.addColorStop(0, 'rgba(255,226,130,0.75)');
  g.addColorStop(0.5, 'rgba(255,209,102,0.28)');
  g.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  const outer = r * 0.78;
  const inner = outer * 0.42;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = c + Math.cos(a) * rad;
    const y = c + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(c, c, outer * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

// 把指定形状绘制到透明画布上（调用方保证画布已清空）；未知形状回退圆雪
export function drawFlakeShape(ctx, size, shapeId) {
  if (!ctx || typeof ctx !== 'object') return;
  const s = Number(size);
  if (!Number.isFinite(s) || s <= 0) return;
  const id = getFlakeShape(shapeId).id;
  if (id === 'snowflake') drawSnowflake(ctx, s);
  else if (id === 'heart') drawHeart(ctx, s);
  else if (id === 'rose') drawRose(ctx, s);
  else if (id === 'star') drawStar(ctx, s);
  else drawRound(ctx, s);
}
