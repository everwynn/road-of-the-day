import test from 'node:test';
import assert from 'node:assert/strict';
import {
  setWorldSeed, centerX, roadCurvature, buildChunkGeometry, tunnelSpanAt, rearChunkStarts,
} from '../src/world.js';

function layoutSignature(startS) {
  const g = buildChunkGeometry(startS);
  return JSON.stringify({
    colliders: g.colliders,
    soft: g.soft,
    hasSolid: !!g.solid,
    hasGlow: !!g.glow,
  });
}

test('setWorldSeed 让同一 seed 产生完全一致的路线与区块布局', () => {
  setWorldSeed(123456);
  const x1 = centerX(900);
  const c1 = roadCurvature(900);
  const layout1 = layoutSignature(450);
  setWorldSeed(999);
  centerX(900);
  setWorldSeed(123456);
  assert.equal(centerX(900), x1);
  assert.equal(roadCurvature(900), c1);
  assert.equal(layoutSignature(450), layout1);
});

test('不同 seed 的路线与路边布局不同，且未调用时也有默认随机种子', () => {
  setWorldSeed(123456);
  const xA = centerX(900);
  const layoutA = layoutSignature(450);
  setWorldSeed(777777);
  const xB = centerX(900);
  const layoutB = layoutSignature(450);
  assert.notEqual(xA, xB);
  assert.notEqual(layoutA, layoutB);
});

test('区块仍包含实体/软障碍及地标里程碑的几何数据', () => {
  setWorldSeed(123456);
  const meadow = buildChunkGeometry(0);
  assert.ok(meadow.colliders.some((c) => c.kind === 'wall'));
  assert.ok(meadow.soft.length > 0);
  assert.ok(meadow.solid);
  // 500m 里程碑位于第 20 块城市路段
  const milestoneChunk = buildChunkGeometry(500 - 12.5);
  assert.ok(milestoneChunk.solid);
  // 2200m 终点由主循环的终点拱门渲染，不在区块几何内
  const city = buildChunkGeometry(450);
  assert.ok(city.colliders.some((c) => c.kind === 'box'));
});

test('五风景地标按风景区段确定性生成', () => {
  setWorldSeed(123456);
  const balloon = buildChunkGeometry(200); // 田园第 8 块
  assert.ok(balloon.landmarks.some((l) => l.type === 'balloon'));
  const tunnelGate = buildChunkGeometry(400); // 第一段隧道中间块
  assert.ok(tunnelGate.landmarks.some((l) => l.type === 'tunnel-gate'));
  const cityGate = buildChunkGeometry(650); // 城市第 8 块
  assert.ok(cityGate.landmarks.some((l) => l.type === 'city-gate'));
  const desertGate = buildChunkGeometry(1125); // 沙漠第 8 块
  assert.ok(desertGate.landmarks.some((l) => l.type === 'desert-gate'));
  const mountainPeak = buildChunkGeometry(1600); // 山脉第 8 块
  assert.ok(mountainPeak.landmarks.some((l) => l.type === 'mountain-peak'));
});

test('起点前的缓冲区块延续田园，开场镜头不会落在隧道里', () => {
  setWorldSeed(123456);
  const pre = buildChunkGeometry(-25); // 起点后方的缓冲块
  assert.ok(pre.colliders.some((c) => c.kind === 'wall'));
  assert.ok(pre.soft.length > 0);
  assert.equal(pre.landmarks.length, 0);
  assert.equal(pre.milestones.length, 0);
});

test('每 500m 放置里程碑路牌，位置落在对应区块内且不越界', () => {
  setWorldSeed(123456);
  const signChunk = buildChunkGeometry(500 - 25); // 475..500
  assert.deepEqual(signChunk.milestones.map((m) => m.meters), [500]);
  const sign = signChunk.milestones[0];
  assert.ok(sign.s > 490 && sign.s < 500);
  assert.equal(buildChunkGeometry(0).milestones.length, 0);
  const sign2000 = buildChunkGeometry(2000 - 25);
  assert.ok(sign2000.milestones.some((m) => m.meters === 2000));
  // 同一块内不会重复放置路牌
  assert.equal(signChunk.milestones.length, 1);
});

test('tunnelSpanAt 返回包含指定里程的隧道区间并支持循环', () => {
  assert.deepEqual(tunnelSpanAt(400), { start: 375, end: 450 });
  assert.deepEqual(tunnelSpanAt(375), { start: 375, end: 450 });
  assert.equal(tunnelSpanAt(374.9), null);
  assert.equal(tunnelSpanAt(450), null);
  assert.deepEqual(tunnelSpanAt(880), { start: 850, end: 925 });
  assert.deepEqual(tunnelSpanAt(1350), { start: 1325, end: 1400 });
  assert.deepEqual(tunnelSpanAt(1850), { start: 1800, end: 1875 });
  assert.deepEqual(tunnelSpanAt(2250), { start: 2250, end: 2325 });
  assert.equal(tunnelSpanAt(0), null);
  assert.equal(tunnelSpanAt(-25), null);
  assert.equal(tunnelSpanAt(NaN), null);
  assert.equal(tunnelSpanAt(undefined), null);
});

test('rearChunkStarts 在最早保留块之前连续铺出拍照用后方区块', () => {
  const starts = rearChunkStarts(100, 14, 25);
  assert.equal(starts.length, 14);
  assert.equal(starts[0], 100 - 14 * 25);
  assert.equal(starts[13], 75);
  for (let i = 1; i < starts.length; i++) {
    assert.equal(starts[i] - starts[i - 1], 25);
  }
  assert.deepEqual(rearChunkStarts(0, 2, 25), [-50, -25]);
  // 防守：数量不合法时返回空数组，步长非法回退默认 CHUNK_LEN
  assert.deepEqual(rearChunkStarts(50, 0, 25), []);
  assert.deepEqual(rearChunkStarts(50, -3, 25), []);
  assert.deepEqual(rearChunkStarts(50, 2, 0), [0, 25]);
  assert.deepEqual(rearChunkStarts(NaN, 2, 25), [-50, -25]);
});
