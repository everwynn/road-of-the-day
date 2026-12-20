import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHOTO_STYLE_IDS, DEFAULT_PHOTO_STYLE, PHOTO_LIMITS, PHOTO_SPACE, getPhotoStyle,
  createPhotoView, wrapYaw, clampPhotoView, nudgePhotoView,
  photoViewFromDrag, photoViewFromWheel, orbitPhotoView, constrainPhotoCamera,
  photoShotFilename, applyPhotoStyle,
} from '../src/photo.js';
import { translate } from '../src/i18n.js';

function makeFakeCtx() {
  const calls = [];
  const stack = [];
  const props = () => ({
    filter: ctx.filter, globalCompositeOperation: ctx.globalCompositeOperation,
    fillStyle: ctx.fillStyle, strokeStyle: ctx.strokeStyle, font: ctx.font,
    textAlign: ctx.textAlign, textBaseline: ctx.textBaseline, globalAlpha: ctx.globalAlpha,
  });
  const ctx = {
    calls,
    filter: 'none',
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    save() { stack.push(props()); calls.push(['save']); },
    restore() { const prev = stack.pop(); if (prev) Object.assign(ctx, prev); calls.push(['restore']); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, ctx.globalCompositeOperation, ctx.fillStyle]); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
    createRadialGradient() { calls.push(['radial']); return { addColorStop() {} }; },
    createLinearGradient() { calls.push(['linear']); return { addColorStop() {} }; },
  };
  return ctx;
}

