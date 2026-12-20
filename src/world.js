import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { encounterFor } from './modifier.js';

// ---------- 路线与分区 ----------
export const CHUNK_LEN = 25;
export const CHUNK_COUNT = 14; // 14 * 25 = 350m 可见路段
const SEG = 5; // 每块 5 段，每段 5m

// 拍照模式补建的后方区块起点：紧接最早保留块之前连续铺 count 块（升序）
export function rearChunkStarts(minStart, count = CHUNK_COUNT, len = CHUNK_LEN) {
  const step = Number.isFinite(len) && len > 0 ? len : CHUNK_LEN;
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const base = Number.isFinite(minStart) ? minStart : 0;
  const out = [];
  for (let i = n; i >= 1; i--) out.push(base - i * step);
  return out;
}
export const ROAD_HALF = 4.6;

const SECTIONS = [
  ['meadow', 15], ['tunnel', 3],
  ['city', 16], ['tunnel', 3],
  ['desert', 16], ['tunnel', 3],
  ['mountain', 16], ['tunnel', 3],
];
const LOOP_CHUNKS = SECTIONS.reduce((sum, [, n]) => sum + n, 0); // 75 块 = 1875m 一循环

export function sectionOfChunk(index) {
  // 起点之前的缓冲块延续田园，避免开场镜头落在循环末尾的隧道块里
  if (index < 0) return { type: 'meadow', offset: Math.max(0, 14 + index) };
  let m = ((index % LOOP_CHUNKS) + LOOP_CHUNKS) % LOOP_CHUNKS;
  for (const [type, count] of SECTIONS) {
    if (m < count) return { type, offset: m };
    m -= count;
  }
  return { type: 'meadow', offset: 0 };
}

export function sectionAt(s) {
  return sectionOfChunk(Math.floor(s / CHUNK_LEN));
}

// 返回包含指定里程的隧道区间 { start, end }（按 1875m 循环）；不在隧道内返回 null
export function tunnelSpanAt(s) {
  const value = Number(s);
  if (!Number.isFinite(value) || value < 0) return null;
  const loopLen = LOOP_CHUNKS * CHUNK_LEN;
  const loopBase = Math.floor(value / loopLen) * loopLen;
  const within = value - loopBase;
  let acc = 0;
  for (const [type, count] of SECTIONS) {
    const start = acc * CHUNK_LEN;
    const end = (acc + count) * CHUNK_LEN;
    if (type === 'tunnel' && within >= start && within < end) {
      return { start: loopBase + start, end: loopBase + end };
    }
    acc += count;
  }
  return null;
}

// ---------- 弯道曲线：确定性随机样条，里程碑越远弯道越急 ----------
const CURVE_STEP = 80; // 节点间距（m）
const CURVE_START = 220; // 前 220m 为缓弯新手段
const CURVE_RAMP = 1500; // 220m 后在 1500m 内难度渐满
let CURVE_SEED = Math.floor(Math.random() * 999999) + 1; // 未注入时的默认随机路线
let ENCOUNTER = 'cropCircle'; // 今日沿途偶遇（由 seed 派生，仅装饰）

// 在首次构建路段块（以及切换路线重建）之前注入路线种子，保证同 seed 路线与装饰一致
export function setWorldSeed(seed) {
  const n = Number(seed);
  CURVE_SEED = Number.isFinite(n) ? Math.abs(Math.trunc(n)) : 1;
  ENCOUNTER = encounterFor(CURVE_SEED).id;
}

