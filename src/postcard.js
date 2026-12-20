// 分享文案、文件名与公路明信片 Canvas 合成（纯本地、离线可用）

import { STAMP_ORDER, STAMP_INFO, formatDistance, formatDuration } from './route.js';
import { WEATHERS, WINDS, ENCOUNTERS } from './modifier.js';
import { translate } from './i18n.js';

function safeRouteDate(value) {
  const s = String(value ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return s ? 'road-date' : 'road';
}

export function buildShareText(summary = {}, url = '', lang = 'zh') {
  const s = summary && typeof summary === 'object' ? summary : {};
  const date = s.routeDate || (lang === 'en' ? 'Today' : '今日');
  const hits = Math.max(0, Math.round(Number(s.hits) || 0));
  const stamps = Array.isArray(s.stamps) ? s.stamps.length : 0;
  let text = translate(lang, 'share.text', {
    date, dist: formatDistance(s.distance), hits, stamps,
  });
  if (s.encounter && ENCOUNTERS.includes(s.encounter)) {
    text = translate(lang, 'share.encounter', {
      name: translate(lang, `encounter.${s.encounter}`),
      rest: text,
    });
  }
  if (url) text += `\n${url}`;
  return text;
}

// 明信片与结算页共用的路况/偶遇附加行；缺失或非法字段自动忽略
export function postcardExtraLine(summary = {}, lang = 'zh') {
  const s = summary && typeof summary === 'object' ? summary : {};
  const T = (key, params) => translate(lang, key, params);
  const parts = [];
  if (WEATHERS.includes(s.weather)) {
    const wind = WINDS.includes(s.wind) ? ` · ${T(`wind.${s.wind}`)}` : '';
    parts.push(T('postcard.weather', { text: `${T(`weather.${s.weather}`)}${wind}` }));
  }
  if (ENCOUNTERS.includes(s.encounter)) {
    parts.push(T('postcard.encounter', { name: T(`encounter.${s.encounter}`) }));
  }
  return parts.join(' · ');
}

export function postcardFilename(summary = {}) {
  const s = summary && typeof summary === 'object' ? summary : {};
  const date = safeRouteDate(s.routeDate);
  const km = (Math.max(0, Number(s.distance) || 0) / 1000).toFixed(2);
  return `roadoftheday-${date}-${km}km.png`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outer, inner, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function font(size, weight = 600) {
  return `${weight} ${size}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif`;
}

function drawCover(ctx, sceneCanvas, width, height) {
  if (sceneCanvas && sceneCanvas.width > 0 && sceneCanvas.height > 0) {
    const sw = sceneCanvas.width;
    const sh = sceneCanvas.height;
    const scale = Math.max(width / sw, height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(sceneCanvas, (width - dw) / 2, (height - dh) / 2, dw, dh);
    return;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#1d4e89');
  grad.addColorStop(0.55, '#f0b47a');
  grad.addColorStop(1, '#2a3140');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

// 将当前 3D 画面与行程数据合成为 1080x1350 的明信片；调用方负责在渲染后同步传入 sceneCanvas
export function renderPostcard({ canvas, sceneCanvas, summary = {}, width = 1080, height = 1350, lang = 'zh' }) {
  const T = (key, params) => translate(lang, key, params);
  const ctx = canvas.getContext('2d');
  canvas.width = width;
  canvas.height = height;

  const sx = width / 1080;
  const sy = height / 1350;
  ctx.save();
  ctx.scale(sx, sy);

  // 全幅背景截图
  drawCover(ctx, sceneCanvas, 1080, 1350);

  // 顶部与底部渐变遮罩，保证文字可读
  const topGrad = ctx.createLinearGradient(0, 0, 0, 330);
  topGrad.addColorStop(0, 'rgba(5, 10, 18, 0.66)');
  topGrad.addColorStop(1, 'rgba(5, 10, 18, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 1080, 330);

  const bottomGrad = ctx.createLinearGradient(0, 560, 0, 1350);
  bottomGrad.addColorStop(0, 'rgba(5, 10, 18, 0)');
  bottomGrad.addColorStop(0.42, 'rgba(5, 10, 18, 0.66)');
  bottomGrad.addColorStop(0.72, 'rgba(6, 12, 22, 0.9)');
  bottomGrad.addColorStop(1, 'rgba(6, 12, 22, 0.97)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, 560, 1080, 790);

  const modeLabel = T(summary.mode === 'challenge' ? 'postcard.brandMode.challenge' : 'postcard.brandMode.daily');
  const date = summary.routeDate || '';

  // 顶部品牌条
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(76, 82, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = font(26, 700);
  ctx.textAlign = 'left';
  const brand = 'ROAD OF THE DAY';
  ctx.fillText(brand, 100, 82);
  const brandWidth = ctx.measureText(brand).width;
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = font(22, 500);
  ctx.fillText(`· ${modeLabel}`, 100 + brandWidth + 16, 84);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = font(24, 600);
  ctx.fillText(date, 1016, 82);
  if (summary.seed != null) {
    ctx.fillStyle = 'rgba(255,255,255,0.56)';
    ctx.font = font(20, 500);
    ctx.fillText(`No. ${summary.seed}`, 1016, 118);
  }

  // 抵达标签
  const label = T('postcard.arrived', { mode: modeLabel });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = font(24, 600);
  ctx.fillText(label, 64, 760);

  // 大里程
  const km = ((Math.max(0, Number(summary.distance) || 0)) / 1000).toFixed(2);
  ctx.fillStyle = '#ffffff';
  ctx.font = font(126, 800);
  ctx.fillText(km, 58, 860);
  const kmWidth = ctx.measureText(km).width;
  ctx.font = font(38, 600);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('km', 58 + kmWidth + 14, 892);

  // 星级（右上）
  const stars = Math.max(0, Math.min(3, Math.round(Number(summary.stars) || 0)));
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, 916 + i * 44, 838, 17, 8, i < stars ? '#ffd166' : 'rgba(255,255,255,0.22)');
  }

  // 数据行
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = font(25, 500);
  const stats = T('postcard.stats', {
    time: formatDuration(summary.timeSec),
    speed: Math.round((Number(summary.maxSpeed) || 0) * 3.6),
    hits: Math.max(0, Math.round(Number(summary.hits) || 0)),
  });
  ctx.fillText(stats, 64, 950);

  // 徽章行
  const badges = Array.isArray(summary.badges) ? summary.badges.slice(0, 3) : [];
  ctx.fillStyle = '#ffe6a6';
  ctx.font = font(23, 600);
  ctx.fillText(badges.length ? badges.join(' · ') : T('postcard.safe'), 64, 998);

  // 路况 / 偶遇附加行
  const extra = postcardExtraLine(summary, lang);
  if (extra) {
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = font(21, 500);
    ctx.fillText(extra, 64, 1040);
  }

  // 邮戳行
  const collected = new Set(Array.isArray(summary.stamps) ? summary.stamps : []);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = font(22, 600);
  ctx.fillText(T('postcard.stamps', { n: collected.size, total: STAMP_ORDER.length }), 64, 1082);

  STAMP_ORDER.forEach((key, i) => {
    const info = STAMP_INFO[key];
    const stampName = T(`stamp.${key}`);
    const cx = 136 + i * 202;
    const cy = 1172;
    const has = collected.has(key);
    ctx.beginPath();
    ctx.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx.fillStyle = has ? info.color : 'rgba(255,255,255,0.1)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = has ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.22)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = has ? '#182334' : 'rgba(255,255,255,0.34)';
    ctx.font = font(28, 700);
    ctx.fillText(lang === 'en' ? stampName.slice(0, 1).toUpperCase() : stampName.slice(0, 1), cx, cy + 2);
    ctx.fillStyle = has ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.36)';
    ctx.font = font(21, 500);
    ctx.fillText(stampName, cx, cy + 62);
  });

  // 页脚
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 1272);
  ctx.lineTo(1016, 1272);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = font(20, 500);
  ctx.fillText(T('postcard.footer'), 64, 1310);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.46)';
  ctx.font = font(19, 500);
  ctx.fillText(T('postcard.credit'), 1016, 1310);

  ctx.restore();
  return canvas;
}