test('内置 3–5 个拍照风格，含原图，均为本地 Canvas 参数且中英文案齐全', () => {
  assert.ok(PHOTO_STYLE_IDS.length >= 3 && PHOTO_STYLE_IDS.length <= 5, '风格数量应在 3–5 个');
  assert.ok(PHOTO_STYLE_IDS.includes(DEFAULT_PHOTO_STYLE));
  assert.ok(PHOTO_STYLE_IDS.includes('original'));
  const fakes = new Set();
  for (const id of PHOTO_STYLE_IDS) {
    const style = getPhotoStyle(id);
    assert.equal(style.id, id);
    assert.equal(typeof style.nameKey, 'string');
    assert.equal(typeof style.filter, 'string');
    assert.equal(typeof style.frame, 'string');
    assert.notEqual(translate('zh', style.nameKey), style.nameKey, `${id} 缺中文名`);
    assert.notEqual(translate('en', style.nameKey), style.nameKey, `${id} 缺英文名`);
    assert.ok(Number.isFinite(style.vignette) && style.vignette >= 0 && style.vignette <= 1);
    assert.ok(Number.isFinite(style.grain) && style.grain >= 0 && style.grain <= 1);
    if (style.frame && style.frame !== 'none') fakes.add(style.frame);
  }
  assert.ok(fakes.size >= 3, '相框种类至少 3 种');
  assert.equal(getPhotoStyle('nope').id, DEFAULT_PHOTO_STYLE);
  assert.equal(getPhotoStyle(undefined).id, DEFAULT_PHOTO_STYLE);
  // 不引用任何外部资源
  const json = JSON.stringify(PHOTO_STYLE_IDS.map((id) => getPhotoStyle(id)));
  assert.doesNotMatch(json, /https?:|url\(|\.png|\.jpg|\.svg/i);
});

test('wrapYaw 把任意角度回绕到 (-π, π]，π 保留在车正前方', () => {
  assert.equal(wrapYaw(0), 0);
  assert.equal(wrapYaw(Math.PI), Math.PI);
  assert.equal(wrapYaw(-Math.PI), Math.PI);
  assert.ok(Math.abs(wrapYaw(Math.PI * 2)) < 1e-9);
  assert.ok(Math.abs(wrapYaw(-Math.PI / 2) + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(wrapYaw(Math.PI * 1.5) + Math.PI * 0.5) < 1e-9);
  assert.equal(wrapYaw(NaN), 0);
});

test('clampPhotoView 支持 360° 环绕，缩放/高度统一 clamp，非法值回退默认', () => {
  assert.deepEqual(createPhotoView(), { yaw: 0, zoom: 1, height: 0 });
  assert.equal(PHOTO_LIMITS.yaw, Math.PI);
  assert.ok(PHOTO_LIMITS.zoomMin < 0.7 && PHOTO_LIMITS.zoomMax > 1.35);
  assert.ok(PHOTO_LIMITS.heightMin < -0.9 && PHOTO_LIMITS.heightMax > 2.4);
  // yaw 不再截断在 ±31.5°，而是周期回绕到 (-π, π]
  const high = clampPhotoView({ yaw: 9, zoom: 0.01, height: 99 });
  assert.ok(Math.abs(high.yaw - wrapYaw(9)) < 1e-9);
  assert.ok(high.yaw > -Math.PI && high.yaw <= Math.PI);
  assert.equal(high.zoom, PHOTO_LIMITS.zoomMin);
  assert.equal(high.height, PHOTO_LIMITS.heightMax);
  const low = clampPhotoView({ yaw: -9, zoom: 99, height: -99 });
  assert.ok(Math.abs(low.yaw - wrapYaw(-9)) < 1e-9);
  assert.equal(low.zoom, PHOTO_LIMITS.zoomMax);
  assert.equal(low.height, PHOTO_LIMITS.heightMin);
  // 车正前方 ±π 可达
  assert.equal(clampPhotoView({ yaw: Math.PI }).yaw, Math.PI);
  assert.equal(clampPhotoView({ yaw: -Math.PI }).yaw, Math.PI);
  // 隧道不再用独立的小限制：统一范围交由空间约束处理
  assert.deepEqual(clampPhotoView({ yaw: 9, zoom: 0.01, height: 99 }, { tunnel: true }), high);
  // 非法值回退默认；非默认值保留
  assert.deepEqual(clampPhotoView({ yaw: NaN, zoom: 'x', height: undefined }), createPhotoView());
  assert.deepEqual(clampPhotoView(null), createPhotoView());
  const kept = clampPhotoView({ yaw: 0.2, zoom: 1.1, height: 0.5 });
  assert.ok(Math.abs(kept.yaw - 0.2) < 1e-9 && Math.abs(kept.zoom - 1.1) < 1e-9 && Math.abs(kept.height - 0.5) < 1e-9);
});

test('nudgePhotoView 增量累加、yaw 回绕、缩放/高度 clamp，不修改原对象', () => {
  const base = createPhotoView();
  const moved = nudgePhotoView(base, { yaw: 0.2, zoom: -0.1, height: 0.4 });
  assert.ok(Math.abs(moved.yaw - 0.2) < 1e-9);
  assert.ok(Math.abs(moved.zoom - 0.9) < 1e-9);
  assert.ok(Math.abs(moved.height - 0.4) < 1e-9);
  assert.deepEqual(base, createPhotoView());
  const clamped = nudgePhotoView(moved, { yaw: 99, zoom: -99, height: 99 });
  assert.ok(Math.abs(clamped.yaw - wrapYaw(moved.yaw + 99)) < 1e-9);
  assert.equal(clamped.zoom, PHOTO_LIMITS.zoomMin);
  assert.equal(clamped.height, PHOTO_LIMITS.heightMax);
  assert.deepEqual(nudgePhotoView(moved, {}), moved);
  assert.deepEqual(nudgePhotoView(moved, null), moved);
  // 键盘可一路转到车正前方
  const full = nudgePhotoView(createPhotoView(), { yaw: Math.PI });
  assert.ok(Math.abs(full.yaw - Math.PI) < 1e-9);
});

test('photoViewFromDrag 把像素位移映射为 360° 环视/高度，yaw 回绕、高度 clamp', () => {
  const size = 1000;
  const right = photoViewFromDrag(createPhotoView(), 100, 0, size);
  assert.ok(right.yaw < 0, '右拖应向左环视');
  assert.equal(right.height, 0);
  assert.ok(Math.abs(right.yaw - (-0.18)) < 1e-9, '环视灵敏度 1.8');
  const left = photoViewFromDrag(createPhotoView(), -100, 0, size);
  assert.ok(left.yaw > 0);
  assert.ok(Math.abs(left.yaw + right.yaw) < 1e-9);
  const up = photoViewFromDrag(createPhotoView(), 0, -100, size);
  assert.ok(Math.abs(up.height - 0.24) < 1e-9, '高度灵敏度 2.4');
  const down = photoViewFromDrag(createPhotoView(), 0, 100, size);
  assert.ok(down.height < 0 && Math.abs(down.height + up.height) < 1e-9);
  // 大位移：高度 clamp，yaw 回绕而不是被截断
  const huge = photoViewFromDrag(createPhotoView(), 99999, -99999, size);
  assert.ok(huge.yaw >= -Math.PI && huge.yaw <= Math.PI);
  assert.ok(Math.abs(huge.yaw - wrapYaw(-99999 / size * 1.8)) < 1e-9);
  assert.equal(huge.height, PHOTO_LIMITS.heightMax);
  // 隧道标志不再收紧角度
  const tunnel = photoViewFromDrag(createPhotoView(), 100, 0, size, { tunnel: true });
  assert.ok(Math.abs(tunnel.yaw - right.yaw) < 1e-9);
  // 非法尺寸/输入不变
  const base = createPhotoView();
  assert.deepEqual(photoViewFromDrag(base, 100, 100, 0), base);
  assert.deepEqual(photoViewFromDrag(base, 100, 100, -5), base);
  assert.deepEqual(photoViewFromDrag(base, NaN, NaN, size), base);
});

test('photoViewFromWheel 滚轮缩放并 clamp，隧道标志不再额外收紧', () => {
  const zoomIn = photoViewFromWheel(createPhotoView(), -100);
  assert.ok(zoomIn.zoom < 1, '向上滚应拉近');
  assert.ok(Math.abs(zoomIn.zoom - 0.84) < 1e-9, '缩放灵敏度 0.0016');
  const zoomOut = photoViewFromWheel(createPhotoView(), 100);
  assert.ok(zoomOut.zoom > 1);
  assert.equal(photoViewFromWheel(createPhotoView(), -99999).zoom, PHOTO_LIMITS.zoomMin);
  assert.equal(photoViewFromWheel(createPhotoView(), 99999).zoom, PHOTO_LIMITS.zoomMax);
  assert.deepEqual(photoViewFromWheel(createPhotoView(), NaN), createPhotoView());
  const tunnel = photoViewFromWheel(createPhotoView(), -99999, { tunnel: true });
  assert.equal(tunnel.zoom, PHOTO_LIMITS.zoomMin);
});

test('orbitPhotoView 以车身为枢轴 360° 环视、缩放并调整高度且不穿地', () => {
  const pos = { x: 0, y: 2.95, z: 7.4 };
  const look = { x: 0, y: 1.35, z: -26 };
  const pivot = { x: 0, y: 1.35, z: 0 };
  const base = orbitPhotoView({ pos, look, pivot, view: createPhotoView() });
  for (const k of ['x', 'y', 'z']) {
    assert.ok(Math.abs(base.pos[k] - pos[k]) < 1e-9);
    assert.ok(Math.abs(base.look[k] - look[k]) < 1e-9);
  }
  // 缩放：相机到枢轴的水平距离按 zoom 缩放
  const near = orbitPhotoView({ pos, look, pivot, view: { yaw: 0, zoom: 0.7, height: 0 } });
  assert.ok(Math.abs(near.pos.z - 7.4 * 0.7) < 1e-9);
  assert.ok(Math.abs(near.pos.x) < 1e-9);
  // 环视：绕 Y 轴旋转，相机从正后方转开
  const yaw = 0.4;
  const turned = orbitPhotoView({ pos, look, pivot, view: { yaw, zoom: 1, height: 0 } });
  assert.ok(Math.abs(turned.pos.x - 7.4 * Math.sin(yaw)) < 1e-6);
  assert.ok(Math.abs(turned.pos.z - 7.4 * Math.cos(yaw)) < 1e-6);
  // yaw=π 时相机转到车正前方并回望车身
  const front = orbitPhotoView({ pos, look, pivot, view: { yaw: Math.PI, zoom: 1, height: 0 } });
  assert.ok(Math.abs(front.pos.x) < 1e-6);
  assert.ok(Math.abs(front.pos.z - (-7.4)) < 1e-6, 'yaw=π 应位于车正前方');
  assert.ok(front.look.z > pivot.z, '从车前方回望车身');
  // 高度：抬升/降低并夹到最低安全高度之上
  const high = orbitPhotoView({ pos, look, pivot, view: { yaw: 0, zoom: 1, height: 1.5 } });
  assert.ok(Math.abs(high.pos.y - (pos.y + 1.5)) < 1e-9);
  const low = orbitPhotoView({
    pos: { x: 0, y: 1.28, z: 5 }, look, pivot, view: { yaw: 0, zoom: 1, height: -5 },
  });
  assert.ok(low.pos.y >= PHOTO_LIMITS.minY - 1e-9);
  // 不修改输入
  assert.deepEqual(pos, { x: 0, y: 2.95, z: 7.4 });
  assert.deepEqual(look, { x: 0, y: 1.35, z: -26 });
});

test('orbitPhotoView 拉近时平滑切为车身特写构图：注视点回到车身、机位降到车头高度', () => {
  const pos = { x: 0, y: 2.95, z: 7.4 };
  const look = { x: 0, y: 1.35, z: -26 };
  const pivot = { x: 0, y: 1.35, z: 0 };
  const view = (zoom, yaw = Math.PI) => ({ yaw, zoom, height: 0 });
  // 基准 zoom=1 与拉远（zoom>1）保持原构图，不受影响
  for (const z of [1, 1.4, PHOTO_LIMITS.zoomMax]) {
    const same = orbitPhotoView({ pos, look, pivot, view: view(z) });
    assert.ok(Math.abs(same.look.z - 26) < 1e-9, `zoom=${z} 应保持原注视点`);
    assert.ok(Math.abs(same.pos.y - pos.y) < 1e-9, `zoom=${z} 应保持原机位高度`);
  }
  // 最近缩放 + 车正前方：注视点回到车身（不再盯着车前 26m），机位降到车头附近高度
  const front = orbitPhotoView({ pos, look, pivot, view: view(PHOTO_LIMITS.zoomMin) });
  assert.ok(Math.abs(front.look.x - pivot.x) < 1e-9);
  assert.ok(Math.abs(front.look.z - pivot.z) < 1e-9, '注视点应回到车身中心，而不是车前 26m');
  assert.ok(front.look.y < pivot.y && front.look.y > pivot.y - 0.8, '注视点略低于车身枢轴，正对车头灯组/格栅');
  assert.ok(front.pos.y < 1.6 && front.pos.y > 0.55, '机位应降到车头高度附近，避免俯拍只见车顶');
  // 侧向特写同样看向车身（任意 yaw 通用）
  const side = orbitPhotoView({ pos, look, pivot, view: view(PHOTO_LIMITS.zoomMin, Math.PI / 2) });
  assert.ok(Math.abs(side.look.x - pivot.x) < 1e-9);
  assert.ok(Math.abs(side.look.z - pivot.z) < 1e-9);
  // 平滑过渡：zoom=0.7 时注视点已拉回一部分但尚未到车身，机位高度介于两者之间
  const mid = orbitPhotoView({ pos, look, pivot, view: view(0.7) });
  assert.ok(mid.look.z > pivot.z + 1 && mid.look.z < 26, '中间态注视点介于车身与远景之间');
  assert.ok(mid.pos.y < pos.y && mid.pos.y > front.pos.y, '中间态机位高度介于基准与特写之间');
  // 高度调节仍生效
  const high = orbitPhotoView({ pos, look, pivot, view: { yaw: Math.PI, zoom: PHOTO_LIMITS.zoomMin, height: 1.2 } });
  assert.ok(Math.abs(high.pos.y - (front.pos.y + 1.2)) < 1e-9);
});

test('constrainPhotoCamera：开阔地按地形抬高相机、横向夹在 ±14 内且不修改输入', () => {
  const input = { pos: { x: -10, y: 0.2, z: 20 }, look: { x: 0, y: -3, z: 0 } };
  const env = {
    dist: 100,
    centerX: () => 0,
    groundHeight: (type, s, off) => off * 0.25,
    sectionTypeAt: () => 'mountain',
    carInTunnel: false,
  };
  const out = constrainPhotoCamera(input, env);
  assert.equal(out.pos.x, -10);
  assert.ok(Math.abs(out.pos.y - 2.9) < 1e-9, '应抬到地面 2.5 + 0.4 之上');
  assert.equal(out.pos.z, 20);
  assert.ok(Math.abs(out.look.y - 0.35) < 1e-9, 'look.y 不低于 minY-0.2');
  // 横向被夹到 ±14
  const far = constrainPhotoCamera({ pos: { x: 40, y: 20, z: 20 }, look: { x: 0, y: 1.35, z: 0 } }, env);
  assert.equal(far.pos.x, PHOTO_SPACE.maxLateral);
  const farNeg = constrainPhotoCamera({ pos: { x: -40, y: 20, z: 20 }, look: { x: 0, y: 1.35, z: 0 } }, env);
  assert.equal(farNeg.pos.x, -PHOTO_SPACE.maxLateral);
  // 平地最低高度 0.55
  const flat = constrainPhotoCamera(
    { pos: { x: 0, y: -2, z: 20 }, look: { x: 0, y: 1.35, z: 0 } },
    { ...env, groundHeight: () => 0 },
  );
  assert.equal(flat.pos.y, PHOTO_LIMITS.minY);
  // 不修改输入
  assert.deepEqual(input, { pos: { x: -10, y: 0.2, z: 20 }, look: { x: 0, y: -3, z: 0 } });
});

test('constrainPhotoCamera：相机在隧道内时被限制在拱形截面内', () => {
  const env = {
    dist: 400, centerX: () => 0, groundHeight: () => 0,
    sectionTypeAt: () => 'tunnel', carInTunnel: true, tunnelStart: 375, tunnelEnd: 450,
  };
  const input = { pos: { x: 0, y: 99, z: 0 }, look: { x: 0, y: 1.35, z: 10 } };
  const top = constrainPhotoCamera(input, env);
  assert.ok(Math.abs(top.pos.y - (0.15 + 0.82 * 5.5)) < 1e-9, '拱顶高度应按隧道截面夹取');
  assert.equal(top.pos.z, 0);
  // 贴边：横向夹到 5.2，顶部随横向收窄
  const wall = constrainPhotoCamera({ pos: { x: 12, y: 99, z: 0 }, look: { x: 0, y: 1.35, z: 10 } }, env);
  assert.equal(wall.pos.x, PHOTO_SPACE.tunnelLatMax);
  const topAtWall = 0.15 + 0.82 * Math.sqrt(5.5 * 5.5 - 5.2 * 5.2);
  assert.ok(Math.abs(wall.pos.y - topAtWall) < 1e-9);
  assert.ok(wall.pos.y < top.pos.y);
  // 低于地面 → 夹到 minY
  const low = constrainPhotoCamera({ pos: { x: 0, y: -5, z: 0 }, look: { x: 0, y: 1.35, z: 10 } }, env);
  assert.equal(low.pos.y, PHOTO_LIMITS.minY);
  // 不修改输入
  assert.deepEqual(input, { pos: { x: 0, y: 99, z: 0 }, look: { x: 0, y: 1.35, z: 10 } });
});

test('constrainPhotoCamera：车在隧道深处时相机被锁在隧道区间内', () => {
  const env = {
    dist: 400, centerX: () => 0, groundHeight: () => 0,
    sectionTypeAt: () => 'meadow', // 故意返回非隧道，验证深处强制按隧道处理
    carInTunnel: true, tunnelStart: 375, tunnelEnd: 450,
  };
  // 车后很远的相机（z 很大）→ sCam 被夹回隧道入口内 0.5m
  const behind = constrainPhotoCamera({ pos: { x: 0, y: 2.9, z: 60 }, look: { x: 0, y: 1.35, z: -26 } }, env);
  assert.ok(Math.abs(behind.pos.z - (400 - 375.5)) < 1e-9, 'z 应夹在入口内 0.5m');
  // 车前很远的相机（z 为负）→ sCam 被夹回隧道出口内 0.5m
  const front = constrainPhotoCamera({ pos: { x: 0, y: 2.9, z: -80 }, look: { x: 0, y: 1.35, z: 0 } }, env);
  assert.ok(Math.abs(front.pos.z - (400 - 449.5)) < 1e-9, 'z 应夹在出口内 0.5m');
  assert.ok(front.pos.y <= 0.15 + 0.82 * 5.5 + 1e-9, '同时按隧道拱顶限制高度');
});

test('constrainPhotoCamera：车在隧道口时允许相机到洞外拍摄入口，洞内洞外各自约束', () => {
  const sectionTypeAt = (s) => (s >= 375 && s < 450 ? 'tunnel' : 'meadow');
  const env = {
    dist: 378, centerX: () => 0, groundHeight: () => 0,
    sectionTypeAt, carInTunnel: true, tunnelStart: 375, tunnelEnd: 450,
  };
  // 相机在车后 7.4m（z=7.4 → sCam=370.6，在洞外）→ 允许留在洞外，不受拱顶限制
  const outside = constrainPhotoCamera({ pos: { x: 0, y: 5.5, z: 7.4 }, look: { x: 0, y: 1.35, z: -26 } }, env);
  assert.ok(Math.abs(outside.pos.z - 7.4) < 1e-9, '靠近入口时允许相机留在洞外');
  assert.ok(outside.pos.y > 4.7, '洞外不受隧道拱顶限制');
  // 相机若已进入隧道（z 为负 → sCam 在隧道内）则按拱顶夹住
  const inside = constrainPhotoCamera({ pos: { x: 0, y: 5.5, z: -6.4 }, look: { x: 0, y: 1.35, z: -26 } }, env);
  assert.ok(inside.pos.y <= 0.15 + 0.82 * 5.5 + 1e-9, '洞内相机仍受拱顶限制');
  // 车在入口外 5m，相机绕到车前方进入隧道：按隧道截面约束
  const ahead = constrainPhotoCamera(
    { pos: { x: 9, y: 8, z: -7.4 }, look: { x: 0, y: 1.35, z: 0 } },
    { ...env, dist: 370 },
  );
  assert.ok(Math.abs(ahead.pos.x - PHOTO_SPACE.tunnelLatMax) < 1e-9);
  assert.ok(ahead.pos.y <= 0.15 + 0.82 * 5.5 + 1e-9);
  // 洞外相机按地面高度约束
  const grounded = constrainPhotoCamera(
    { pos: { x: 10, y: 0.1, z: 30 }, look: { x: 0, y: 1.35, z: 0 } },
    { ...env, dist: 370, groundHeight: (t, s, off) => (off > 5 ? 3 : 0) },
  );
  assert.ok(Math.abs(grounded.pos.y - 3.4) < 1e-9, '洞外相机按地面 + 0.4 抬高');
});

test('constrainPhotoCamera：默认/非法参数安全且不穿地', () => {
  const safe = constrainPhotoCamera(null, null);
  assert.ok(safe.pos && safe.look);
  assert.ok(safe.pos.y >= PHOTO_LIMITS.minY - 1e-9);
  assert.ok(safe.look.y >= PHOTO_LIMITS.minY - 0.2 - 1e-9);
  const noEnv = constrainPhotoCamera({ pos: { x: 2, y: 0.1, z: 5 }, look: { x: 0, y: 1.2, z: 0 } });
  assert.equal(noEnv.pos.x, 2);
  assert.equal(noEnv.pos.y, PHOTO_LIMITS.minY);
  assert.equal(noEnv.pos.z, 5);
});

test('photoShotFilename 含日期、里程与风格，未知风格回退原图', () => {
  assert.equal(
    photoShotFilename({ routeDate: '2026-12-19', distance: 2200 }, 'film'),
    'roadoftheday-photo-2026-12-19-2.20km-film.png',
  );
  assert.equal(
    photoShotFilename({ routeDate: '../bad date', distance: 0 }, 'nope'),
    'roadoftheday-photo-road-date-0.00km-original.png',
  );
  assert.equal(photoShotFilename({}, null), 'roadoftheday-photo-road-0.00km-original.png');
  assert.equal(photoShotFilename(null, 'golden'), 'roadoftheday-photo-road-0.00km-golden.png');
});

test('applyPhotoStyle 以 Canvas 2D 合成滤镜/相框：原图无操作、胶片有齿孔、暗角用径向渐变', () => {
  const w = 1600;
  const h = 900;
  // 原图：不叠加滤镜也不画相框
  const plain = makeFakeCtx();
  applyPhotoStyle(plain, w, h, 'original');
  assert.equal(plain.calls.filter((c) => c[0] === 'fillRect').length, 0);
  assert.equal(plain.calls.filter((c) => c[0] === 'radial' || c[0] === 'linear').length, 0);
  assert.equal(plain.calls.filter((c) => c[0] === 'save').length, plain.calls.filter((c) => c[0] === 'restore').length);
  assert.equal(plain.globalCompositeOperation, 'source-over');
  assert.equal(plain.filter, 'none');

  // 胶片：叠加色调（soft-light）、暗角、颗粒、黑边与齿孔
  const film = makeFakeCtx();
  film.filter = 'saturate(0.82)';
  applyPhotoStyle(film, w, h, 'film');
  assert.equal(film.calls.filter((c) => c[0] === 'save').length, film.calls.filter((c) => c[0] === 'restore').length);
  assert.equal(film.globalCompositeOperation, 'source-over');
  assert.equal(film.filter, 'saturate(0.82)', '不应改写调用方设置的源图滤镜');
  assert.ok(film.calls.some((c) => c[0] === 'radial'), '胶片应有暗角径向渐变');
  const filmFills = film.calls.filter((c) => c[0] === 'fillRect');
  assert.ok(filmFills.length > 12, '胶片相框应包含边框与齿孔');
  assert.ok(filmFills.some((c) => c[0] === 'fillRect' && c[5] === 'soft-light'), '胶片应有色调叠层');

  // 关闭相框时绘制次数明显减少
  const noFrame = makeFakeCtx();
  applyPhotoStyle(noFrame, w, h, 'film', { frame: false });
  assert.ok(noFrame.calls.filter((c) => c[0] === 'fillRect').length < filmFills.length);

  // 宝丽来：白边 + 底部品牌字
  const polaroid = makeFakeCtx();
  applyPhotoStyle(polaroid, w, h, 'golden');
  assert.ok(polaroid.calls.some((c) => c[0] === 'fillText' && /ROAD OF THE DAY/i.test(c[1])), '宝丽来底边应有品牌字');

  // 黑白：无叠色，暗角最深，黑框
  const noir = makeFakeCtx();
  applyPhotoStyle(noir, w, h, 'noir');
  assert.ok(noir.calls.some((c) => c[0] === 'radial'));
  assert.ok(!noir.calls.some((c) => c[0] === 'fillRect' && c[5] === 'soft-light'));

  // 未知风格按原图处理；非法尺寸不抛错
  const unknown = makeFakeCtx();
  applyPhotoStyle(unknown, w, h, 'nope');
  assert.equal(unknown.calls.filter((c) => c[0] === 'fillRect').length, 0);
  const tiny = makeFakeCtx();
  applyPhotoStyle(tiny, 0, -10, 'film');
  assert.equal(tiny.calls.filter((c) => c[0] === 'save').length, tiny.calls.filter((c) => c[0] === 'restore').length);
});