function smooth01(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function curveNode(n) {
  const amp = 11 + 16 * smooth01((n * CURVE_STEP + CURVE_STEP / 2 - CURVE_START) / CURVE_RAMP);
  if (hash(n * 3 + 17 + CURVE_SEED) < 0.22) return 0; // 约 1/5 概率为直路节点
  return (hash(n * 2 + 5 + CURVE_SEED) - 0.5) * 2 * amp;
}

// 公路中心线（Catmull-Rom 样条），z = -(s - 玩家里程)
export function centerX(s) {
  const u = s / CURVE_STEP;
  const n = Math.floor(u);
  const f = u - n;
  const p0 = curveNode(n - 1), p1 = curveNode(n), p2 = curveNode(n + 1), p3 = curveNode(n + 2);
  const f2 = f * f;
  const f3 = f2 * f;
  return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
}

// 道路斜率（dx/ds，带符号）
export function roadSlope(s) {
  return (centerX(s + 2) - centerX(s - 2)) / 4;
}

// 道路曲率（d²x/ds²，带符号，>0 向右弯）
export function roadCurvature(s) {
  return (centerX(s + 2) - 2 * centerX(s) + centerX(s - 2)) / 4;
}

// ---------- 环境配色 ----------
const PALETTE_DEFS = {
  meadow: {
    name: '田园 · 麦浪', top: 0x1a5fc4, horizon: 0xbfe4fa, fog: 0xc6e7f8, sun: 0xfff2cf,
    hemiSky: 0xcfe8ff, hemiGround: 0x7fa257, cloud: 0xffffff,
    fogNear: 60, fogFar: 330, hemiInt: 0.95, dirInt: 1.25,
  },
  city: {
    name: '城市 · 黄昏街区', top: 0x274a86, horizon: 0xf5c690, fog: 0xf0c79c, sun: 0xffcf8a,
    hemiSky: 0xffdcb5, hemiGround: 0x6d6862, cloud: 0xffe0bd,
    fogNear: 50, fogFar: 300, hemiInt: 0.85, dirInt: 1.1,
  },
  desert: {
    name: '沙漠 · 绿洲', top: 0x1f66c6, horizon: 0xf3d9a8, fog: 0xf2d8a6, sun: 0xfff0c8,
    hemiSky: 0xffe8bf, hemiGround: 0xc99b5b, cloud: 0xfff3da,
    fogNear: 55, fogFar: 320, hemiInt: 0.95, dirInt: 1.25,
  },
  mountain: {
    name: '山脉 · 雪线公路', top: 0x134b9a, horizon: 0xcfe6ff, fog: 0xd4e7fa, sun: 0xf4f7ff,
    hemiSky: 0xd6e8ff, hemiGround: 0x8090a0, cloud: 0xffffff,
    fogNear: 45, fogFar: 310, hemiInt: 0.9, dirInt: 1.2,
  },
  tunnel: {
    name: '隧道', top: 0x0c0f15, horizon: 0x10131a, fog: 0x151922, sun: 0x000000,
    hemiSky: 0x73819a, hemiGround: 0x2c313b, cloud: 0x10131a,
    fogNear: 16, fogFar: 140, hemiInt: 0.85, dirInt: 0.22,
  },
};

export const PALETTES = {};
for (const [key, d] of Object.entries(PALETTE_DEFS)) {
  PALETTES[key] = {
    name: d.name,
    top: new THREE.Color(d.top), horizon: new THREE.Color(d.horizon), fog: new THREE.Color(d.fog),
    sun: new THREE.Color(d.sun), hemiSky: new THREE.Color(d.hemiSky), hemiGround: new THREE.Color(d.hemiGround),
    cloud: new THREE.Color(d.cloud),
    fogNear: d.fogNear, fogFar: d.fogFar, hemiInt: d.hemiInt, dirInt: d.dirInt,
  };
}

// ---------- 小工具 ----------
function col(hex, mul = 1) {
  const c = new THREE.Color(hex);
  if (mul !== 1) c.multiplyScalar(mul);
  return c;
}

function hash(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function makeRng(seed) {
  let i = 0;
  return () => hash(seed * 7919 + (i++) * 104729);
}

// 把区块序号和路线种子混合成独立随机源
function mixSeed(a, b) {
  let x = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  x ^= x >>> 15;
  return x >>> 0;
}

// 给几何体刷顶点色（统一转非索引、去掉 uv 以便合并）
function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function at(geo, x, y, z, ry = 0, s = 1) {
  if (Array.isArray(s)) geo.scale(s[0], s[1], s[2]);
  else if (s !== 1) geo.scale(s, s, s);
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return geo;
}

// ---------- 地形高度 ----------
function meadowH(s, off, side = 1) {
  const d = Math.max(0, off - ROAD_HALF);
  return Math.max(0, d * 0.16 * (0.55 + 0.45 * Math.sin(s * 0.021 + off * 0.06 + side * 0.9))
    + d * 0.02 * Math.sin(s * 0.09 + off * 0.3));
}

function desertH(s, off, side = 1) {
  const d = Math.max(0, off - ROAD_HALF);
  const wave = 0.5 + 0.5 * Math.sin(s * 0.016 + off * 0.045 + 2 + side * 0.7);
  return Math.max(0, d * 0.10 * wave + Math.sin(s * 0.05 + off * 0.08 + side) * Math.min(1.6, d * 0.04));
}

function mountainH(s, off, side = 1) {
  const d = Math.max(0, off - ROAD_HALF);
  const ramp = Math.min(1, d / 6);
  const ridge = 0.52 + 0.30 * Math.sin(s * 0.013 + off * 0.035 + (side < 0 ? 1.9 : 0))
    + 0.18 * Math.sin(s * 0.031 + off * 0.07 + 1.1 + (side < 0 ? 0.8 : 0));
  return Math.max(0, d * ramp * 0.55 * ridge + d * 0.08 * Math.sin(s * 0.06 + off * 0.1));
}

// 地面 / 肩膀带（按 biome 不同的列偏移、高度与配色）
const GROUND = {
  meadow: {
    cols: [ROAD_HALF, ROAD_HALF + 2.5, ROAD_HALF + 8, ROAD_HALF + 20, ROAD_HALF + 45, ROAD_HALF + 95],
    h: meadowH,
    color: (j, k) => (j === 0 ? col(0x93c25f) : col([0x79ae52, 0x6ba048, 0x86b95a][(j * 2 + k) % 3], 0.96 + 0.07 * ((k + j) % 2))),
  },
  city: {
    cols: [ROAD_HALF, ROAD_HALF + 2.2, ROAD_HALF + 12, ROAD_HALF + 40, ROAD_HALF + 95],
    h: () => 0,
    color: (j) => col([0xb3ada4, 0x97918b, 0x77726d, 0x6d6864, 0x807a74][Math.min(j, 4)]),
  },
  desert: {
    cols: [ROAD_HALF, ROAD_HALF + 3, ROAD_HALF + 10, ROAD_HALF + 26, ROAD_HALF + 55, ROAD_HALF + 110],
    h: desertH,
    color: (j, k) => (j === 0 ? col(0xf0d49c) : col([0xe6ba6d, 0xdcae5f, 0xefc77e][(j + k) % 3])),
  },
  mountain: {
    cols: [ROAD_HALF, ROAD_HALF + 2, ROAD_HALF + 7, ROAD_HALF + 18, ROAD_HALF + 40, ROAD_HALF + 80, ROAD_HALF + 140],
    h: mountainH,
    color: (j, k, off, y, s) => {
      const snowLine = 20 + 3 * Math.sin(s * 0.04 + j * 1.3 + k * 0.7);
      if (y > snowLine) return col(0xf1f5fb);
      if (y > 5.0) return col([0x808a95, 0x76808b][(j + k) % 2]);
      return col([0x6f8f68, 0x668560][(j + k) % 2]);
    },
  },
  tunnel: {
    cols: [ROAD_HALF, ROAD_HALF + 3, ROAD_HALF + 14],
    h: () => 0,
    color: (j) => col([0x363b46, 0x2d313a, 0x252830][Math.min(j, 2)]),
  },
};

// 地面高度（供出界时车身贴地形用）
export function groundHeight(type, s, off, side = 1) {
  const g = GROUND[type];
  return g ? g.h(s, off, side) : 0;
}

// 条带网格：沿 s 方向推进，横向按 cols 采样
function makeRibbon(startS, len, steps, cols, side, heightFn, colorFn) {
  const grid = [];
  for (let k = 0; k <= steps; k++) {
    const s = startS + (len * k) / steps;
    const z = -(s - startS);
    const row = [];
    for (let j = 0; j < cols.length; j++) {
      const off = cols[j];
      const y = heightFn(s, off);
      row.push({
        x: centerX(s) + side * off,
        y,
        z,
        c: colorFn(j, k, off, y, s),
      });
    }
    grid.push(row);
  }
  const pos = [];
  const clr = [];
  const push = (p) => { pos.push(p.x, p.y, p.z); clr.push(p.c.r, p.c.g, p.c.b); };
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < cols.length - 1; j++) {
      const a = grid[k][j], b = grid[k][j + 1], c = grid[k + 1][j], d = grid[k + 1][j + 1];
      push(a); push(b); push(c);
      push(b); push(d); push(c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
  g.computeVertexNormals();
  return g;
}

// 隧道拱形内壁
function makeArch(startS, len, steps, R) {
  const A = 8;
  const rows = [];
  for (let k = 0; k <= steps; k++) {
    const s = startS + (len * k) / steps;
    const z = -(s - startS);
    const cx = centerX(s);
    const row = [];
    for (let j = 0; j <= A; j++) {
      const a = (Math.PI * j) / A;
      row.push({
        x: cx + Math.cos(a) * R,
        y: 0.15 + Math.sin(a) * R * 0.82,
        z,
        c: col((j + k) % 2 ? 0x4d5566 : 0x434a59),
      });
    }
    rows.push(row);
  }
  const pos = [];
  const clr = [];
  const push = (p) => { pos.push(p.x, p.y, p.z); clr.push(p.c.r, p.c.g, p.c.b); };
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < A; j++) {
      const a = rows[k][j], b = rows[k][j + 1], c = rows[k + 1][j], d = rows[k + 1][j + 1];
      push(a); push(b); push(c);
      push(b); push(d); push(c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- 装饰物 ----------
function addBox(list, w, h, d, x, y, z, hex, ry = 0) {
  const g = paint(new THREE.BoxGeometry(w, h, d), hex);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}

function addTree(parts, x, baseY, z, sc, rng) {
  const trunk = paint(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 5), 0x6b4a30);
  at(trunk, x, baseY + 0.75 * sc, z, 0, sc);
  parts.push(trunk);
  const gre = [0x3f8f47, 0x4b9a4f, 0x57a553, 0x3a8340][Math.floor(rng() * 4)];
  const canopy = paint(new THREE.IcosahedronGeometry(1.35, 0), gre);
  at(canopy, x, baseY + 2.55 * sc, z, rng() * 6, [1.08 * sc, 1.18 * sc, 1.08 * sc]);
  parts.push(canopy);
}

function addPine(parts, x, baseY, z, sc, rng) {
  const trunk = paint(new THREE.CylinderGeometry(0.14, 0.2, 1.3, 5), 0x5b4030);
  at(trunk, x, baseY + 0.65 * sc, z, 0, sc);
  parts.push(trunk);
  const c1 = paint(new THREE.ConeGeometry(1.3, 2.5, 6), rng() < 0.5 ? 0x2a6a45 : 0x2f744c);
  at(c1, x, baseY + 2.1 * sc, z, rng() * 6, sc);
  parts.push(c1);
  const c2 = paint(new THREE.ConeGeometry(0.85, 1.9, 6), 0x357e53);
  at(c2, x, baseY + 3.45 * sc, z, rng() * 6, sc);
  parts.push(c2);
}

function addPalm(parts, x, baseY, z, sc, rng) {
  const lean = (rng() - 0.5) * 0.3;
  const trunk = paint(new THREE.CylinderGeometry(0.16, 0.28, 4.4, 5), 0x8a6a45);
  trunk.translate(0, 2.2, 0);
  trunk.rotateZ(lean);
  trunk.translate(x, baseY, z);
  parts.push(trunk);
  const topX = x - Math.sin(lean) * 4.4;
  const topY = baseY + Math.cos(lean) * 4.4;
  for (let i = 0; i < 6; i++) {
    const leaf = paint(new THREE.BoxGeometry(0.34, 0.07, 2.3), i % 2 ? 0x3f8f4a : 0x4da058);
    leaf.translate(0, 0, 1.05);
    leaf.rotateX(0.35 + rng() * 0.15);
    leaf.rotateY((i / 6) * Math.PI * 2 + rng() * 0.3);
    leaf.scale(sc, sc, sc);
    leaf.translate(topX, topY, z);
    parts.push(leaf);
  }
}

function addRock(parts, x, baseY, z, sc, hex, rng) {
  const rock = paint(new THREE.IcosahedronGeometry(0.8, 0), hex);
  at(rock, x, baseY + 0.28 * sc, z, rng() * 6, [sc * (0.8 + rng() * 0.7), sc * (0.55 + rng() * 0.5), sc * (0.8 + rng() * 0.7)]);
  parts.push(rock);
}

// 沿整块的木栅栏：每 SEG 段两条横杆 + 每 2.5m 一根桩（块边界首尾相接，跨块连续）
function addFenceRun(parts, startS, side, off) {
  const posts = 10;
  for (let k = 0; k < SEG; k++) {
    const s1 = startS + (CHUNK_LEN * k) / SEG;
    const s2 = startS + (CHUNK_LEN * (k + 1)) / SEG;
    const x1 = centerX(s1) + side * off, x2 = centerX(s2) + side * off;
    const z1 = -(s1 - startS), z2 = -(s2 - startS);
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const y = (meadowH(s1, off, side) + meadowH(s2, off, side)) / 2;
    const ry = Math.atan2(x2 - x1, z2 - z1);
    const segLen = Math.hypot(x2 - x1, z2 - z1) + 0.15;
    for (const yy of [0.38, 0.7]) {
      const rail = paint(new THREE.BoxGeometry(0.055, 0.1, segLen), 0xdcd2bd);
      rail.rotateY(ry);
      rail.translate(mx, y + yy, mz);
      parts.push(rail);
    }
  }
  for (let i = 0; i < posts; i++) {
    const s = startS + (CHUNK_LEN * i) / posts;
    addBox(parts, 0.11, 0.86, 0.11, centerX(s) + side * off, meadowH(s, off, side) + 0.42, -(s - startS), 0xbfb39b);
  }
}

function addWheatCluster(parts, x, baseY, z, rng) {
  for (let i = 0; i < 3; i++) {
    addBox(parts, 0.09, 0.5 + rng() * 0.18, 0.09,
      x + (rng() - 0.5) * 0.5, baseY + 0.26, z + (rng() - 0.5) * 0.5,
      rng() < 0.5 ? 0xe0b955 : 0xd4a947);
  }
}

function addFlower(parts, x, baseY, z, rng) {
  addBox(parts, 0.05, 0.26, 0.05, x, baseY + 0.13, z, 0x4f8f47);
  const c = [0xffffff, 0xffd75e, 0xff9bb0, 0xffe9a8][Math.floor(rng() * 4)];
  addBox(parts, 0.2, 0.12, 0.2, x, baseY + 0.3, z, c);
}

function addWindmill(parts, x, baseY, z, yaw) {
  const tower = paint(new THREE.CylinderGeometry(1.15, 1.95, 7.6, 6), 0xf2e8d5);
  tower.translate(x, baseY + 3.8, z);
  parts.push(tower);
  const cap = paint(new THREE.ConeGeometry(1.55, 1.7, 6), 0x9c5a44);
  cap.translate(x, baseY + 8.45, z);
  parts.push(cap);
  const hub = paint(new THREE.BoxGeometry(0.55, 0.55, 0.6), 0x6b4a30);
  hub.translate(x, baseY + 7.2, z);
  parts.push(hub);
  // 两片交叉长板构成四叶，平面朝路面方向转 yaw
  for (const a of [0.55, 0.55 + Math.PI / 2]) {
    const blade = paint(new THREE.BoxGeometry(0.55, 4.6, 0.12), 0xfaf3e3);
    blade.rotateZ(a);
    blade.rotateY(yaw);
    blade.translate(x, baseY + 7.2, z);
    parts.push(blade);
  }
}

// ---------- 地标：热气球 / 城市光门 / 绿洲拱门 / 雪山旗云 / 隧道光门 ----------
function addBalloonLandmark(parts, x, baseY, z) {
  const cy = baseY + 23;
  const envelope = paint(new THREE.IcosahedronGeometry(4.6, 1), 0xf2a65a);
  at(envelope, x, cy, z, 0.3, [1, 1.16, 1]);
  parts.push(envelope);
  const lower = paint(new THREE.ConeGeometry(2.9, 3.4, 8), 0xe47d4a);
  lower.rotateX(Math.PI);
  lower.translate(x, cy - 6.0, z);
  parts.push(lower);
  addBox(parts, 1.7, 1.15, 1.7, x, cy - 9.2, z, 0x6b4a30);
  addBox(parts, 1.9, 0.16, 1.9, x, cy - 8.62, z, 0x8a6240);
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    addBox(parts, 0.07, 2.5, 0.07, x + dx, cy - 7.8, z + dz, 0x4f4338);
  }
}

function addCityGateLandmark(parts, glowParts, startS) {
  const s = startS + 12.5;
  const cx = centerX(s);
  const z = -(s - startS);
  for (const side of [-1, 1]) {
    addBox(parts, 0.9, 7.4, 0.9, cx + side * 8.2, 3.7, z, 0x252d3a);
    addBox(parts, 0.25, 5.8, 0.25, cx + side * 7.7, 3.6, z + 0.05, 0x3b4658);
    const strip = paint(new THREE.BoxGeometry(0.16, 5.4, 0.18), side > 0 ? 0x5ad1ff : 0xff5a7a);
    strip.translate(cx + side * 7.72, 3.6, z + 0.24);
    glowParts.push(strip);
  }
  addBox(parts, 17.3, 0.95, 1.1, cx, 7.55, z, 0x252d3a);
  const colors = [0xff5a7a, 0x5ad1ff, 0xffd85a, 0x7dffa8, 0xffa24d];
  for (let i = 0; i < 10; i++) {
    const panel = paint(new THREE.BoxGeometry(1.26, 0.42, 0.14), colors[i % colors.length]);
    panel.translate(cx - 6.3 + i * 1.4, 7.55, z + 0.64);
    glowParts.push(panel);
  }
}

function addDesertGateLandmark(parts, glowParts, startS) {
  const s = startS + 12.5;
  const cx = centerX(s);
  const z = -(s - startS);
  for (const side of [-1, 1]) {
    const px = cx + side * 8.8;
    addBox(parts, 1.5, 8.2, 1.5, px, 3.9, z, 0xd7b073);
    addBox(parts, 2.1, 0.55, 2.1, px, 7.85, z, 0xc49a5d);
    addBox(parts, 1.15, 7.2, 0.35, px - side * 0.1, 3.6, z + 0.74, 0xe5c188);
  }
  addBox(parts, 19.4, 1.25, 1.7, cx, 8.55, z, 0xd0a96a);
  addBox(parts, 17.8, 0.22, 0.3, cx, 8.95, z + 0.8, 0xf3dfb2);
  const disc = paint(new THREE.CylinderGeometry(1.35, 1.35, 0.22, 12), 0xffd166);
  disc.rotateX(Math.PI / 2);
  disc.translate(cx, 8.55, z + 0.98);
  glowParts.push(disc);
}

function addMountainPeakLandmark(parts, startS) {
  const s = startS + 12.5;
  const off = 52;
  const x = centerX(s) + off;
  const z = -(s - startS);
  const by = mountainH(s, off, 1);
  const main = paint(new THREE.ConeGeometry(11.5, 18, 5), 0x6f7c8b);
  at(main, x, by + 8.2, z, 0.4, 1);
  parts.push(main);
  const snow = paint(new THREE.ConeGeometry(4.9, 8.4, 5), 0xf1f5fb);
  at(snow, x, by + 14.4, z, 0.4, 1);
  parts.push(snow);
  const shoulder = paint(new THREE.ConeGeometry(7.2, 11, 5), 0x7a8796);
  at(shoulder, x - 13, by + 4.4, z - 7, 1.1, 1);
  parts.push(shoulder);
  const pole = paint(new THREE.CylinderGeometry(0.11, 0.13, 3.4, 5), 0x39424e);
  pole.translate(x, by + 20.0, z);
  parts.push(pole);
  addBox(parts, 2.2, 1.0, 0.12, x + 1.15, by + 21.1, z, 0xe25a3d);
}

function addTunnelLightGate(glowParts, startS) {
  const s = startS + 12.5;
  const cx = centerX(s);
  const z = -(s - startS);
  for (const side of [-1, 1]) {
    const strip = paint(new THREE.BoxGeometry(0.22, 2.0, 0.36), side > 0 ? 0x5ad1ff : 0xffd166);
    strip.translate(cx + side * 5.45, 1.3, z);
    glowParts.push(strip);
  }
  const top = paint(new THREE.BoxGeometry(4.2, 0.22, 0.42), 0xfff0c2);
  top.translate(cx, 4.92, z);
  glowParts.push(top);
}

// 7 段数码管式路牌数字：纯几何体拼出 500 / 1000 / 1500 / 2000...
const SEVEN_SEG = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg',
  5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
};

function addDigitBlocks(parts, digit, cx, cy, z, s, hex) {
  const segs = SEVEN_SEG[digit];
  if (!segs) return;
  const hh = 0.5 * s;
  const hw = 0.28 * s;
  const t = 0.12 * s;
  const d = 0.06;
  const put = (w, h, x, y) => addBox(parts, w, h, d, cx + x, cy + y, z, hex);
  for (const ch of segs) {
    if (ch === 'a') put(2 * hw, t, 0, hh);
    else if (ch === 'd') put(2 * hw, t, 0, -hh);
    else if (ch === 'g') put(2 * hw, t, 0, 0);
    else if (ch === 'b') put(t, hh, hw, hh / 2);
    else if (ch === 'c') put(t, hh, hw, -hh / 2);
    else if (ch === 'f') put(t, hh, -hw, hh / 2);
    else if (ch === 'e') put(t, hh, -hw, -hh / 2);
  }
}

function addMilestoneSign(parts, s, meters, type, startS) {
  const side = (Math.round(meters / 500) % 2 === 0) ? -1 : 1;
  const off = 8.0;
  const x = centerX(s) + side * off;
  const z = -(s - startS);
  const baseY = groundHeight(type, s, off, side);
  const boardY = baseY + 3.15;
  addBox(parts, 0.2, 3.3, 0.2, x, baseY + 1.65, z, 0x55606f);
  addBox(parts, 3.35, 1.28, 0.16, x, boardY, z, 0x182433);
  addBox(parts, 3.35, 0.06, 0.06, x, boardY + 0.58, z + 0.1, 0xffd166);
  addBox(parts, 3.35, 0.06, 0.06, x, boardY - 0.58, z + 0.1, 0xffd166);
  const text = String(meters);
  const scale = 0.8;
  const advance = 0.78 * scale;
  const total = (text.length - 1) * advance + (0.56 * scale + 0.12 * scale);
  const startX = x - total / 2 + (0.56 * scale + 0.12 * scale) / 2;
  for (let i = 0; i < text.length; i++) {
    addDigitBlocks(parts, Number(text[i]), startX + i * advance, boardY, z + 0.11, scale, 0xfff2cf);
  }
}

// ---------- 单个路段块 ----------
function mergeList(list) {
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  const merged = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  return merged;
}

export function buildChunkGeometry(startS) {
  const parts = [];
  const glowParts = [];
  const colliders = []; // 实体障碍（阻挡车辆）
  const soft = []; // 软障碍（灌木/麦穗/野花，可碾过）
  const landmarks = []; // 风景区地标（用于邮戳与验证）
  const milestones = []; // 每 500m 里程碑数字路牌
  const chunkIndex = Math.round(startS / CHUNK_LEN);
  const sec = sectionOfChunk(chunkIndex);
  const type = sec.type;
  const zOf = (s) => -(s - startS);
  const wx = (s, side, off) => centerX(s) + side * off;

  // 路面与标线（所有路段共用）
  parts.push(makeRibbon(startS, CHUNK_LEN, SEG, [-ROAD_HALF, ROAD_HALF], 1, () => 0.02,
    (j, k) => col(k % 2 ? 0x40454f : 0x3a3f48)));
  for (const c of [-0.2, 0.2]) {
    parts.push(makeRibbon(startS, CHUNK_LEN, SEG, [c - 0.11, c + 0.11], 1, () => 0.045, () => col(0xf0b93b)));
  }
  for (const c of [-(ROAD_HALF - 0.5), ROAD_HALF - 0.5]) {
    parts.push(makeRibbon(startS, CHUNK_LEN, SEG, [c - 0.09, c + 0.09], 1, () => 0.045, () => col(0xe9edf0)));
  }

  // 两侧地面
  const ground = GROUND[type];
  for (const side of [1, -1]) {
    parts.push(makeRibbon(startS, CHUNK_LEN, SEG, ground.cols, side,
      (s, off) => ground.h(s, off, side),
      (j, k, off, y, s) => ground.color(j, k, off, y, s)));
  }

  if (type === 'meadow') {
    const rng = makeRng(mixSeed(chunkIndex + 11, CURVE_SEED));
    const span = () => startS + 2 + rng() * (CHUNK_LEN - 4);
    for (let i = 0; i < 11; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 9 + rng() * 36;
      addTree(parts, wx(s, side, off), meadowH(s, off, side) - 0.05, zOf(s), 0.8 + rng() * 0.9, rng);
    }
    for (let i = 0; i < 6; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 5.6 + rng() * 2.4;
      const bush = paint(new THREE.IcosahedronGeometry(0.55, 0), 0x5c9b4a);
      const yaw = rng() * 6;
      const sc = 0.8 + rng() * 0.6;
      at(bush, wx(s, side, off), meadowH(s, off, side) + 0.3, zOf(s), yaw, sc);
      parts.push(bush);
      soft.push({ s, off: side * off, r: 0.55 * sc });
    }
    for (let i = 0; i < 2; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 15 + rng() * 20;
      const x = wx(s, side, off);
      const z = zOf(s);
      const by = meadowH(s, off, side);
      const bw = 4.2, bh = 2.6, bd = 5.2;
      addBox(parts, bw, bh, bd, x, by + bh / 2, z, rng() < 0.5 ? 0xf4e8cf : 0xe8d6b4);
      const roof = paint(new THREE.ConeGeometry(3.5, 1.9, 4), rng() < 0.5 ? 0xc75b3b : 0xb8502f);
      at(roof, x, by + bh + 0.95, z, Math.PI / 4, [0.92, 1, 1.12]);
      parts.push(roof);
      addBox(parts, 0.5, 1.1, 0.5, x + 1.1, by + bh + 1.3, z + 1.2, 0x8a7a6a);
    }
    // 路边白木栅栏（两侧，跨块连续），同时作为横向碰撞墙
    for (const side of [1, -1]) {
      addFenceRun(parts, startS, side, ROAD_HALF + 1.05);
      // 碰撞线取栅栏柱/横杆内沿（内缩 8cm），车身不会压进栏杆
      colliders.push({ kind: 'wall', side, off: ROAD_HALF + 0.97, s0: startS, s1: startS + CHUNK_LEN });
    }
    // 电线杆：右侧每块一根
    {
      const s = startS + CHUNK_LEN / 2;
      const off = 7.4;
      const px = wx(s, 1, off);
      const pz = zOf(s);
      const py = meadowH(s, off, 1);
      const pole = paint(new THREE.CylinderGeometry(0.09, 0.14, 6.4, 5), 0x7a6248);
      pole.translate(px, py + 3.2, pz);
      parts.push(pole);
      addBox(parts, 1.9, 0.1, 0.1, px, py + 5.95, pz, 0x7a6248);
      addBox(parts, 1.5, 0.08, 0.08, px, py + 5.5, pz, 0x7a6248);
      for (const ix of [-0.8, -0.3, 0.3, 0.8]) {
        addBox(parts, 0.08, 0.2, 0.08, px + ix, py + 6.12, pz, 0xb9c0c6);
      }
      colliders.push({ kind: 'circle', s, off, r: 0.3 });
    }
    // 麦穗簇与野花
    for (let i = 0; i < 12; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 7 + rng() * 12;
      addWheatCluster(parts, wx(s, side, off), meadowH(s, off, side), zOf(s), rng);
      soft.push({ s, off: side * off, r: 0.35 });
    }
    for (let i = 0; i < 9; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 5.2 + rng() * 2.6;
      addFlower(parts, wx(s, side, off), meadowH(s, off, side), zOf(s), rng);
      soft.push({ s, off: side * off, r: 0.2 });
    }
    // 风车地标：田园段第 3、11 块各一座
    if (sec.offset === 3 || sec.offset === 11) {
      const side = sec.offset === 3 ? 1 : -1;
      const off = 27;
      const s = startS + 13;
      addWindmill(parts, wx(s, side, off), meadowH(s, off, side) - 0.1, zOf(s), Math.PI / 2);
    }
    // 热气球地标：田园第 8 块，低空悬浮在麦田上空
    if (sec.offset === 8) {
      const side = 1;
      const off = 32;
      const s = startS + 12.5;
      addBalloonLandmark(parts, wx(s, side, off), meadowH(s, off, side) - 0.2, zOf(s));
      landmarks.push({ type: 'balloon', s });
    }
    // 沿途偶遇：麦田怪圈（纯装饰，无碰撞）
    if (ENCOUNTER === 'cropCircle' && sec.offset === 5) {
      const side = -1;
      const off = 24;
      const s0 = startS + 12.5;
      const cx = wx(s0, side, off);
      const cz = zOf(s0);
      for (const [rad, hex] of [[5.2, 0xd9b45a], [3.5, 0x8fbe58], [1.8, 0xd9b45a]]) {
        const segs = Math.round(rad * 2.6);
        const len = ((rad * Math.PI * 2) / segs) * 1.06;
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const px = cx + Math.cos(a) * rad;
          const pz = cz + Math.sin(a) * rad;
          const s = startS - pz;
          const y = meadowH(s, side * (px - centerX(s)), side);
          addBox(parts, 1.25, 0.09, len, px, y + 0.06, pz, hex, -a);
        }
      }
    }
  } else if (type === 'city') {
    const rng = makeRng(mixSeed(chunkIndex + 23, CURVE_SEED));
    const facade = [0xd8cfc2, 0xc9b8a3, 0xb7a48f, 0xa9b6c4, 0xd6a98c, 0x9aa7b5, 0xc2c9cf];
    for (const side of [1, -1]) {
      for (let i = 0; i < 5; i++) {
        const s = startS + (i + 0.2 + rng() * 0.7) * (CHUNK_LEN / 5);
        const rawOff = 8.5 + rng() * 26;
        const w = 5 + rng() * 4;
        const d = 6 + rng() * 6;
        const h = (rng() < 0.25 ? 18 : 8) + rng() * 20;
        // 楼体内沿不得贴进路肩：过近的楼向外推到离路中心 6m（不改动 rng 调用顺序）
        const off = Math.max(rawOff, w / 2 + 6);
        const x = wx(s, side, off);
        const z = zOf(s);
        addBox(parts, w, h, d, x, h / 2, z, facade[Math.floor(rng() * facade.length)]);
        colliders.push({ kind: 'box', s, off: side * off, hw: w / 2, hl: d / 2 });
        addBox(parts, w + 0.3, 0.35, d + 0.3, x, h + 0.17, z, 0x5b5f66);
        const bands = Math.floor((h - 1.4) / 3.1);
        for (let b = 0; b < bands; b++) {
          const by = 2.4 + b * 3.1;
          if (by > h - 0.8) break;
          const isLit = rng() < 0.5;
          const strip = paint(new THREE.BoxGeometry(w + 0.14, 0.9, d + 0.14), isLit ? 0xffd27a : 0x2e445e);
          strip.translate(x, by, z);
          (isLit ? glowParts : parts).push(strip);
        }
        // 面向道路立面的霓虹招牌
        if (rng() < 0.42) {
          const neon = [0xff5a7a, 0x5ad1ff, 0xffd85a, 0x7dffa8, 0xffa24d][Math.floor(rng() * 5)];
          const sy = h * (0.42 + rng() * 0.3);
          const sign = paint(new THREE.BoxGeometry(0.16, 1.15, Math.min(d * 0.5, 3.4)), neon);
          sign.translate(x - side * (w / 2 + 0.12), sy, z);
          glowParts.push(sign);
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const s = startS + (i === 0 ? 6 : 19);
      const side = i === 0 ? -1 : 1;
      const x = wx(s, side, ROAD_HALF + 1.3);
      const z = zOf(s);
      const pole = paint(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 5), 0x30343a);
      pole.translate(x, 2.7, z);
      parts.push(pole);
      addBox(parts, 1.1, 0.08, 0.08, x - side * 0.5, 5.38, z, 0x30343a);
      const head = paint(new THREE.BoxGeometry(0.5, 0.14, 0.34), 0xffd88f);
      head.translate(x - side * 0.95, 5.28, z);
      glowParts.push(head);
      colliders.push({ kind: 'circle', s, off: side * (ROAD_HALF + 1.3), r: 0.3 });
    }
    // 城市光门地标：城市第 8 块
    if (sec.offset === 8) {
      addCityGateLandmark(parts, glowParts, startS);
      const s = startS + 12.5;
      colliders.push({ kind: 'circle', s, off: -8.2, r: 0.85 });
      colliders.push({ kind: 'circle', s, off: 8.2, r: 0.85 });
      landmarks.push({ type: 'city-gate', s });
    }
    // 沿途偶遇：楼顶烟花（发光体，无碰撞）
    if (ENCOUNTER === 'rooftopFireworks' && sec.offset === 11) {
      const er = makeRng(mixSeed(chunkIndex + 97, CURVE_SEED));
      const bursts = [
        [-1, 22, 8, 40, 0xff7a8a],
        [1, 26, 17, 46, 0xffd166],
        [-1, 30, 21, 36, 0x7be0ff],
      ];
      for (const [side, off, ds, y, hex] of bursts) {
        const s = startS + ds;
        const bx = wx(s, side, off);
        const bz = zOf(s);
        for (let i = 0; i < 7; i++) {
          const trail = paint(new THREE.BoxGeometry(0.2, 0.5, 0.2), hex);
          trail.translate(bx + (er() - 0.5) * 0.5, y - 6 - i * 2.2, bz + (er() - 0.5) * 0.5);
          glowParts.push(trail);
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + er() * 0.4;
          const rad = 2.0 + er() * 2.6;
          const p = paint(new THREE.BoxGeometry(0.46, 0.46, 0.46), hex);
          p.translate(bx + Math.sin(a * 1.7) * rad * 0.55, y + Math.sin(a) * rad * 0.85, bz + Math.cos(a) * rad);
          glowParts.push(p);
        }
      }
    }
  } else if (type === 'desert') {
    const rng = makeRng(mixSeed(chunkIndex + 37, CURVE_SEED));
    const span = () => startS + 2 + rng() * (CHUNK_LEN - 4);
    for (let i = 0; i < 9; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 7 + rng() * 28;
      const x = wx(s, side, off);
      const z = zOf(s);
      const by = desertH(s, off, side);
      const h = 2.0 + rng() * 2.0;
      const trunk = paint(new THREE.CylinderGeometry(0.24, 0.3, h, 6), rng() < 0.5 ? 0x4f8f52 : 0x58995a);
      trunk.translate(x, by + h / 2 - 0.05, z);
      parts.push(trunk);
      if (rng() < 0.65) {
        const dir = rng() < 0.5 ? -1 : 1;
        const ay = by + h * (0.45 + rng() * 0.2);
        const armH = paint(new THREE.CylinderGeometry(0.15, 0.17, 0.85, 5), 0x4f8f52);
        armH.rotateZ(Math.PI / 2);
        armH.translate(x + dir * 0.5, ay, z);
        parts.push(armH);
        const armV = paint(new THREE.CylinderGeometry(0.15, 0.17, 1.0, 5), 0x4f8f52);
        armV.translate(x + dir * 0.86, ay + 0.42, z);
        parts.push(armV);
      }
      colliders.push({ kind: 'circle', s, off: side * off, r: 0.5 });
    }
    if (rng() < 0.42) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = startS + CHUNK_LEN * (0.3 + rng() * 0.4);
      const off = 20 + rng() * 10;
      const ox = wx(s, side, off);
      const oz = zOf(s);
      const by = desertH(s, off, side);
      const patch = paint(new THREE.CylinderGeometry(6.5, 7.2, 0.3, 10), 0x6fae55);
      patch.translate(ox, by + 0.2, oz);
      parts.push(patch);
      const pool = paint(new THREE.CylinderGeometry(2.7, 2.7, 0.12, 10), 0x2f9bd6);
      pool.translate(ox + 0.6, by + 0.42, oz);
      parts.push(pool);
      for (let i = 0; i < 4; i++) {
        addPalm(parts, ox + (i - 1.5) * 2.4, by + 0.3, oz + (i % 2 ? 1.6 : -1.6), 0.85 + rng() * 0.4, rng);
      }
    }
    for (let i = 0; i < 3; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 9 + rng() * 22;
      addPalm(parts, wx(s, side, off), desertH(s, off, side), zOf(s), 0.85 + rng() * 0.4, rng);
    }
    for (let i = 0; i < 5; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 6.5 + rng() * 18;
      const sc = 0.7 + rng() * 0.9;
      const hex = rng() < 0.5 ? 0xb98450 : 0xa87848;
      addRock(parts, wx(s, side, off), desertH(s, off, side), zOf(s), sc, hex, rng);
      colliders.push({ kind: 'circle', s, off: side * off, r: sc * 0.95 });
    }
    // 沙中遗迹：两根残柱 + 倒伏横梁
    if (rng() < 0.4) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = startS + 6 + rng() * 12;
      const off = 12 + rng() * 10;
      const rx = wx(s, side, off);
      const rz = zOf(s);
      const by = desertH(s, off, side);
      for (let i = 0; i < 2; i++) {
        const hp = 3.6 + rng() * 1.8;
        addBox(parts, 0.85, hp, 0.85, rx + i * 2.4, by + hp / 2 - 0.1, rz + (rng() - 0.5) * 0.6, i ? 0xcaa87a : 0xd2b384);
      }
      addBox(parts, 0.7, 0.7, 3.0, rx + 1.2, by + 0.3, rz + 2.4, 0xc29e70);
    }
    // 绿洲拱门地标：沙漠第 8 块
    if (sec.offset === 8) {
      addDesertGateLandmark(parts, glowParts, startS);
      const s = startS + 12.5;
      colliders.push({ kind: 'circle', s, off: -8.8, r: 1.1 });
      colliders.push({ kind: 'circle', s, off: 8.8, r: 1.1 });
      landmarks.push({ type: 'desert-gate', s });
    }
    // 沿途偶遇：绿洲水鸟（纯装饰，无碰撞）
    if (ENCOUNTER === 'oasisBirds' && sec.offset === 5) {
      const er = makeRng(mixSeed(chunkIndex + 97, CURVE_SEED));
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        const off = 16 + i * 2.6 + er() * 2;
        const s = startS + 8 + i * 3.4 + er() * 1.5;
        const bx = wx(s, side, off);
        const by = desertH(s, off, side) + 9 + er() * 3.5;
        const bz = zOf(s);
        addBox(glowParts, 0.5, 0.28, 1.5, bx, by, bz, 0xffffff);
        for (const dir of [-1, 1]) {
          const wing = paint(new THREE.BoxGeometry(2.1, 0.12, 0.62), 0xf2f6fa);
          wing.translate(dir * 1.05, 0, 0);
          wing.rotateZ(dir * 0.42);
          wing.translate(bx, by + 0.05, bz);
          glowParts.push(wing);
        }
      }
    }
  } else if (type === 'mountain') {
    const rng = makeRng(mixSeed(chunkIndex + 53, CURVE_SEED));
    const span = () => startS + 2 + rng() * (CHUNK_LEN - 4);
    let placed = 0;
    for (let i = 0; i < 16 && placed < 11; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 9 + rng() * 36;
      const by = mountainH(s, off, side);
      if (by > 24) continue;
      addPine(parts, wx(s, side, off), by - 0.1, zOf(s), 0.8 + rng() * 0.7, rng);
      placed++;
    }
    for (let i = 0; i < 5; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = span();
      const off = 6.5 + rng() * 12;
      const sc = 0.8 + rng() * 0.9;
      const hex = rng() < 0.5 ? 0x8a94a0 : 0x7a848f;
      addRock(parts, wx(s, side, off), mountainH(s, off, side), zOf(s), sc, hex, rng);
      colliders.push({ kind: 'circle', s, off: side * off, r: sc * 0.95 });
    }
    // 半山腰小木屋
    if (rng() < 0.42) {
      const side = rng() < 0.5 ? -1 : 1;
      const s = startS + 4 + rng() * (CHUNK_LEN - 8);
      const off = 10 + rng() * 8;
      const by = mountainH(s, off, side);
      if (by < 12) {
        const x = wx(s, side, off);
        const z = zOf(s);
        addBox(parts, 3.4, 2.1, 3.8, x, by + 1.0, z, 0x8a6a4a);
        const roof = paint(new THREE.ConeGeometry(2.9, 1.5, 4), 0x7a3f2e);
        at(roof, x, by + 2.75, z, Math.PI / 4, [0.85, 1, 1.05]);
        parts.push(roof);
        addBox(parts, 0.42, 0.9, 0.42, x + 0.9, by + 2.6, z + 0.8, 0x6e6459);
      }
    }
    // 雪山主峰与旗云：山脉第 8 块
    if (sec.offset === 8) {
      addMountainPeakLandmark(parts, startS);
      landmarks.push({ type: 'mountain-peak', s: startS + 12.5 });
    }
    // 沿途偶遇：雪人（纯装饰，无碰撞）
    if (ENCOUNTER === 'snowman' && sec.offset === 5) {
      const side = 1;
      const off = 11;
      const s = startS + 11;
      const bx = wx(s, side, off);
      const bz = zOf(s);
      const by = mountainH(s, off, side);
      const ball = (r, y, hex) => {
        const g = paint(new THREE.IcosahedronGeometry(r, 1), hex);
        g.scale(1, 0.92, 1);
        g.translate(bx, y, bz);
        parts.push(g);
      };
      ball(1.5, by + 1.3, 0xf4f8fc);
      ball(1.05, by + 3.35, 0xf7fbff);
      ball(0.72, by + 4.85, 0xffffff);
      const nose = paint(new THREE.ConeGeometry(0.16, 0.7, 6), 0xf08a3c);
      nose.rotateX(Math.PI / 2);
      nose.translate(bx, by + 4.9, bz + 0.95);
      parts.push(nose);
      addBox(parts, 0.14, 0.14, 0.1, bx - 0.24, by + 5.08, bz + 0.62, 0x1b232e);
      addBox(parts, 0.14, 0.14, 0.1, bx + 0.24, by + 5.08, bz + 0.62, 0x1b232e);
      const scarf = paint(new THREE.CylinderGeometry(0.66, 0.72, 0.28, 10), 0xd9463f);
      scarf.translate(bx, by + 4.28, bz);
      parts.push(scarf);
      addBox(parts, 0.34, 0.9, 0.16, bx + 0.52, by + 3.85, bz + 0.52, 0xd9463f, 0.3);
      const brim = paint(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 10), 0x2b303a);
      brim.translate(bx, by + 5.5, bz);
      parts.push(brim);
      const top = paint(new THREE.CylinderGeometry(0.46, 0.5, 0.62, 10), 0x2b303a);
      top.translate(bx, by + 5.85, bz);
      parts.push(top);
    }
  } else if (type === 'tunnel') {
    parts.push(makeArch(startS, CHUNK_LEN, SEG, 6.4));
    for (let zl = -2.5; zl >= -CHUNK_LEN + 1; zl -= 10) {
      const s = startS - zl;
      const lamp = paint(new THREE.BoxGeometry(2.3, 0.1, 0.7), 0xffc36b);
      lamp.translate(centerX(s), 5.0, zl);
      glowParts.push(lamp);
    }
    // 出入口门框：第一块入口、最后一块出口
    const frameAt = (s, z) => {
      const cx = centerX(s);
      addBox(parts, 1.7, 9.5, 1.7, cx - ROAD_HALF - 1.9, 4.75, z, 0x5b616b);
      addBox(parts, 1.7, 9.5, 1.7, cx + ROAD_HALF + 1.9, 4.75, z, 0x5b616b);
      addBox(parts, 2 * ROAD_HALF + 5.5, 1.5, 1.7, cx, 8.9, z, 0x525862);
    };
    if (sec.offset === 0) frameAt(startS, 0);
    if (sec.offset === 2) frameAt(startS + CHUNK_LEN, -CHUNK_LEN);
    // 隧道光门：每段隧道中间块，两侧与顶部发光条
    if (sec.offset === 1) {
      addTunnelLightGate(glowParts, startS);
      landmarks.push({ type: 'tunnel-gate', s: startS + 12.5 });
    }
    // 沿途偶遇：隧道彩虹拱（出口块内，发光体，无碰撞；半径适配隧道内壁）
    if (ENCOUNTER === 'exitRainbow' && sec.offset === 2 && chunkIndex % LOOP_CHUNKS === 17) {
      const sR = startS + 10;
      const cx = centerX(sR);
      const cz = zOf(sR);
      const colors = [0xff6b6b, 0xffb14d, 0xffe36b, 0x7be07b, 0x6bc7ff, 0xb08cff];
      const steps = 7;
      colors.forEach((hex, ci) => {
        const rad = 4.9 - ci * 0.62;
        const len = (rad * Math.PI) / steps + 0.3;
        for (let i = 0; i < steps; i++) {
          const a = (Math.PI * (i + 0.5)) / steps;
          const seg = paint(new THREE.BoxGeometry(len, 0.62, 0.34), hex);
          seg.rotateZ(a + Math.PI / 2);
          seg.translate(cx + Math.cos(a) * rad, 0.35 + Math.sin(a) * rad, cz);
          glowParts.push(seg);
        }
      });
    }
  }

  // 每 500m 一块数字路牌：放在整数里程前一块内（如 497.5m），面向来车
  const nextMilestone = Math.ceil((startS + 1) / 500) * 500;
  const signS = nextMilestone - 2.5;
  if (nextMilestone > 0 && nextMilestone <= 5000 && signS >= startS + 1.5 && signS <= startS + CHUNK_LEN - 1.5) {
    addMilestoneSign(parts, signS, nextMilestone, type, startS);
    const signSide = (Math.round(nextMilestone / 500) % 2 === 0) ? -1 : 1;
    colliders.push({ kind: 'circle', s: signS, off: signSide * 8.0, r: 0.45 });
    milestones.push({ meters: nextMilestone, s: signS, side: signSide });
  }

  return {
    solid: mergeList(parts),
    glow: mergeList(glowParts),
    colliders,
    soft,
    landmarks,
    milestones,
  };
}

// ---------- 天空 shader 与云贴图 ----------
export const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 32.0) * 0.22 + pow(s, 500.0) * 0.8);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function makeCloudTexture(seed) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  // 中间高、两侧矮的一排云团，底部削平
  for (let i = 0; i < 20; i++) {
    const px = 30 + rng() * 196;
    const center = 1 - Math.abs(px - 128) / 128;
    const r = 15 + rng() * 16 + center * 14;
    const py = 92 - r * 0.5 - center * (10 + rng() * 18);
    const g = ctx.createRadialGradient(px, py - r * 0.22, r * 0.1, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.66, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.86, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'destination-out';
  const flat = ctx.createLinearGradient(0, 96, 0, 122);
  flat.addColorStop(0, 'rgba(0,0,0,0)');
  flat.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = flat;
  ctx.fillRect(0, 96, 256, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
