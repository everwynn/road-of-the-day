import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CHUNK_LEN, CHUNK_COUNT, ROAD_HALF, PALETTES, sectionAt, centerX,
  roadSlope, roadCurvature, groundHeight, tunnelSpanAt,
  buildChunkGeometry, makeCloudTexture, SKY_VERT, SKY_FRAG, setWorldSeed, rearChunkStarts,
} from './world.js';
import { createAudio } from './audio.js';
import {
  GOAL_DISTANCE, STAMP_ORDER, STAMP_INFO, parseRouteParams, randomSeed,
  todayUTC8, buildChallengeUrl, formatDistance, formatDuration,
} from './route.js';
import {
  loadProfile, saveProfile, recordRun, getTodayStatus, computeStars, computeBadges,
} from './profile.js';
import {
  LANDMARKS, ACHIEVEMENTS, PAINTS, CAR_COLORS, ALL_PAINT_IDS, unlockAchievements, hasAchievement, getPaint, paintState, stampCount,
} from './collect.js';
import { buildShareText, postcardFilename, renderPostcard } from './postcard.js';
import { resolveLang, translate } from './i18n.js';
import { modifiersFor, encounterFor } from './modifier.js';
import {
  PHOTO_STYLE_IDS, DEFAULT_PHOTO_STYLE, getPhotoStyle, createPhotoView, nudgePhotoView,
  photoViewFromDrag, photoViewFromWheel, orbitPhotoView, constrainPhotoCamera, photoShotFilename, applyPhotoStyle,
} from './photo.js';
import {
  LOW_SPEC, resolveLowSpec, pixelRatioFor, scaledCount, shouldAutoEnableLowSpec,
} from './quality.js';
import {
  FLAKE_SHAPES, createDefaultFlakeSkin, drawFlakeShape, normalizeFlakeSkin, resolveWeatherFx, flakeParticlePlan,
} from './flakes.js';
import {
  CAR_SKIN_QUALITY, CAR_SKIN_SIZE, normalizeCarSkin, carSkinTextureOptions, hasCarSkin,
} from './car-skin.js';
import {
  CAR_MODELS, getCarModel, normalizeCarModel, worldFaceUVs, groupCarParts,
} from './cars.js';
import {
  LIGHT_TUNING, headlightsOn, headlightSpec, poolHalfWidth, poolRowDistances, poolAlpha, spotIntensity,
  beamVolumeSpec, beamVolumeAlpha, beamVolumeShown,
} from './headlights.js';
import {
  BRAKE_TUNING, brakeLampSpec, brakeDemand, nextBrakeFade, tailBrakeColor, brakeLampColor,
} from './rearlights.js';
import {
  EXHAUST_TUNING, exhaustTips, exhaustIntensity, exhaustSpawnInterval,
} from './exhaust.js';
import { driverViewSpec, cockpitParts } from './driveview.js';
import { ATTRACT_TUNING, attractStep } from './attract.js';

const audio = createAudio();

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// ---------- DOM ----------
const canvas = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');
const randomBtn = document.getElementById('randomBtn');
const openCollectionBtn = document.getElementById('openCollectionBtn');
const openGarageBtn = document.getElementById('openGarageBtn');
const overlayEyebrow = document.getElementById('overlayEyebrow');
const overlayLead = document.getElementById('overlayLead');
const dailyDateEl = document.getElementById('dailyDate');
const dailyGoalEl = document.getElementById('dailyGoal');
const dailyStreakEl = document.getElementById('dailyStreak');
const dailyBestEl = document.getElementById('dailyBest');
const dailyStampsEl = document.getElementById('dailyStamps');
const overlayModifierEl = document.getElementById('overlayModifier');
const biomeNameEl = document.getElementById('biomeName');
const distTextEl = document.getElementById('distText');
const speedTextEl = document.getElementById('speedText');
const touchMuteBtn = document.getElementById('tMute');
const touchPauseBtn = document.getElementById('tPause');
const tripLabelEl = document.getElementById('tripLabel');
const tripStampsEl = document.getElementById('tripStamps');
const tripFillEl = document.getElementById('tripFill');
const tripProgressEl = document.getElementById('tripProgress');
const tripTimeEl = document.getElementById('tripTime');
const pausedInfoEl = document.getElementById('pausedInfo');
const toastEl = document.getElementById('toast');
const guideModal = document.getElementById('guide');
const guideStepEl = document.getElementById('guideStep');
const guideTitleEl = document.getElementById('guideTitle');
const guideTextEl = document.getElementById('guideText');
const guideDotsEl = document.getElementById('guideDots');
const guideSkipBtn = document.getElementById('guideSkip');
const guideNextBtn = document.getElementById('guideNext');
const resultModal = document.getElementById('result');
const resultEyebrowEl = document.getElementById('resultEyebrow');
const resultTitleEl = document.getElementById('resultTitle');
const resultDateEl = document.getElementById('resultDate');
const resultStarsEl = document.getElementById('resultStars');
const resDistanceEl = document.getElementById('resDistance');
const resTimeEl = document.getElementById('resTime');
const resSpeedEl = document.getElementById('resSpeed');
const resHitsEl = document.getElementById('resHits');
const resOffroadEl = document.getElementById('resOffroad');
const resStampsEl = document.getElementById('resStamps');
const resBadgesEl = document.getElementById('resBadges');
const resNewAchEl = document.getElementById('resNewAch');
const resBadgeHintEl = document.getElementById('resBadgeHint');
const resultModifierEl = document.getElementById('resultModifier');
const postcardPreview = document.getElementById('postcardPreview');
const savePostcardBtn = document.getElementById('savePostcardBtn');
const copyLinkBtn = document.getElementById('copyLinkBtn');
const shareBtn = document.getElementById('shareBtn');
const retryBtn = document.getElementById('retryBtn');
const newRoadBtn = document.getElementById('newRoadBtn');
const roamBtn = document.getElementById('roamBtn');
const resultCollectionBtn = document.getElementById('resultCollectionBtn');
const resultGarageBtn = document.getElementById('resultGarageBtn');
const resultHintEl = document.getElementById('resultHint');
const langBtn = document.getElementById('langBtn');
const touchUpBtn = document.getElementById('tUp');
const touchDownBtn = document.getElementById('tDown');
const touchCamBtn = document.getElementById('tCam');
const touchRadioBtn = document.getElementById('tRadio');
const touchHudBtn = document.getElementById('tHud');
const touchPhotoBtn = document.getElementById('tPhoto');
const wpExitBtn = document.getElementById('wpExit');
const photoBarEl = document.getElementById('photoBar');
const photoStylesEl = document.getElementById('photoStyles');
const photoPostcardBtn = document.getElementById('photoPostcardBtn');
const photoShotBtn = document.getElementById('photoShotBtn');
const photoExitBtn = document.getElementById('photoExitBtn');
const photoHintEl = document.getElementById('photoHint');
const collectionModal = document.getElementById('collection');
const collectionBodyEl = document.getElementById('collectionBody');
const collectionCloseBtn = document.getElementById('collectionClose');
const garageModal = document.getElementById('garage');
const garageBodyEl = document.getElementById('garageBody');
const garageCloseBtn = document.getElementById('garageClose');
const openSettingsBtn = document.getElementById('openSettingsBtn');
const resultSettingsBtn = document.getElementById('resultSettingsBtn');
const settingsModal = document.getElementById('settings');
const settingsBodyEl = document.getElementById('settingsBody');
const settingsCloseBtn = document.getElementById('settingsClose');

// ---------- 路线 / 档案（P0：每日同路、本地记录） ----------
const initialRoute = parseRouteParams(window.location.search, Date.now());
const storage = getStorage();
let profile = loadProfile(storage);
let lang = resolveLang(profile.settings.lang, typeof navigator !== 'undefined' ? navigator.language : 'zh');
const T = (key, params) => translate(lang, key, params);

// ---------- 低配模式（P1 B7）：手动开关优先，否则按设备信号自动判断 ----------
function readDeviceEnv() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const conn = nav.connection || {};
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    saveData: conn.saveData === true,
  };
}
let lowSpecEnabled = resolveLowSpec(profile.lowSpec, readDeviceEnv());

// ---------- 渲染器 / 场景 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
const fog = new THREE.Fog(0xc6e7f8, 60, 330);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1500);
const lookTarget = new THREE.Vector3();
const driveEye = new THREE.Vector3();

function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(pixelRatioFor(lowSpecEnabled, window.devicePixelRatio || 1, w));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
applySize();
window.addEventListener('resize', applySize);

// ---------- 光照 ----------
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7fa257, 0.95);
const sunLight = new THREE.DirectionalLight(0xfff2cf, 1.25);
sunLight.position.set(55, 110, -70);
scene.add(hemi, sunLight, sunLight.target);

// ---------- 天空穹顶 ----------
const skyUniforms = {
  topColor: { value: PALETTES.meadow.top.clone() },
  horizonColor: { value: PALETTES.meadow.horizon.clone() },
  sunColor: { value: PALETTES.meadow.sun.clone() },
  sunDir: { value: new THREE.Vector3(0.42, 0.4, -0.82).normalize() },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(900, 24, 14),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
  }),
);
sky.frustumCulled = false;
scene.add(sky);

// ---------- 云 ----------
const cloudMats = [makeCloudTexture(3), makeCloudTexture(17)].map((map) => new THREE.SpriteMaterial({
  map, transparent: true, depthWrite: false, opacity: 0.95, fog: true, color: 0xffffff,
}));
const clouds = [];
for (let i = 0; i < 24; i++) {
  const sp = new THREE.Sprite(cloudMats[i % 2]);
  const sx = 60 + Math.random() * 70;
  sp.scale.set(sx, sx * 0.5, 1);
  sp.position.set((Math.random() * 2 - 1) * 280, 46 + Math.random() * 70, -10 - Math.random() * 560);
  scene.add(sp);
  clouds.push(sp);
}

// ---------- 路段块 ----------
const matSolid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

const state = {
  started: false, paused: false, camMode: profile.settings.cameraMode === 1 ? 1 : 0,
  dist: 0, speed: 24, lane: 0, steer: 0, vLat: 0, wheelSpin: 0,
  offroad: false, offroadClass: false, curv: 0,
  hits: 0, hitCooldown: 0, hitTimer: 0, hitPower: 0,
  frontBlocked: false, softHit: false, crashShown: false, softHits: 0,
  time: 0, fps: 60, hudTimer: 0, biomeType: 'meadow',
  // 每日词缀（由 seed 确定性派生）
  weather: 'clear', wind: 'calm', accelMul: 1, encounter: 'cropCircle',
  // P0：今日一程 / 结算 / 本地记录
  mode: initialRoute.shared ? 'challenge' : 'daily', // daily | challenge | freeroam
  routeDate: initialRoute.date,
  seed: initialRoute.seed,
  goal: GOAL_DISTANCE,
  runTime: 0,
  offroadTime: 0,
  maxSpeed: 24,
  runStamps: [],
  milestonesPassed: 0,
  finished: false,
  finishing: false,
  resultOpen: false,
  guideOpen: false,
  collectionOpen: false,
  garageOpen: false,
  settingsOpen: false,
  // P1 B6：拍照模式（暂停车辆与计时，环视/缩放/高度 + 风格与导出）
  photoMode: false,
  photoStyle: DEFAULT_PHOTO_STYLE,
  photoView: createPhotoView(),
  // P1 B7：低配模式自动检测采样
  lowFpsStreak: 0,
  lowSpecAutoNotified: false,
  result: null,
};

// ---------- 每日词缀：天气色调叠加（隧道内保持原样，不混天气） ----------
const WEATHER_TINTS = {
  dusk: { top: 0x2c3f7a, horizon: 0xf0a468, fog: 0xe6a274, sun: 0xffb066, hemiSky: 0xffc79b, hemiGround: 0x5c5148, cloud: 0xffc9a3, k: 0.5, hemiMul: 0.82, dirMul: 0.85 },
  mist: { top: 0x8ea4b8, horizon: 0xd6dde3, fog: 0xccd6dd, sun: 0xdde6ec, hemiSky: 0xdbe5ec, hemiGround: 0x89938f, cloud: 0xe4eaee, k: 0.55, fogNear: 26, fogFar: 165, hemiMul: 0.95, dirMul: 0.75 },
  rain: { top: 0x1f2c40, horizon: 0x4c5f74, fog: 0x47586b, sun: 0x8aa2b8, hemiSky: 0x8797ab, hemiGround: 0x414a54, cloud: 0x5a6b7d, k: 0.64, fogNear: 22, fogFar: 150, hemiMul: 0.78, dirMul: 0.55 },
  snow: { top: 0x8aa3c0, horizon: 0xe4ecf4, fog: 0xdce6f0, sun: 0xedf3fa, hemiSky: 0xe3ecf5, hemiGround: 0x8c98a8, cloud: 0xf2f6fa, k: 0.62, fogNear: 32, fogFar: 195, hemiMul: 0.95, dirMul: 0.85 },
};
const WEATHER_TARGETS = {};
for (const [key, base] of Object.entries(PALETTES)) {
  WEATHER_TARGETS[key] = { clear: base };
  for (const w of ['dusk', 'mist', 'rain', 'snow']) {
    if (key === 'tunnel') {
      WEATHER_TARGETS[key][w] = base;
      continue;
    }
    const t = WEATHER_TINTS[w];
    const mix = (from, to) => from.clone().lerp(new THREE.Color(to), t.k);
    WEATHER_TARGETS[key][w] = {
      top: mix(base.top, t.top), horizon: mix(base.horizon, t.horizon), fog: mix(base.fog, t.fog),
      sun: mix(base.sun, t.sun), hemiSky: mix(base.hemiSky, t.hemiSky), hemiGround: mix(base.hemiGround, t.hemiGround),
      cloud: mix(base.cloud, t.cloud),
      fogNear: Math.min(base.fogNear, t.fogNear ?? base.fogNear),
      fogFar: Math.min(base.fogFar, t.fogFar ?? base.fogFar),
      hemiInt: base.hemiInt * t.hemiMul,
      dirInt: base.dirInt * t.dirMul,
      name: base.name,
    };
  }
}
const weatherTarget = (type) => WEATHER_TARGETS[type][state.weather] || PALETTES[type];

// 横向动力学与出界参数
const EDGE = 3.35; // 车中心越过此值算驶出路面
const STEER_ACC = 22; // 玩家转向横向加速度（m/s²）
const LAT_DAMP = 3; // 横向阻尼（松手后自然衰减）
const LAT_DAMP_OFF = 5; // 驶出路面后路肩阻力更强
const CENTRIFUGAL = 0.3; // 弯道离心力系数（与速度平方、曲率成正比）
const CAR_HW = 1.12; // 碰撞用车身半宽（含车轮外沿，m）
const CAR_HL = 2.15; // 碰撞用车身半长（m）

function rebuildChunk(chunk, startS) {
  chunk.startS = startS;
  const { solid, glow, colliders, soft } = buildChunkGeometry(startS);
  chunk.colliders = colliders || [];
  chunk.soft = soft || [];
  chunk.mesh.geometry.dispose();
  chunk.mesh.geometry = solid || new THREE.BufferGeometry();
  chunk.glow.geometry.dispose();
  chunk.glow.geometry = glow || new THREE.BufferGeometry();
  chunk.glow.visible = !!glow;
  chunk.group.position.z = -(startS - state.dist);
}

// 路线种子必须在首次生成路段块之前注入，保证同 seed 布局一致
setWorldSeed(state.seed);

const chunks = [];
for (let i = 0; i < CHUNK_COUNT; i++) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), matSolid);
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), matGlow);
  glow.visible = false;
  group.add(mesh, glow);
  scene.add(group);
  const chunk = { startS: 0, group, mesh, glow, colliders: [], soft: [] };
  rebuildChunk(chunk, (i - 1) * CHUNK_LEN);
  chunks.push(chunk);
}

// 拍照模式后方背景区块池：正常行驶隐藏；进入拍照时在最早保留块之前连续补 350m，退出释放
const photoChunks = [];
let photoChunkQueue = [];
function ensurePhotoChunkPool() {
  if (photoChunks.length) return;
  for (let i = 0; i < CHUNK_COUNT; i++) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), matSolid);
    const glow = new THREE.Mesh(new THREE.BufferGeometry(), matGlow);
    glow.visible = false;
    group.add(mesh, glow);
    group.visible = false;
    scene.add(group);
    photoChunks.push({ startS: 0, group, mesh, glow, colliders: [], soft: [] });
  }
}
function releasePhotoChunk(c) {
  c.group.visible = false;
  c.mesh.geometry.dispose();
  c.mesh.geometry = new THREE.BufferGeometry();
  c.glow.geometry.dispose();
  c.glow.geometry = new THREE.BufferGeometry();
  c.glow.visible = false;
  c.colliders = [];
  c.soft = [];
}
function buildPhotoBackdrop() {
  ensurePhotoChunkPool();
  let minStart = Infinity;
  for (const c of chunks) if (c.startS < minStart) minStart = c.startS;
  if (!Number.isFinite(minStart)) minStart = 0;
  const starts = rearChunkStarts(minStart, photoChunks.length, CHUNK_LEN);
  photoChunkQueue = [];
  for (let i = 0; i < photoChunks.length; i++) {
    releasePhotoChunk(photoChunks[i]);
    if (starts[i] != null) photoChunkQueue.push({ chunk: photoChunks[i], startS: starts[i] });
  }
  // 由近到远：先同步建车后最近 2 块，其余在拍照循环里每帧补 1 块
  photoChunkQueue.reverse();
  stepPhotoBackdrop();
  stepPhotoBackdrop();
}
function stepPhotoBackdrop() {
  const item = photoChunkQueue.shift();
  if (!item) return false;
  rebuildChunk(item.chunk, item.startS);
  item.chunk.group.visible = true;
  return true;
}
function clearPhotoBackdrop() {
  photoChunkQueue = [];
  for (const c of photoChunks) releasePhotoChunk(c);
}

// ---------- 终点拱门（今日一程 / 同路挑战抵达时可见） ----------
const FINISH_GATE_AHEAD = 10; // 终点门放在目标里程前方 10m，结算截图里清晰可见
function makeFinishBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#182741');
  grad.addColorStop(1, '#0c1421');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 46px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
  ctx.fillText(T('finish.bannerTitle'), 256, 52);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
  ctx.fillText(T('finish.bannerSub'), 256, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const finishGate = new THREE.Group();
let finishBannerMat = null;
{
  const gateMetal = new THREE.MeshLambertMaterial({ color: 0x1d2838 });
  const gateGlow = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9, 1.1), gateMetal);
    pillar.position.set(side * 8.4, 4.5, 0);
    finishGate.add(pillar);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.4, 0.2), gateGlow);
    stripe.position.set(side * 7.8, 4.4, 0.56);
    finishGate.add(stripe);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(17.9, 1.1, 1.2), gateMetal);
  beam.position.set(0, 8.75, 0);
  finishGate.add(beam);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 2.9),
    (finishBannerMat = new THREE.MeshBasicMaterial({ map: makeFinishBannerTexture(), side: THREE.DoubleSide })),
  );
  banner.position.set(0, 7.95, 0.65);
  finishGate.add(banner);
}
finishGate.visible = false;
scene.add(finishGate);

function refreshFinishBanner() {
  if (!finishBannerMat) return;
  const old = finishBannerMat.map;
  finishBannerMat.map = makeFinishBannerTexture();
  finishBannerMat.needsUpdate = true;
  if (old) old.dispose();
}

function updateFinishGate() {
  if (state.goal == null || !state.started || state.guideOpen) {
    finishGate.visible = false;
    return;
  }
  const s = state.goal + FINISH_GATE_AHEAD;
  const rel = s - state.dist;
  const show = rel > -25 && rel < 185;
  finishGate.visible = show;
  if (!show) return;
  finishGate.position.set(centerX(s), 0, -rel);
  finishGate.rotation.y = -Math.atan(roadSlope(s));
}

// ---------- 小车 ----------
const car = new THREE.Group();
const carShadow = new THREE.Mesh(
  new THREE.CircleGeometry(1, 18),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
);
carShadow.rotation.x = -Math.PI / 2;
carShadow.position.y = 0.05;
carShadow.scale.set(1.5, 2.9, 1);
car.add(carShadow);

// 车体材质引用（B3：涂装切换时直接更新颜色，纯外观）
const paintMats = {
  body: new THREE.MeshLambertMaterial({ color: 0xe25a3d }),
  roof: new THREE.MeshLambertMaterial({ color: 0xf6efe0 }),
  cabin: new THREE.MeshLambertMaterial({ color: 0x2b3d52 }),
  wheel: new THREE.MeshLambertMaterial({ color: 0x1d1f24 }),
  tail: new THREE.MeshBasicMaterial({ color: 0xff4a3a }),
  head: new THREE.MeshBasicMaterial({ color: 0xfff0c0 }),
  rack: new THREE.MeshLambertMaterial({ color: 0x8a8f98 }),
  trim: new THREE.MeshLambertMaterial({ color: 0x30343c }),
  rim: new THREE.MeshLambertMaterial({ color: 0xc7ced8 }),
  plate: new THREE.MeshLambertMaterial({ color: 0xe8edf2 }),
  exhaust: new THREE.MeshLambertMaterial({ color: 0xc9ced6 }),
  exhaustDark: new THREE.MeshLambertMaterial({ color: 0x1a1c1f }),
  brake: new THREE.MeshBasicMaterial({ color: BRAKE_TUNING.lampOffColor }),
};
// 内置车型：按部件表动态构建车体（纯外观，不改碰撞盒与车速）
const carModelRoot = new THREE.Group();
const carRack = new THREE.Group();
// 车灯骨架独立挂在 scene 上：车头视角隐藏车身时，聚光灯仍能照亮前路
const carLights = new THREE.Group();
// 主驾引擎盖视角座舱组（引擎盖/仪表台/雨刷/A 柱）：仅第一人称显示，与车身同姿态
const carCockpit = new THREE.Group();
carCockpit.visible = false;
let cockpitSpec = null;
let brakeLamps = [];
let wheels = [];
car.add(carModelRoot, carRack);
scene.add(car, carLights, carCockpit);

// ---------- 车灯：真实聚光灯 ×2 + 沿路渐隐光池 ----------
const BEAM_Y = 0.08;
let activeLightSpec = null;
let spotLights = [];
let beamVolumes = [];
let beamFade = 0;
// 刹车灯状态：主尾灯基准色（由涂装决定，刹车时叠加增亮）与平滑亮灭系数
let tailBaseColor = 0xff4a3a;
let brakeFade = 0;
let braking = false;

// 光池贴图：白色 + alpha 遮罩，形状由 poolAlpha 决定（近亮远暗、边缘羽化、双灯热区）
function makeBeamTexture() {
  const W = 96;
  const H = 192;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;
  for (let py = 0; py < H; py++) {
    const u = 1 - py / (H - 1);
    for (let px = 0; px < W; px++) {
      const v = px / (W - 1);
      const o = (py * W + px) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(poolAlpha(u, v) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function makeBeamPoolGeometry(rows) {
  const count = rows + 1;
  const pos = new Float32Array(count * 2 * 3);
  const uv = new Float32Array(count * 2 * 2);
  const index = [];
  for (let i = 0; i < count; i++) {
    const u = i / rows;
    uv[(i * 2) * 2] = 0;
    uv[(i * 2) * 2 + 1] = u;
    uv[(i * 2 + 1) * 2] = 1;
    uv[(i * 2 + 1) * 2 + 1] = u;
    if (i < rows) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      index.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

const beamPool = new THREE.Mesh(
  makeBeamPoolGeometry(LIGHT_TUNING.rows),
  new THREE.MeshBasicMaterial({
    map: makeBeamTexture(),
    color: LIGHT_TUNING.poolColor,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
);
beamPool.frustumCulled = false;
beamPool.renderOrder = 2;
beamPool.visible = false;
scene.add(beamPool);

// 体积光束：两盏大灯各一支加色渐隐光锥，把灯源与近端地面光池在暗场里连起来
function makeBeamVolumeTexture() {
  const W = 8;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;
  for (let py = 0; py < H; py++) {
    // 画布顶部对应 uv v=1（灯口，t=0），底部对应远端（t=1）
    const a = Math.round(beamVolumeAlpha(py / (H - 1)) * 255);
    for (let px = 0; px < W; px++) {
      const o = (py * W + px) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

const beamVolumeMat = new THREE.MeshBasicMaterial({
  map: makeBeamVolumeTexture(),
  color: LIGHT_TUNING.poolColor,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  fog: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});

// 锥尖在灯口、沿 -Z 张开的渐变光锥；uv 纵向重写为 v=1 灯口 → v=0 远端
function makeBeamVolumeGeometry(vol) {
  const geo = new THREE.CylinderGeometry(vol.startRadius, vol.endRadius, vol.length, 12, 4, true);
  geo.translate(0, -vol.length / 2, 0);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, -pos.getY(i) / vol.length));
    uv.setY(i, 1 - t);
  }
  geo.rotateX(Math.PI / 2);
  return geo;
}

// 按车型灯位重建两盏聚光灯（常驻场景，低配 / 关灯只调强度，避免切换时重编译着色器）
function applyCarLights(def) {
  activeLightSpec = headlightSpec(def);
  spotLights = [];
  beamVolumes = [];
  const vol = beamVolumeSpec(activeLightSpec, false);
  for (const lamp of activeLightSpec.lamps) {
    const spot = new THREE.SpotLight(
      activeLightSpec.color, 0, activeLightSpec.range,
      activeLightSpec.angle, activeLightSpec.penumbra, activeLightSpec.decay,
    );
    spot.position.set(lamp.x, lamp.y, lamp.z);
    spot.target.position.set(lamp.x * 0.6, activeLightSpec.target.y, activeLightSpec.target.z);
    carLights.add(spot, spot.target);
    spotLights.push(spot);
    if (vol) {
      const cone = new THREE.Mesh(makeBeamVolumeGeometry(vol), beamVolumeMat);
      cone.position.set(lamp.x, lamp.y, lamp.z);
      const dir = new THREE.Vector3(
        lamp.x * 0.6 - lamp.x,
        activeLightSpec.target.y - lamp.y,
        activeLightSpec.target.z - lamp.z,
      ).normalize();
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
      cone.frustumCulled = false;
      cone.renderOrder = 3;
      cone.visible = false;
      carLights.add(cone);
      beamVolumes.push(cone);
    }
  }
}

// 沿道路中心线逐行摆放光池顶点：贴合弯道并跟随车道，不产生矩形硬边
function layoutBeamPool() {
  const spec = activeLightSpec;
  if (!spec) return;
  const rows = poolRowDistances(spec);
  const pos = beamPool.geometry.attributes.position;
  const base = state.dist;
  const lane = state.lane;
  for (let i = 0; i < rows.length; i++) {
    const d = rows[i];
    const cx = centerX(base + d) + lane;
    const half = poolHalfWidth(i / (rows.length - 1), spec);
    pos.setXYZ(i * 2, cx - half, BEAM_Y, -d);
    pos.setXYZ(i * 2 + 1, cx + half, BEAM_Y, -d);
  }
  pos.needsUpdate = true;
}

// 每帧车灯：开关条件 + 平滑淡入淡出 + 聚光灯强度 + 光池透明度
function updateHeadlights(dt) {
  const want = headlightsOn(state.weather, state.biomeType) ? 1 : 0;
  beamFade += (want - beamFade) * Math.min(1, dt * LIGHT_TUNING.fadeSpeed);
  if (Math.abs(want - beamFade) < 0.002) beamFade = want;
  const spec = activeLightSpec;
  if (!spec) return;
  const intensity = spotIntensity(spec, beamFade, lowSpecEnabled);
  for (const spot of spotLights) spot.intensity = intensity;
  const show = beamFade > 0.002;
  beamPool.visible = show;
  beamPool.material.opacity = spec.pool.peakAlpha * beamFade;
  if (show) layoutBeamPool();
  // 体积光束只在开灯、非低配且非第一人称时显示（低配只留贴花，第一人称看不到灯头且避免灰雾遮挡）
  const vol = beamVolumeSpec(spec, lowSpecEnabled);
  beamVolumeMat.opacity = vol ? vol.opacity * beamFade : 0;
  const firstPerson = state.camMode === 1 && !state.photoMode;
  const showVolume = show && Boolean(vol) && beamVolumeShown(lowSpecEnabled, firstPerson);
  for (const mesh of beamVolumes) mesh.visible = showVolume;
}

// 刹车灯每帧：踩刹车（↓/S/触屏减速）、正面撞停、撞击瞬间与终点均点亮；松开后平滑回落
function updateBrakes(dt) {
  braking = !state.photoMode && brakeDemand({
    pressing: state.started && !state.finished && !state.paused && !state.guideOpen && !state.resultOpen && keys.down,
    frontBlocked: state.frontBlocked,
    finished: state.finished || state.finishing,
    hitTimer: state.hitTimer,
  });
  brakeFade = nextBrakeFade(brakeFade, braking, dt);
  paintMats.tail.color.setHex(tailBrakeColor(tailBaseColor, brakeFade));
  paintMats.brake.color.setHex(brakeLampColor(brakeFade));
}

// ---------- 尾气：单 Points 粒子池（挂在 car 上，随车体局部坐标向后飘散、上浮渐隐） ----------
const exhaustPos = new Float32Array(EXHAUST_TUNING.maxParticles * 3);
const exhaustSize = new Float32Array(EXHAUST_TUNING.maxParticles);
const exhaustAlpha = new Float32Array(EXHAUST_TUNING.maxParticles);
const exhaustGeo = new THREE.BufferGeometry();
exhaustGeo.setAttribute('position', new THREE.BufferAttribute(exhaustPos, 3));
exhaustGeo.setAttribute('aSize', new THREE.BufferAttribute(exhaustSize, 1));
exhaustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(exhaustAlpha, 1));
exhaustGeo.setDrawRange(0, 0);
// 点精灵：按相机距离换算粒径（透视一致），柔边圆盘 + 逐粒子 alpha，普通混合避免雾团发白发光
const exhaustMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uColor: { value: new THREE.Color(EXHAUST_TUNING.color) },
    uHeight: { value: 720 },
  },
  vertexShader: `
    attribute float aSize;
    attribute float aAlpha;
    uniform float uHeight;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = min(64.0, aSize * projectionMatrix[1][1] * uHeight * 0.5 / max(0.5, -mv.z));
      vAlpha = aAlpha;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5 || vAlpha <= 0.002) discard;
      float soft = smoothstep(0.5, 0.1, d);
      gl_FragColor = vec4(uColor, vAlpha * soft);
    }
  `,
});
const exhaustPoints = new THREE.Points(exhaustGeo, exhaustMat);
exhaustPoints.frustumCulled = false;
exhaustPoints.renderOrder = 2;
exhaustPoints.visible = false;
car.add(exhaustPoints);

let exhaustTipsLocal = [];
let exhaustTimers = [];
let exhaustParticles = [];
const exhaustRandom = (min, max) => min + Math.random() * (max - min);

// 按车型重建尾口列表与计时器（切换车型 / 重开一局时清空已有粒子）
function resetExhaustForModel(def) {
  const tips = exhaustTips(def);
  exhaustTipsLocal = tips.length ? tips : exhaustTips(getCarModel('sedan'));
  exhaustTimers = exhaustTipsLocal.map(() => Math.random() * EXHAUST_TUNING.intervalMax);
  exhaustParticles = [];
  exhaustGeo.setDrawRange(0, 0);
  exhaustPoints.visible = false;
}

// 在尾口处投放一颗尾气粒子：随机抖动位置与速度，初始尺寸/透明度随强度缩放
function spawnExhaustParticle(tip, intensity) {
  if (exhaustParticles.length >= EXHAUST_TUNING.maxParticles) return;
  const T = EXHAUST_TUNING;
  const scale = 0.55 + 0.45 * intensity;
  exhaustParticles.push({
    x: tip.x + (Math.random() - 0.5) * 0.03,
    y: tip.y + (Math.random() - 0.5) * 0.02,
    z: tip.z + 0.015,
    vx: (Math.random() - 0.5) * T.spreadX,
    vy: T.riseSpeed * (0.75 + Math.random() * 0.5),
    vz: exhaustRandom(T.backSpeedMin, T.backSpeedMax),
    age: 0,
    life: exhaustRandom(T.lifeMin, T.lifeMax),
    size: exhaustRandom(T.sizeMin, T.sizeMax) * scale,
    alpha: T.alpha * (0.55 + 0.45 * intensity) * (0.75 + Math.random() * 0.25),
  });
}

// 每帧推进尾气：粒子向后上飘散并渐隐，按强度计算生成间隔在各尾口补充
function updateExhaust(dt) {
  const intensity = exhaustIntensity({
    speed: state.speed,
    accelerating: keys.up,
    weather: state.weather,
    lowSpec: lowSpecEnabled,
  });
  let alive = 0;
  const drag = 1 - Math.min(1, dt * 1.2);
  for (const p of exhaustParticles) {
    p.age += dt;
    if (p.age >= p.life) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vx *= drag;
    exhaustParticles[alive++] = p;
  }
  exhaustParticles.length = alive;

  const interval = exhaustSpawnInterval(intensity);
  if (Number.isFinite(interval)) {
    for (let i = 0; i < exhaustTipsLocal.length; i++) {
      exhaustTimers[i] -= dt;
      let guard = 0;
      while (exhaustTimers[i] <= 0 && exhaustParticles.length < EXHAUST_TUNING.maxParticles && guard < 3) {
        spawnExhaustParticle(exhaustTipsLocal[i], intensity);
        exhaustTimers[i] += interval;
        guard++;
      }
      if (exhaustTimers[i] < 0) exhaustTimers[i] = 0;
    }
  }

  // 写入点缓冲：寿命前段快速扩散，后段渐隐（pow 曲线避免硬消失）
  const count = Math.min(exhaustParticles.length, EXHAUST_TUNING.maxParticles);
  for (let i = 0; i < count; i++) {
    const p = exhaustParticles[i];
    const k = Math.min(1, p.age / p.life);
    exhaustPos[i * 3] = p.x;
    exhaustPos[i * 3 + 1] = p.y;
    exhaustPos[i * 3 + 2] = p.z;
    exhaustSize[i] = p.size * (0.55 + 1.55 * k);
    exhaustAlpha[i] = p.alpha * Math.pow(1 - k, 1.4) * Math.min(1, 0.35 + k * 6);
  }
  exhaustGeo.setDrawRange(0, count);
  if (count > 0) {
    exhaustGeo.attributes.position.needsUpdate = true;
    exhaustGeo.attributes.aSize.needsUpdate = true;
    exhaustGeo.attributes.aAlpha.needsUpdate = true;
  }
}

// 梯形棱柱：底面（y=0）长 bottomD，顶面（y=h）长 topD 且中心偏移 offsetZ；
// 用于座舱玻璃，让前挡风与后窗形成真实斜率而不是方盒
function makeTrapGeometry(w, h, bottomD, topD, offsetZ) {
  const hw = w / 2;
  const bd = bottomD / 2;
  const tf = offsetZ - topD / 2;
  const tr = offsetZ + topD / 2;
  const v = [
    [-hw, 0, -bd], [hw, 0, -bd], [hw, 0, bd], [-hw, 0, bd],
    [-hw, h, tf], [hw, h, tf], [hw, h, tr], [-hw, h, tr],
  ];
  // 顶点顺序保证外法线朝外：前挡风、后窗、右侧、左侧、顶面、底面
  const quads = [
    [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [0, 3, 7, 4], [4, 7, 6, 5], [0, 1, 2, 3],
  ];
  const pos = [];
  const uv = [];
  const uvOrder = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const [a, b, c, d] of quads) {
    const idx = [a, b, c, a, c, d];
    const tex = [0, 1, 2, 0, 2, 3];
    for (let i = 0; i < 6; i++) {
      pos.push(...v[idx[i]]);
      uv.push(...uvOrder[tex[i]]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeCarPartGeometry(spec) {
  const [kind, ...dims] = spec.g;
  if (kind === 'cyl') return new THREE.CylinderGeometry(dims[0], dims[1], dims[2], dims[3] || 10);
  if (kind === 'plane') return new THREE.PlaneGeometry(dims[0], dims[1]);
  if (kind === 'torus') return new THREE.TorusGeometry(dims[0], dims[1], dims[2] || 8, dims[3] || 18);
  if (kind === 'trap') return makeTrapGeometry(dims[0], dims[1], dims[2], dims[3], dims[4] || 0);
  return new THREE.BoxGeometry(dims[0], dims[1], dims[2]);
}

// 轮胎 + 银色五辐轮毂（轮毂为轮胎子节点，随车轮一起滚动）
function makeWheelMesh(spec) {
  const radius = spec.g[1];
  const width = spec.g[3] || 0.3;
  const tireGeo = makeCarPartGeometry(spec);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, paintMats[spec.m] || paintMats.wheel);
  const pieces = [];
  const ring = new THREE.TorusGeometry(radius * 0.58, radius * 0.075, 5, 10);
  ring.rotateY(Math.PI / 2);
  pieces.push(ring);
  const hub = new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width * 1.03, 8);
  hub.rotateZ(Math.PI / 2);
  pieces.push(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.BoxGeometry(width * 1.045, radius * 1.2, radius * 0.12);
    spoke.rotateX((i * Math.PI * 2) / 5);
    pieces.push(spoke);
  }
  const alloyGeo = mergeGeometries(pieces, false);
  for (const g of pieces) g.dispose();
  if (alloyGeo) tire.add(new THREE.Mesh(alloyGeo, paintMats.rim));
  return tire;
}

// 车身/车顶盒体贴图按真实尺寸平铺：避免整张图片挤在每个面上（尤其车尾整面花）
function applyWorldScaleUV(geo, spec) {
  const [kind, w, h, d] = spec.g;
  if (kind !== 'box' || (spec.m !== 'body' && spec.m !== 'roof')) return;
  const scales = worldFaceUVs(w, h, d);
  const uv = geo.attributes.uv;
  for (let face = 0; face < 6; face++) {
    const [su, sv] = scales[face];
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
  }
  uv.needsUpdate = true;
}

function disposeCarModel() {
  for (const group of [carModelRoot, carRack, carLights, carCockpit]) {
    while (group.children.length) {
      const child = group.children[group.children.length - 1];
      group.remove(child);
      child.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
      });
    }
  }
  wheels = [];
  spotLights = [];
  beamVolumes = [];
  brakeLamps = [];
  cockpitSpec = null;
}

// 把同材质的静态部件合并成一个网格：逐件生成几何 → 贴图 UV → 归一为非索引并烘入位置/旋转 → 一次 merge
// 几何属性保持 position/normal/uv 对齐，合并后视觉不变，但每帧少几十次 draw call
function buildMergedCarMesh(specs, materialName) {
  const pieces = [];
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const unit = new THREE.Vector3(1, 1, 1);
  const matrix = new THREE.Matrix4();
  for (const spec of specs) {
    const raw = makeCarPartGeometry(spec);
    applyWorldScaleUV(raw, spec);
    // mergeGeometries 要求索引状态一致：统一转为非索引（trap 本身就是非索引）
    const flat = raw.index ? raw.toNonIndexed() : raw;
    if (flat !== raw) raw.dispose();
    pos.set(spec.p[0], spec.p[1], spec.p[2]);
    if (spec.r) quat.setFromEuler(euler.set(spec.r[0], spec.r[1], spec.r[2]));
    else quat.identity();
    flat.applyMatrix4(matrix.compose(pos, quat, unit));
    pieces.push(flat);
  }
  const merged = pieces.length > 1 ? mergeGeometries(pieces, false) : pieces[0];
  if (merged && merged !== pieces[0]) for (const g of pieces) g.dispose();
  if (!merged) {
    if (pieces.length > 1) for (const g of pieces) g.dispose();
    return null;
  }
  return new THREE.Mesh(merged, paintMats[materialName] || paintMats.trim);
}

// 主驾座舱：按材质分桶合批渲染（车身色件复用涂装材质，换色/车贴自动同步；方向盘等深色附件入 trim；银色饰件入 rim）
function buildCockpit(def) {
  const view = driverViewSpec(def);
  cockpitSpec = view;
  const groups = cockpitParts(view);
  for (const mat of ['body', 'trim', 'rim']) {
    if (!groups[mat].length) continue;
    const mesh = buildMergedCarMesh(groups[mat], mat);
    if (mesh) carCockpit.add(mesh);
  }
  // A 柱：BoxGeometry 从 (0,1,0) 旋转对齐到 from→to，摆在中点
  const up = new THREE.Vector3(0, 1, 0);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const unit = new THREE.Vector3(1, 1, 1);
  const matrix = new THREE.Matrix4();
  const pillarGeos = [];
  for (const pl of view.pillars) {
    from.set(pl.from[0], pl.from[1], pl.from[2]);
    to.set(pl.to[0], pl.to[1], pl.to[2]);
    dir.subVectors(to, from);
    const len = dir.length();
    if (len < 1e-6) continue;
    const geo = new THREE.BoxGeometry(0.042, len, 0.042);
    quat.setFromUnitVectors(up, dir.normalize());
    mid.addVectors(from, to).multiplyScalar(0.5);
    geo.applyMatrix4(matrix.compose(mid, quat, unit));
    pillarGeos.push(geo);
  }
  if (pillarGeos.length) {
    const merged = pillarGeos.length > 1 ? mergeGeometries(pillarGeos, false) : pillarGeos[0];
    if (merged) {
      if (merged !== pillarGeos[0]) for (const g of pillarGeos) g.dispose();
      carCockpit.add(new THREE.Mesh(merged, paintMats.trim));
    } else {
      for (const g of pillarGeos) g.dispose();
    }
  }
  carCockpit.visible = false;
}

function buildCarModel(modelId) {
  disposeCarModel();
  const def = getCarModel(modelId);
  const grouped = groupCarParts(def.parts);
  // 静态部件按「容器 + 材质」各合成一个网格；合批失败时退回逐件网格兜底
  for (const bucket of grouped.merged) {
    const target = bucket.group === 'rack' ? carRack : carModelRoot;
    const mesh = buildMergedCarMesh(bucket.parts, bucket.material);
    if (mesh) {
      target.add(mesh);
    } else {
      for (const spec of bucket.parts) {
        const single = buildMergedCarMesh([spec], spec.m);
        if (single) target.add(single);
      }
    }
  }
  // 车轮保持独立网格，才能随车速绕 x 滚动
  for (const spec of grouped.wheels) {
    const mesh = makeWheelMesh(spec);
    mesh.position.set(spec.p[0], spec.p[1], spec.p[2]);
    if (spec.r) mesh.rotation.set(spec.r[0], spec.r[1], spec.r[2]);
    carModelRoot.add(mesh);
    wheels.push(mesh);
  }
  // 高位刹车灯：按车型单独合批成一个自发光网格（专属 brake 材质，不占 parts 材质桶）
  const brakeSpec = brakeLampSpec(def);
  if (brakeSpec) {
    const lamp = buildMergedCarMesh([brakeSpec], 'brake');
    if (lamp) {
      carModelRoot.add(lamp);
      brakeLamps.push(lamp);
    }
  }
  buildCockpit(def);
  resetExhaustForModel(def);
  carShadow.scale.set(def.shadow[0], def.shadow[1], 1);
  return def;
}

// 重建当前档案车型并恢复涂装 / 车灯状态
function applyCarModel() {
  const def = buildCarModel(profile.carModel);
  applyPaint(effectivePaintId());
  applyCarLights(def);
  return def;
}

function chooseCarModel(id) {
  if (!CAR_MODELS.includes(id)) return false;
  if (normalizeCarModel(profile.carModel) !== id) {
    profile.carModel = id;
    saveProfile(storage, profile);
    showToast(T('toast.modelSaved'), 1600);
    audio.chime('stamp');
  }
  applyCarModel();
  applyCarSkin();
  if (state.garageOpen) renderGaragePanel();
  return true;
}

applyCarModel();

function applyPaint(id) {
  const paint = getPaint(id);
  paintMats.body.color.setHex(paint.body);
  paintMats.roof.color.setHex(paint.roof);
  paintMats.cabin.color.setHex(paint.cabin);
  paintMats.wheel.color.setHex(paint.wheel);
  // 主尾灯基准色由涂装决定；刹车增亮以它为基准叠加，换涂装时保持当前亮度系数不闪回
  tailBaseColor = paint.tail;
  paintMats.tail.color.setHex(tailBrakeColor(tailBaseColor, brakeFade));
  paintMats.head.color.setHex(paint.head);
  paintMats.rack.color.setHex(paint.rackColor);
  carRack.visible = Boolean(paint.rack);
  return paint;
}

// 当前可用涂装：档案里的涂装若因条件不满足则回退经典款
function effectivePaintId() {
  return paintState(profile.carPaint, profile).unlocked ? profile.carPaint : 'classic';
}

// 车辆自定义贴图：仅平铺车身与车顶（paintMats.body / roof），不覆盖车窗、车轮与尾灯
const carSkinTextures = { body: null, roof: null };
let carSkinLoadToken = 0;

function clearCarSkinTexture() {
  for (const part of ['body', 'roof']) {
    const tex = carSkinTextures[part];
    if (tex) tex.dispose();
    carSkinTextures[part] = null;
    paintMats[part].map = null;
    paintMats[part].needsUpdate = true;
  }
}

function setCarSkinMaps(img) {
  clearCarSkinTexture();
  for (const part of ['body', 'roof']) {
    const opts = carSkinTextureOptions(part, profile.carModel);
    const tex = new THREE.Texture(img);
    tex.wrapS = opts.wrapS === 'repeat' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = opts.wrapT === 'repeat' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.colorSpace = opts.colorSpace === 'srgb' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = opts.anisotropy || 1;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    tex.needsUpdate = true;
    carSkinTextures[part] = tex;
    paintMats[part].map = tex;
    paintMats[part].color.setHex(0xffffff);
    paintMats[part].needsUpdate = true;
  }
}

function applyCarSkin() {
  const url = normalizeCarSkin(profile.carSkin);
  const token = ++carSkinLoadToken;
  if (!url) {
    clearCarSkinTexture();
    return false;
  }
  const img = new Image();
  img.onload = () => {
    if (token !== carSkinLoadToken) return;
    setCarSkinMaps(img);
  };
  img.onerror = () => {
    if (token !== carSkinLoadToken) return;
    profile.carSkin = null;
    saveProfile(storage, profile);
    clearCarSkinTexture();
    applyPaint(effectivePaintId());
    if (state.garageOpen) renderGaragePanel();
  };
  img.src = url;
  return true;
}

function setCarSkin(raw) {
  const value = normalizeCarSkin(raw);
  if (!value) return false;
  profile.carSkin = value;
  saveProfile(storage, profile);
  applyCarSkin();
  if (state.garageOpen) renderGaragePanel();
  return true;
}

function clearCarSkin() {
  if (!hasCarSkin(profile.carSkin)) return false;
  profile.carSkin = null;
  saveProfile(storage, profile);
  applyCarSkin();
  applyPaint(effectivePaintId());
  if (state.garageOpen) renderGaragePanel();
  return true;
}

// 本地裁切压缩：居中取正方形并缩放为 CAR_SKIN_SIZE，再编码为 JPEG dataURL
function compressCarSkinFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || '')) {
      reject(new Error('not-image'));
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const side = Math.min(w, h);
        if (!side) throw new Error('empty-image');
        const c = document.createElement('canvas');
        c.width = CAR_SKIN_SIZE;
        c.height = CAR_SKIN_SIZE;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, CAR_SKIN_SIZE, CAR_SKIN_SIZE);
        ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, CAR_SKIN_SIZE, CAR_SKIN_SIZE);
        const dataUrl = normalizeCarSkin(c.toDataURL('image/jpeg', CAR_SKIN_QUALITY));
        URL.revokeObjectURL(objUrl);
        if (!dataUrl) { reject(new Error('invalid-output')); return; }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('decode-failed'));
    };
    img.src = objUrl;
  });
}

// ---------- 天气粒子（雨 / 雪，本地程序化生成，环绕相机回收） ----------
const RAIN_COUNT = 300;
const rainPos = new Float32Array(RAIN_COUNT * 6);
const rainDrops = [];
for (let i = 0; i < RAIN_COUNT; i++) {
  rainDrops.push({
    x: (Math.random() * 2 - 1) * 18, y: Math.random() * 22, z: 10 - Math.random() * 42,
    v: 17 + Math.random() * 6, len: 0.7 + Math.random() * 0.5,
  });
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd8f2, transparent: true, opacity: 0.42, depthWrite: false }));
rain.frustumCulled = false;
rain.visible = false;
scene.add(rain);

const SNOW_COUNT = 360;
const snowPos = new Float32Array(SNOW_COUNT * 3);
const snowFlakes = [];
for (let i = 0; i < SNOW_COUNT; i++) {
  const f = {
    x: (Math.random() * 2 - 1) * 18, y: Math.random() * 22, z: 10 - Math.random() * 42,
    v: 1.6 + Math.random() * 1.6, ph: Math.random() * 6.28,
  };
  snowFlakes.push(f);
  snowPos[i * 3] = f.x;
  snowPos[i * 3 + 1] = f.y;
  snowPos[i * 3 + 2] = f.z;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
// 圆形柔边雪片纹理：避免 PointsMaterial 无 map 时渲染成实心小方块
function makeFlakeTexture(shapeId) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  drawFlakeShape(c.getContext('2d'), 128, shapeId);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const snowMat = new THREE.PointsMaterial({
  color: 0xffffff, size: 0.32, map: makeFlakeTexture('round'), alphaTest: 0.02,
  transparent: true, opacity: 0.6, depthWrite: false,
});
const snow = new THREE.Points(snowGeo, snowMat);
snow.frustumCulled = false;
snow.visible = false;
scene.add(snow);

// 自定义飘落物：按皮肤（预设形状 / 手绘 / 上传图片）更新纹理、尺寸、颜色与粒子数量
let flakePlan = flakeParticlePlan(profile.flakeSkin, lowSpecEnabled, scaledCount);
let flakeBaseOpacity = 0.6;
let flakeTextureKey = 'preset:round';
let flakeLoadToken = 0;

function setFlakeTexture(tex) {
  if (snowMat.map && snowMat.map !== tex) snowMat.map.dispose();
  snowMat.map = tex;
  snowMat.needsUpdate = true;
}

function applyFlakeSkin() {
  const skin = normalizeFlakeSkin(profile.flakeSkin);
  profile.flakeSkin = skin;
  const token = ++flakeLoadToken;
  flakePlan = flakeParticlePlan(skin, lowSpecEnabled, scaledCount);
  activeSnowCount = Math.min(SNOW_COUNT, flakePlan.count);
  snowGeo.setDrawRange(0, activeSnowCount);
  snowMat.size = flakePlan.size;
  snowMat.color.set(flakePlan.color);
  if (flakePlan.shape === 'custom') {
    flakeBaseOpacity = 0.92;
    flakeTextureKey = 'custom';
    const img = new Image();
    img.onload = () => {
      if (token !== flakeLoadToken) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      setFlakeTexture(tex);
    };
    img.onerror = () => {
      if (token !== flakeLoadToken) return;
      profile.flakeSkin = normalizeFlakeSkin({ kind: 'preset', value: 'round', always: skin.always });
      saveProfile(storage, profile);
      applyFlakeSkin();
      if (state.settingsOpen) renderSettingsPanel();
    };
    img.src = skin.value;
  } else {
    flakeBaseOpacity = flakePlan.shape === 'star' ? 1 : (flakePlan.shape === 'heart' || flakePlan.shape === 'rose') ? 0.9 : 0.6;
    const key = `preset:${flakePlan.shape}`;
    if (key !== flakeTextureKey) {
      flakeTextureKey = key;
      setFlakeTexture(makeFlakeTexture(flakePlan.shape));
    }
  }
  syncWeatherFx();
  return flakePlan;
}

// 天气粒子可见性：隧道内不飘雨雪；出隧道恢复（与自定义飘落物共用同一规则）
function syncWeatherFx() {
  const fx = resolveWeatherFx({ weather: state.weather, biome: state.biomeType, skin: profile.flakeSkin });
  rain.visible = fx.rain;
  snow.visible = fx.flakes;
  return fx;
}

// 低配模式：雨雪只更新/绘制前 active* 个，减少 CPU 与顶点开销
let activeRainCount = scaledCount(RAIN_COUNT, lowSpecEnabled);
let activeSnowCount = flakePlan.count;
rainGeo.setDrawRange(0, activeRainCount * 2);
snowGeo.setDrawRange(0, activeSnowCount);
document.body.classList.toggle('low-spec', lowSpecEnabled);

function updateWeather(dt) {
  const cx = camera.position.x;
  const cz = camera.position.z;
  if (rain.visible) {
    rain.position.set(cx, 0, cz);
    const slant = 3.2 + (state.wind === 'head' ? 1.8 : state.wind === 'tail' ? -1.2 : 0);
    for (let i = 0; i < activeRainCount; i++) {
      const d = rainDrops[i];
      d.y -= d.v * dt;
      d.x -= slant * dt;
      if (d.y < 0) { d.y += 22; d.x = (Math.random() * 2 - 1) * 18; d.z = 10 - Math.random() * 42; }
      if (d.x < -18) d.x += 36;
      const o = i * 6;
      rainPos[o] = d.x;
      rainPos[o + 1] = d.y;
      rainPos[o + 2] = d.z;
      rainPos[o + 3] = d.x + slant * 0.05;
      rainPos[o + 4] = d.y + d.len;
      rainPos[o + 5] = d.z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  if (snow.visible) {
    snow.position.set(cx, 0, cz);
    let opacity = flakeBaseOpacity * (state.biomeType === 'mountain' ? 1.15 : 1);
    if (flakePlan.shape === 'star') opacity *= 0.88 + 0.12 * Math.sin(state.time * 3.2);
    snowMat.opacity = Math.min(1, opacity);
    const fallMul = flakePlan.shape === 'heart' || flakePlan.shape === 'rose' ? 0.72 : 1;
    const t = state.time;
    for (let i = 0; i < activeSnowCount; i++) {
      const f = snowFlakes[i];
      f.y -= f.v * dt * fallMul;
      f.x += Math.sin(t * 0.9 + f.ph) * dt * 1.4;
      if (f.y < 0) { f.y += 22; f.x = (Math.random() * 2 - 1) * 18; f.z = 10 - Math.random() * 42; }
      if (f.x > 18) f.x -= 36;
      else if (f.x < -18) f.x += 36;
      const o = i * 3;
      snowPos[o] = f.x;
      snowPos[o + 1] = f.y;
      snowPos[o + 2] = f.z;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
}

// ---------- 输入 ----------
const keys = { left: false, right: false, up: false, down: false };
const drag = { id: null, startX: 0, steer: 0 };
const keySteer = () => (keys.left ? -1 : 0) + (keys.right ? 1 : 0);

// ---------- 提示 Toast ----------
let toastTimer = 0;
function showToast(text, ms = 2200) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// ---------- 开始页 / 本地档案 / 设置 ----------
function refreshModifierLabels() {
  overlayModifierEl.textContent = T('modifier.label', {
    weather: T(`weather.${state.weather}`),
    wind: T(`wind.${state.wind}`),
  });
}

function refreshOverlay() {
  const today = todayUTC8();
  const status = getTodayStatus(profile, today);
  const isChallenge = state.mode === 'challenge';
  overlayEyebrow.textContent = T(isChallenge ? 'overlay.eyebrow.challenge' : 'overlay.eyebrow.daily');
  overlayLead.textContent = T(isChallenge ? 'overlay.lead.challenge' : 'overlay.lead.daily');
  dailyDateEl.textContent = state.routeDate;
  dailyGoalEl.textContent = formatDistance(state.goal ?? GOAL_DISTANCE);
  dailyStreakEl.textContent = T('overlay.days', { n: status.streak });
  dailyBestEl.textContent = status.bestToday
    ? T('overlay.bestToday', { best: formatDistance(profile.bestDistance), today: formatDistance(status.bestToday) })
    : T('overlay.best', { best: formatDistance(profile.bestDistance) });
  dailyStampsEl.textContent = T('overlay.stamps', { n: status.stampCount });
  startBtn.textContent = T(isChallenge ? 'overlay.start.challenge' : 'overlay.start.daily');
  randomBtn.textContent = T('overlay.random');
  refreshModifierLabels();
}

function refreshHud() {
  const sec = sectionAt(state.dist + 6);
  biomeNameEl.textContent = T(`biome.${sec.type}`);
  distTextEl.textContent = formatDistance(state.dist);
  speedTextEl.textContent = `${Math.round(state.speed * 3.6)} km/h`;
  if (state.goal != null) {
    const pct = Math.max(0, Math.min(100, (state.dist / state.goal) * 100));
    tripLabelEl.textContent = T(state.mode === 'challenge' ? 'trip.challenge' : 'trip.daily');
    tripStampsEl.textContent = T('trip.stamps', { n: state.runStamps.length });
    tripFillEl.style.width = `${pct.toFixed(1)}%`;
    tripProgressEl.textContent = `${formatDistance(state.dist)} / ${formatDistance(state.goal)}`;
    tripTimeEl.textContent = formatDuration(state.runTime);
    if (state.paused) {
      pausedInfoEl.textContent = T('paused.progress', {
        dist: formatDistance(state.dist), goal: formatDistance(state.goal), stamps: state.runStamps.length,
      });
    }
  } else {
    tripStampsEl.textContent = '';
    pausedInfoEl.textContent = T('paused.free', { dist: formatDistance(state.dist) });
  }
}

function refreshTouchLabels() {
  touchUpBtn.textContent = T('touch.up');
  touchDownBtn.textContent = T('touch.down');
  touchCamBtn.textContent = T('touch.cam');
  touchRadioBtn.textContent = T('touch.radio');
  touchRadioBtn.classList.toggle('off', !audio.radioOn);
  touchRadioBtn.setAttribute('aria-pressed', audio.radioOn ? 'true' : 'false');
  touchHudBtn.textContent = T('touch.hud');
  touchPhotoBtn.textContent = T('touch.photo');
  wpExitBtn.textContent = T('touch.exit');
  touchMuteBtn.textContent = audio.muted ? T('touch.unmute') : T('touch.mute');
  touchPauseBtn.textContent = state.paused ? T('touch.resume') : T('touch.pause');
}

function applyMuted(muted) {
  audio.setMuted(muted);
  document.body.classList.toggle('muted', muted);
  touchMuteBtn.textContent = muted ? T('touch.unmute') : T('touch.mute');
}

function toggleMute() {
  const muted = audio.toggleMute();
  profile.settings.muted = muted;
  saveProfile(storage, profile);
  document.body.classList.toggle('muted', muted);
  touchMuteBtn.textContent = muted ? T('touch.unmute') : T('touch.mute');
  if (state.settingsOpen) renderSettingsPanel();
}

// 电台开关（P1 B4）：写档案持久化，并刷新触屏按钮/设置面板
function applyRadio(on) {
  audio.setRadio(Boolean(on));
  refreshTouchLabels();
  if (state.settingsOpen) renderSettingsPanel();
}

function toggleRadio() {
  const on = audio.toggleRadio();
  profile.radio = on;
  saveProfile(storage, profile);
  refreshTouchLabels();
  if (state.settingsOpen) renderSettingsPanel();
  else showToast(`${T('settings.radio')} · ${on ? T('settings.radioOn') : T('settings.radioOff')}`, 1400);
}

// 低配模式（P1 B7）：降低 DPR、雨雪粒子与镜头特效，并关闭界面模糊
function applyLowSpec(on) {
  lowSpecEnabled = Boolean(on);
  document.body.classList.toggle('low-spec', lowSpecEnabled);
  activeRainCount = scaledCount(RAIN_COUNT, lowSpecEnabled);
  rainGeo.setDrawRange(0, activeRainCount * 2);
  applyFlakeSkin();
  applySize();
  if (state.settingsOpen) renderSettingsPanel();
}

function toggleLowSpec() {
  const next = !lowSpecEnabled;
  profile.lowSpec = next;
  saveProfile(storage, profile);
  state.lowFpsStreak = 0;
  applyLowSpec(next);
  showToast(`${T('settings.lowSpec')} · ${next ? T('settings.radioOn') : T('settings.radioOff')}`, 1400);
}

function toggleCamera() {
  state.camMode = state.camMode === 0 ? 1 : 0;
  profile.settings.cameraMode = state.camMode;
  saveProfile(storage, profile);
}

function toggleHud() {
  document.body.classList.toggle('wallpaper');
}

// ---------- 拍照模式（P1 B6）：环视/缩放/高度、滤镜相框与双导出 ----------
const photoDrag = { pointers: new Map(), pinchDist: 0 };
let photoHintTimer = 0;

function photoPinchDistance() {
  const pts = [...photoDrag.pointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function applyPhotoFilterPreview() {
  const style = getPhotoStyle(state.photoStyle);
  canvas.style.filter = state.photoMode && style.filter !== 'none' ? style.filter : '';
}

function showPhotoHint(text, resetMs = 0) {
  if (photoHintTimer) clearTimeout(photoHintTimer);
  photoHintTimer = 0;
  photoHintEl.textContent = text;
  if (resetMs > 0) {
    photoHintTimer = setTimeout(() => {
      photoHintTimer = 0;
      if (state.photoMode) photoHintEl.textContent = T('photo.hint');
    }, resetMs);
  }
}

function renderPhotoStyles() {
  const current = getPhotoStyle(state.photoStyle).id;
  photoStylesEl.innerHTML = PHOTO_STYLE_IDS.map((id) => {
    const on = id === current;
    const name = T(getPhotoStyle(id).nameKey);
    return `<button type="button" class="photo-style${on ? ' on' : ''}" data-style="${id}" aria-pressed="${on}">${escHtml(name)}</button>`;
  }).join('');
  photoStylesEl.querySelectorAll('button[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => setPhotoStyle(btn.dataset.style));
  });
  photoBarEl.setAttribute('aria-label', T('photo.aria'));
  photoHintEl.textContent = T('photo.hint');
}

function canEnterPhoto() {
  return state.started && !state.finished && !state.resultOpen && !state.guideOpen
    && !state.collectionOpen && !state.garageOpen && !state.settingsOpen;
}

function openPhoto() {
  if (state.photoMode || !canEnterPhoto()) return false;
  state.photoMode = true;
  state.photoView = createPhotoView();
  state.photoStyle = getPhotoStyle(state.photoStyle).id;
  keys.left = keys.right = keys.up = keys.down = false;
  drag.id = null;
  drag.steer = 0;
  photoDrag.pointers.clear();
  photoDrag.pinchDist = 0;
  document.body.classList.add('photo-mode');
  applyPhotoFilterPreview();
  renderPhotoStyles();
  buildPhotoBackdrop();
  poseCarAndCamera(0);
  return true;
}

function closePhoto() {
  if (!state.photoMode) return false;
  state.photoMode = false;
  clearPhotoBackdrop();
  photoDrag.pointers.clear();
  photoDrag.pinchDist = 0;
  document.body.classList.remove('photo-mode', 'photo-grab');
  canvas.style.filter = '';
  if (photoHintTimer) clearTimeout(photoHintTimer);
  photoHintTimer = 0;
  refreshTouchLabels();
  return true;
}

function togglePhoto() {
  if (state.photoMode) closePhoto();
  else openPhoto();
}

function setPhotoStyle(id) {
  const style = getPhotoStyle(id);
  state.photoStyle = style.id;
  applyPhotoFilterPreview();
  if (state.photoMode) renderPhotoStyles();
  return style.id;
}

function nudgePhoto(delta) {
  if (!state.photoMode) return state.photoView;
  state.photoView = nudgePhotoView(state.photoView, delta);
  return state.photoView;
}

function togglePause() {
  if (!state.started || state.finished || state.guideOpen || state.resultOpen || state.photoMode) return;
  state.paused = !state.paused;
  document.body.classList.toggle('paused', state.paused);
  touchPauseBtn.textContent = state.paused ? T('touch.resume') : T('touch.pause');
  if (state.paused) refreshHud();
}

function applyLanguage() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  document.title = T('meta.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = T(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', T(el.dataset.i18nAria));
  });
  langBtn.textContent = lang === 'zh' ? 'English' : '中文';
  refreshTouchLabels();
  refreshOverlay();
  refreshHud();
  if (state.guideOpen) renderGuideStep();
  if (state.collectionOpen) renderCollectionPanel();
  if (state.garageOpen) renderGaragePanel();
  if (state.settingsOpen) renderSettingsPanel();
  if (state.photoMode) renderPhotoStyles();
  if (state.resultOpen && state.result) renderResultUI();
  refreshFinishBanner();
}

// ---------- 图鉴 / 车库（P1 B2 / B3） ----------
function escHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function hexColor(value) {
  return `#${(Number(value) >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
}

function renderCollectionPanel() {
  const stamps = profile.stamps || {};
  const dates = profile.stampDates || {};
  const achMap = profile.achievements || {};
  const collectedStamps = stampCount(profile);
  const litLandmarks = LANDMARKS.filter((l) => stamps[l.stamp]).length;
  const unlockedCount = ACHIEVEMENTS.filter((a) => hasAchievement(profile, a.id)).length;

  let html = '<section class="collect-section">';
  html += `<div class="panel-section-head"><h3>${escHtml(T('collection.stamps'))}</h3><span>${escHtml(T('collection.stampsCount', { n: collectedStamps }))}</span></div>`;
  html += '<div class="stamp-grid">';
  for (const key of STAMP_ORDER) {
    const lit = Boolean(stamps[key]);
    const name = T(`stamp.${key}`);
    const color = (STAMP_INFO[key] && STAMP_INFO[key].color) || '#8899aa';
    const date = dates[key];
    const stateText = lit ? `${T('collection.lit')}${date ? ` · ${date}` : ''}` : T('collection.locked');
    html += `<div class="stamp-cell${lit ? ' lit' : ''}">`
      + `<span class="stamp-dot" style="background:${lit ? color : 'rgba(255,255,255,.12)'};color:${lit ? '#182334' : 'rgba(255,255,255,.4)'}">${escHtml(name.slice(0, 1))}</span>`
      + `<strong>${escHtml(name)}</strong><small>${escHtml(stateText)}</small></div>`;
  }
  html += '</div></section>';

  html += '<section class="collect-section">';
  html += `<div class="panel-section-head"><h3>${escHtml(T('collection.landmarks'))}</h3><span>${escHtml(T('collection.landmarksCount', { n: litLandmarks }))}</span></div>`;
  html += `<p class="panel-hint">${escHtml(T('collection.landmarksHint'))}</p>`;
  html += '<div class="landmark-list">';
  for (const l of LANDMARKS) {
    const lit = Boolean(stamps[l.stamp]);
    html += `<div class="landmark-row${lit ? ' lit' : ''}"><span>${escHtml(T(`landmark.${l.key}`))}</span>`
      + `<span class="landmark-state">${escHtml(lit ? T('collection.lit') : T('collection.locked'))}</span></div>`;
  }
  html += '</div></section>';

  html += '<section class="collect-section">';
  html += `<div class="panel-section-head"><h3>${escHtml(T('collection.achievements'))}</h3><span>${escHtml(T('collection.achievementsCount', { n: unlockedCount, total: ACHIEVEMENTS.length }))}</span></div>`;
  html += '<div class="ach-list">';
  for (const a of ACHIEVEMENTS) {
    const lit = hasAchievement(profile, a.id);
    const masked = Boolean(a.hidden) && !lit;
    const title = masked ? T('ach.hidden.title') : T(`ach.${a.id}.title`);
    const desc = masked ? T('ach.hidden.desc') : T(`ach.${a.id}.desc`);
    const date = lit ? (achMap[a.id] || '') : '';
    const stateText = lit
      ? `${T('collection.achUnlocked')}${date ? ` · ${date}` : ''}`
      : T('collection.achLocked');
    html += `<div class="ach-item ${lit ? 'unlocked' : 'locked'}">`
      + `<div><strong>${escHtml(title)}</strong><p>${escHtml(desc)}</p></div>`
      + `<span class="ach-state">${escHtml(stateText)}</span></div>`;
  }
  html += '</div></section>';
  collectionBodyEl.innerHTML = html;
}

function paintRequirementText(paint, st) {
  const u = paint.unlock;
  if (!u) return T('garage.owned');
  if (u.type === 'distance') {
    return T('garage.unlock.distance', { cur: formatDistance(st.current), target: formatDistance(st.target) });
  }
  if (u.type === 'streak') return T('garage.unlock.streak', { cur: st.current, target: st.target });
  if (u.type === 'stamps') return T('garage.unlock.stamps', { cur: st.current, target: st.target });
  if (u.type === 'achievement') return T('garage.unlock.achievement', { name: T(`ach.${u.id}.title`) });
  return '';
}

function renderGaragePanel() {
  const currentId = effectivePaintId();
  const currentModel = normalizeCarModel(profile.carModel);
  let html = `<p class="panel-note">${escHtml(T('garage.note'))}</p>`;
  // 车型切换：四款内置车型全部免费，纯外观
  html += '<section class="garage-models">'
    + `<div class="panel-section-head"><h3>${escHtml(T('garage.model'))}</h3></div>`
    + `<p class="panel-note">${escHtml(T('garage.modelNote'))}</p>`
    + '<div class="car-model-grid">';
  for (const id of CAR_MODELS) {
    const on = id === currentModel;
    html += `<button type="button" class="car-model-item${on ? ' on' : ''}" data-car-model="${escHtml(id)}" aria-pressed="${on ? 'true' : 'false'}">`
      + `<strong>${escHtml(T(`car.${id}`))}</strong>`
      + `<small>${escHtml(T(`car.${id}.desc`))}</small>`
      + `<span class="car-model-tag">${escHtml(on ? T('garage.using') : T('garage.use'))}</span>`
      + '</button>';
  }
  html += '</div></section>';
  // 常见车漆色：6 色全部免费
  html += '<section class="garage-colors">'
    + `<div class="panel-section-head"><h3>${escHtml(T('garage.color'))}</h3></div>`
    + '<div class="car-color-grid">';
  for (const color of CAR_COLORS) {
    const on = color.id === currentId;
    html += `<button type="button" class="car-color-item${on ? ' on' : ''}" data-paint="${escHtml(color.id)}" aria-pressed="${on ? 'true' : 'false'}">`
      + `<span class="car-color-swatch" aria-hidden="true"><span style="background:${hexColor(color.body)}"></span><span style="background:${hexColor(color.roof)}"></span></span>`
      + `<span class="car-color-name">${escHtml(T(`color.${color.id}`))}</span>`
      + '</button>';
  }
  html += '</div></section>';
  // 特殊涂装：保留原收集解锁体系
  html += `<div class="panel-section-head garage-paint-head"><h3>${escHtml(T('garage.specialPaint'))}</h3></div>`;
  html += '<div class="paint-list">';
  for (const paint of PAINTS) {
    const st = paintState(paint.id, profile);
    const isCurrent = paint.id === currentId;
    const cls = isCurrent ? 'current' : st.unlocked ? 'unlocked' : 'locked';
    const sub = isCurrent ? T('garage.using') : st.unlocked ? T('garage.owned') : paintRequirementText(paint, st);
    let action = `<span class="paint-tag lock">${escHtml(T('garage.locked'))}</span>`;
    if (isCurrent) action = `<span class="paint-tag">${escHtml(T('garage.using'))}</span>`;
    else if (st.unlocked) action = `<button type="button" data-paint="${escHtml(paint.id)}">${escHtml(T('garage.use'))}</button>`;
    html += `<div class="paint-item ${cls}">`
      + `<span class="paint-swatch" aria-hidden="true"><span style="background:${hexColor(paint.body)}"></span><span style="background:${hexColor(paint.roof)}"></span></span>`
      + `<div class="paint-info"><strong>${escHtml(T(`paint.${paint.id}.name`))}</strong><small>${escHtml(sub)}</small></div>`
      + `<div class="paint-action">${action}</div></div>`;
  }
  html += '</div>';
  const skin = normalizeCarSkin(profile.carSkin);
  html += '<section class="garage-skin">'
    + `<div class="panel-section-head"><h3>${escHtml(T('garage.skin'))}</h3>${skin ? `<span>${escHtml(T('garage.skinOn'))}</span>` : ''}</div>`
    + `<p class="panel-note">${escHtml(T('garage.skinNote'))}</p>`
    + '<div class="car-skin-row">'
    + `<div class="car-skin-preview">${skin ? `<img src="${escHtml(skin)}" alt="">` : `<span>${escHtml(T('garage.skinEmpty'))}</span>`}</div>`
    + '<div class="car-skin-actions">'
    + `<label class="ghost-btn car-skin-upload" for="carSkinInput">${escHtml(T('garage.skinUpload'))}</label>`
    + '<input type="file" id="carSkinInput" accept="image/png,image/jpeg,image/webp,image/*" hidden>'
    + (skin ? `<button type="button" class="ghost-btn" data-skin-clear>${escHtml(T('garage.skinClear'))}</button>` : '')
    + `<small class="car-skin-hint">${escHtml(T('garage.skinHint'))}</small>`
    + '</div></div></section>';
  garageBodyEl.innerHTML = html;
  garageBodyEl.querySelectorAll('button[data-car-model]').forEach((btn) => {
    btn.addEventListener('click', () => chooseCarModel(btn.dataset.carModel));
  });
  garageBodyEl.querySelectorAll('button[data-paint]').forEach((btn) => {
    btn.addEventListener('click', () => choosePaint(btn.dataset.paint));
  });
  const skinInput = garageBodyEl.querySelector('#carSkinInput');
  if (skinInput) {
    skinInput.addEventListener('change', () => {
      const file = skinInput.files && skinInput.files[0];
      if (!file) return;
      compressCarSkinFile(file)
        .then((dataUrl) => {
          if (setCarSkin(dataUrl)) showToast(T('toast.skinSaved'), 1800);
          else showToast(T('toast.skinFail'), 2200);
        })
        .catch(() => showToast(T('toast.skinFail'), 2200));
    });
  }
  const skinClear = garageBodyEl.querySelector('button[data-skin-clear]');
  if (skinClear) skinClear.addEventListener('click', () => clearCarSkin());
}

function choosePaint(id) {
  if (!ALL_PAINT_IDS.includes(id)) return false;
  if (!paintState(id, profile).unlocked) return false;
  let changed = false;
  if (profile.carPaint !== id) {
    profile.carPaint = id;
    changed = true;
  }
  // 选用涂装时移除自定义贴图，回到纯色涂装
  if (hasCarSkin(profile.carSkin)) {
    profile.carSkin = null;
    changed = true;
  }
  if (changed) saveProfile(storage, profile);
  applyPaint(id);
  applyCarSkin();
  renderGaragePanel();
  if (state.resultOpen && state.result) renderResultUI();
  audio.chime('stamp');
  return true;
}

function openCollection() {
  closeGarage();
  closeSettings();
  state.collectionOpen = true;
  document.body.classList.add('collection-open');
  renderCollectionPanel();
  collectionModal.classList.remove('hidden');
  collectionModal.setAttribute('aria-hidden', 'false');
}

function closeCollection() {
  if (!state.collectionOpen) return;
  state.collectionOpen = false;
  document.body.classList.remove('collection-open');
  hideModal(collectionModal);
}

function openGarage() {
  closeCollection();
  closeSettings();
  state.garageOpen = true;
  document.body.classList.add('garage-open');
  renderGaragePanel();
  garageModal.classList.remove('hidden');
  garageModal.setAttribute('aria-hidden', 'false');
}

function closeGarage() {
  if (!state.garageOpen) return;
  state.garageOpen = false;
  document.body.classList.remove('garage-open');
  hideModal(garageModal);
}

openCollectionBtn.addEventListener('click', openCollection);
openGarageBtn.addEventListener('click', openGarage);
resultCollectionBtn.addEventListener('click', openCollection);
resultGarageBtn.addEventListener('click', openGarage);
collectionCloseBtn.addEventListener('click', closeCollection);
garageCloseBtn.addEventListener('click', closeGarage);
collectionModal.addEventListener('click', (e) => { if (e.target === collectionModal) closeCollection(); });
garageModal.addEventListener('click', (e) => { if (e.target === garageModal) closeGarage(); });

// ---------- 设置面板（P1 B4：电台与声音开关；自定义飘落物） ----------
const FLAKE_PALETTE = ['#ffffff', '#ff5d7a', '#ffd166', '#7dd3fc', '#a7f3d0', '#c4b5fd'];
let flakeDrawOpen = false;
let flakeDrawColor = '#ffffff';
let flakeDrawSize = 6;
// 画板持久画布：收起画板或面板重渲染时保留已画内容
const flakeDrawCanvas = document.createElement('canvas');
flakeDrawCanvas.width = 128;
flakeDrawCanvas.height = 128;

function clearFlakeDraw() {
  flakeDrawCanvas.getContext('2d').clearRect(0, 0, 128, 128);
  delete flakeDrawCanvas.dataset.dirty;
}

function setFlakeSkin(raw) {
  const skin = normalizeFlakeSkin(raw);
  const wantsImage = raw && typeof raw === 'object' && (raw.kind === 'custom' || raw.kind === 'photo');
  if (wantsImage && skin.kind !== raw.kind) return false;
  profile.flakeSkin = skin;
  saveProfile(storage, profile);
  applyFlakeSkin();
  if (state.settingsOpen) renderSettingsPanel();
  return true;
}

function setFlakePreset(id) {
  if (!FLAKE_SHAPES.includes(id)) return false;
  const always = normalizeFlakeSkin(profile.flakeSkin).always;
  return setFlakeSkin({ kind: 'preset', value: id, always });
}

function toggleFlakeAlways() {
  const skin = normalizeFlakeSkin(profile.flakeSkin);
  skin.always = !skin.always;
  profile.flakeSkin = skin;
  saveProfile(storage, profile);
  applyFlakeSkin();
  renderSettingsPanel();
  showToast(`${T('settings.flakeAlways')} · ${skin.always ? T('settings.radioOn') : T('settings.radioOff')}`, 1400);
}

function resetFlakeSkin() {
  profile.flakeSkin = createDefaultFlakeSkin();
  saveProfile(storage, profile);
  flakeDrawOpen = false;
  clearFlakeDraw();
  applyFlakeSkin();
  if (state.settingsOpen) renderSettingsPanel();
  showToast(T('toast.flakeReset'), 1500);
  return true;
}

// 本地裁切压缩上传图片：居中取正方形并缩放为 128×128 PNG dataURL，作为飘落物图案
function compressFlakeImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || '')) {
      reject(new Error('not-image'));
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const side = Math.min(w, h);
        if (!side) throw new Error('empty-image');
        const size = 128;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
        const dataUrl = c.toDataURL('image/png');
        URL.revokeObjectURL(objUrl);
        if (normalizeFlakeSkin({ kind: 'photo', value: dataUrl, always: false }).kind !== 'photo') {
          reject(new Error('too-large'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('decode-failed'));
    };
    img.src = objUrl;
  });
}

function setupFlakeDrawBoard(board) {
  const ctx = board.getContext('2d');
  ctx.drawImage(flakeDrawCanvas, 0, 0);
  const dctx = flakeDrawCanvas.getContext('2d');
  let drawing = false;
  let last = null;
  const pos = (e) => {
    const rect = board.getBoundingClientRect();
    const scale = 128 / Math.max(1, rect.width);
    return { x: (e.clientX - rect.left) * scale, y: (e.clientY - rect.top) * scale };
  };
  const stroke = (from, to) => {
    for (const c of [ctx, dctx]) {
      c.strokeStyle = flakeDrawColor;
      c.fillStyle = flakeDrawColor;
      c.lineWidth = flakeDrawSize;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.lineTo(to.x, to.y);
      c.stroke();
    }
    flakeDrawCanvas.dataset.dirty = '1';
  };
  board.addEventListener('pointerdown', (e) => {
    drawing = true;
    last = pos(e);
    try { board.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    stroke(last, { x: last.x + 0.01, y: last.y + 0.01 });
    e.preventDefault();
  });
  board.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    stroke(last, p);
    last = p;
    e.preventDefault();
  });
  const end = () => { drawing = false; last = null; };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', end);
  board.addEventListener('pointerleave', end);
}

function renderSettingsPanel() {
  const radioOn = audio.radioOn;
  const muted = audio.muted;
  const stationName = T(`radio.station.${audio.station}`);
  const lowSpecState = profile.lowSpec === null
    ? T('settings.lowSpecAuto', { state: T(lowSpecEnabled ? 'settings.lowSpecOn' : 'settings.lowSpecOff') })
    : T('settings.lowSpecManual');
  const toggle = (setting, on) => `<button type="button" data-setting="${setting}" class="setting-toggle${on ? ' on' : ''}" aria-pressed="${on}">${escHtml(on ? T('settings.radioOn') : T('settings.radioOff'))}</button>`;
  const skin = normalizeFlakeSkin(profile.flakeSkin);
  const fx = resolveWeatherFx({ weather: state.weather, biome: state.biomeType, skin });
  const shapeName = skin.kind === 'preset' ? T(`flake.${skin.value}`) : T(`flake.${skin.kind}`);
  const flakeStatus = fx.flakes ? T('settings.flakeActive') : T('settings.flakeInactive');
  let html = `<p class="panel-note">${escHtml(T('settings.note'))}</p>`;
  html += `<div class="setting-row"><div><strong>${escHtml(T('settings.radio'))}</strong>`
    + `<small>${escHtml(T('settings.radioDesc'))}</small>`
    + `<small>${escHtml(T('settings.current', { name: stationName }))}</small></div>${toggle('radio', radioOn)}</div>`;
  html += `<div class="setting-row"><div><strong>${escHtml(T('settings.muted'))}</strong>`
    + `<small>${escHtml(T('settings.mutedDesc'))}</small></div>${toggle('muted', muted)}</div>`;
  html += `<div class="setting-row"><div><strong>${escHtml(T('settings.lowSpec'))}</strong>`
    + `<small>${escHtml(T('settings.lowSpecDesc'))}</small>`
    + `<small>${escHtml(lowSpecState)}</small></div>${toggle('lowSpec', lowSpecEnabled)}</div>`;
  html += '<section class="settings-section flake-section">'
    + `<div class="panel-section-head"><h3>${escHtml(T('settings.flake'))}</h3></div>`
    + `<p class="panel-note">${escHtml(T('settings.flakeDesc'))}</p>`
    + '<div class="flake-current">'
    + `<span class="flake-thumb">${skin.kind === 'preset'
      ? `<canvas width="64" height="64" data-flake-thumb="${skin.value}"></canvas>`
      : `<img src="${escHtml(skin.value)}" alt="">`}</span>`
    + `<div class="flake-current-info"><strong>${escHtml(T('settings.flakeCurrent', { name: shapeName, weather: T(`weather.${state.weather}`) }))}</strong>`
    + `<small>${escHtml(flakeStatus)}</small></div></div>`
    + `<small class="flake-subhead">${escHtml(T('settings.flakePresets'))}</small><div class="flake-presets">`;
  for (const id of FLAKE_SHAPES) {
    const on = skin.kind === 'preset' && skin.value === id;
    html += `<button type="button" class="flake-preset${on ? ' on' : ''}" data-flake-preset="${id}" aria-pressed="${on}">`
      + `<canvas width="48" height="48" data-flake-icon="${id}" aria-hidden="true"></canvas>`
      + `<span>${escHtml(T(`flake.${id}`))}</span></button>`;
  }
  html += '</div>'
    + `<small class="flake-subhead">${escHtml(T('settings.flakeCustom'))}</small><div class="flake-actions">`
    + `<button type="button" class="ghost-btn" data-flake-draw-toggle>${escHtml(T(flakeDrawOpen ? 'settings.flakeDrawClose' : 'settings.flakeDraw'))}</button>`
    + `<label class="ghost-btn flake-upload" for="flakeUploadInput">${escHtml(T('settings.flakeUpload'))}</label>`
    + '<input type="file" id="flakeUploadInput" accept="image/png,image/jpeg,image/webp,image/*" hidden>'
    + `<button type="button" class="ghost-btn" data-flake-reset>${escHtml(T('settings.flakeReset'))}</button>`
    + '</div>';
  if (flakeDrawOpen) {
    html += '<div class="flake-draw">'
      + '<canvas id="flakeDrawBoard" class="flake-draw-board" width="128" height="128"></canvas>'
      + '<div class="flake-draw-tools">'
      + FLAKE_PALETTE.map((c) => `<button type="button" class="flake-swatch${c === flakeDrawColor ? ' on' : ''}" data-flake-color="${c}" style="background:${c}"></button>`).join('')
      + [3, 6, 10].map((n) => `<button type="button" class="flake-size${n === flakeDrawSize ? ' on' : ''}" data-flake-size="${n}">${escHtml(T(n === 3 ? 'settings.flakeSizeS' : n === 6 ? 'settings.flakeSizeM' : 'settings.flakeSizeL'))}</button>`).join('')
      + '</div>'
      + `<p class="flake-draw-hint">${escHtml(T('settings.flakeDrawHint'))}</p>`
      + '<div class="flake-draw-actions">'
      + `<button type="button" class="ghost-btn" data-flake-draw-clear>${escHtml(T('settings.flakeDrawClear'))}</button>`
      + `<button type="button" class="primary-btn" data-flake-draw-apply>${escHtml(T('settings.flakeDrawApply'))}</button>`
      + '</div></div>';
  }
  html += `<div class="setting-row"><div><strong>${escHtml(T('settings.flakeAlways'))}</strong>`
    + `<small>${escHtml(T('settings.flakeAlwaysDesc'))}</small></div>${toggle('flakeAlways', skin.always)}</div>`
    + `<p class="panel-note">${escHtml(T('settings.flakeTip'))}</p></section>`;
  html += `<div class="setting-row"><div><strong>${escHtml(T('settings.offline'))}</strong>`
    + `<small>${escHtml(T('settings.offlineDesc'))}</small></div></div>`;
  settingsBodyEl.innerHTML = html;
  settingsBodyEl.querySelectorAll('button[data-setting]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.setting === 'radio') toggleRadio();
      else if (btn.dataset.setting === 'lowSpec') toggleLowSpec();
      else if (btn.dataset.setting === 'flakeAlways') toggleFlakeAlways();
      else toggleMute();
    });
  });
  settingsBodyEl.querySelectorAll('canvas[data-flake-icon]').forEach((cv) => {
    drawFlakeShape(cv.getContext('2d'), 48, cv.dataset.flakeIcon);
  });
  const flakeThumb = settingsBodyEl.querySelector('canvas[data-flake-thumb]');
  if (flakeThumb) drawFlakeShape(flakeThumb.getContext('2d'), 64, flakeThumb.dataset.flakeThumb);
  settingsBodyEl.querySelectorAll('button[data-flake-preset]').forEach((btn) => {
    btn.addEventListener('click', () => { setFlakePreset(btn.dataset.flakePreset); });
  });
  const drawToggle = settingsBodyEl.querySelector('button[data-flake-draw-toggle]');
  if (drawToggle) drawToggle.addEventListener('click', () => {
    flakeDrawOpen = !flakeDrawOpen;
    renderSettingsPanel();
  });
  const flakeResetBtn = settingsBodyEl.querySelector('button[data-flake-reset]');
  if (flakeResetBtn) flakeResetBtn.addEventListener('click', () => resetFlakeSkin());
  const flakeUploadInput = settingsBodyEl.querySelector('#flakeUploadInput');
  if (flakeUploadInput) flakeUploadInput.addEventListener('change', () => {
    const file = flakeUploadInput.files && flakeUploadInput.files[0];
    if (!file) return;
    compressFlakeImageFile(file)
      .then((dataUrl) => {
        const always = normalizeFlakeSkin(profile.flakeSkin).always;
        if (setFlakeSkin({ kind: 'photo', value: dataUrl, always })) showToast(T('toast.flakeSaved'), 1600);
        else showToast(T('toast.flakeFail'), 2200);
      })
      .catch(() => showToast(T('toast.flakeFail'), 2200));
  });
  const board = settingsBodyEl.querySelector('#flakeDrawBoard');
  if (board) {
    setupFlakeDrawBoard(board);
    settingsBodyEl.querySelectorAll('button[data-flake-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        flakeDrawColor = btn.dataset.flakeColor;
        settingsBodyEl.querySelectorAll('button[data-flake-color]').forEach((b) => b.classList.toggle('on', b === btn));
      });
    });
    settingsBodyEl.querySelectorAll('button[data-flake-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        flakeDrawSize = Number(btn.dataset.flakeSize) || 6;
        settingsBodyEl.querySelectorAll('button[data-flake-size]').forEach((b) => b.classList.toggle('on', b === btn));
      });
    });
    const drawClearBtn = settingsBodyEl.querySelector('button[data-flake-draw-clear]');
    if (drawClearBtn) drawClearBtn.addEventListener('click', () => {
      clearFlakeDraw();
      board.getContext('2d').clearRect(0, 0, 128, 128);
    });
    const drawApplyBtn = settingsBodyEl.querySelector('button[data-flake-draw-apply]');
    if (drawApplyBtn) drawApplyBtn.addEventListener('click', () => {
      if (flakeDrawCanvas.dataset.dirty !== '1') {
        showToast(T('toast.flakeEmpty'), 1800);
        return;
      }
      const dataUrl = flakeDrawCanvas.toDataURL('image/png');
      const always = normalizeFlakeSkin(profile.flakeSkin).always;
      if (setFlakeSkin({ kind: 'custom', value: dataUrl, always })) showToast(T('toast.flakeSaved'), 1600);
      else showToast(T('toast.flakeFail'), 2200);
    });
  }
}

function openSettings() {
  closeCollection();
  closeGarage();
  state.settingsOpen = true;
  document.body.classList.add('settings-open');
  renderSettingsPanel();
  settingsModal.classList.remove('hidden');
  settingsModal.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  if (!state.settingsOpen) return;
  state.settingsOpen = false;
  document.body.classList.remove('settings-open');
  hideModal(settingsModal);
}

openSettingsBtn.addEventListener('click', openSettings);
resultSettingsBtn.addEventListener('click', openSettings);
settingsCloseBtn.addEventListener('click', closeSettings);
settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) closeSettings(); });
touchRadioBtn.addEventListener('click', toggleRadio);

// ---------- 新手引导（3 步，一次性，可跳过） ----------
const touchDevice = typeof window.matchMedia === 'function'
  && window.matchMedia('(hover: none), (pointer: coarse)').matches;
function guideSteps() {
  const prefix = touchDevice ? 'guide.t' : 'guide.k';
  return [1, 2, 3].map((n) => ({ title: T(`${prefix}${n}.title`), text: T(`${prefix}${n}.text`) }));
}
let guideIndex = 0;

function renderGuideStep() {
  const steps = guideSteps();
  const step = steps[guideIndex] || steps[0];
  guideStepEl.textContent = T('guide.step', { i: guideIndex + 1, n: steps.length });
  guideTitleEl.textContent = step.title;
  guideTextEl.textContent = step.text;
  [...guideDotsEl.children].forEach((el, i) => el.classList.toggle('active', i === guideIndex));
  guideSkipBtn.textContent = T('guide.skip');
  guideNextBtn.textContent = guideIndex === steps.length - 1 ? T('guide.go') : T('guide.next');
}

function openGuide() {
  guideIndex = 0;
  state.guideOpen = true;
  document.body.classList.add('guide-open');
  renderGuideStep();
  guideModal.classList.remove('hidden');
  guideModal.setAttribute('aria-hidden', 'false');
}

function finishGuide() {
  profile.settings.guideSeen = true;
  saveProfile(storage, profile);
  beginRun();
}

function nextGuideStep() {
  if (guideIndex < guideSteps().length - 1) {
    guideIndex++;
    renderGuideStep();
    return;
  }
  finishGuide();
}

function hideModal(modal) {
  if (modal.contains(document.activeElement)) document.activeElement.blur();
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

function closeResult() {
  state.resultOpen = false;
  hideModal(resultModal);
  document.body.classList.remove('result-open');
}

// 从起点（或换路/重开）开始一局：重置世界、速度、计时、邮戳与终点门
function beginRun() {
  state.guideOpen = false;
  hideModal(guideModal);
  document.body.classList.remove('guide-open');
  closeResult();
  closePhoto();
  overlay.classList.add('hidden');
  document.body.classList.add('started');
  document.body.classList.toggle('trip-on', state.goal != null);
  state.started = true;
  state.paused = false;
  resetWorld();
  refreshOverlay();
  audio.start();
}

function start() {
  if (state.started) return;
  audio.start();
  document.body.classList.add('started');
  overlay.classList.add('hidden');
  if (!profile.settings.guideSeen) {
    openGuide();
    return;
  }
  beginRun();
}

function resetWorld() {
  setWorldSeed(state.seed);
  clearPhotoBackdrop();
  const mods = modifiersFor(state.seed);
  state.weather = mods.weather;
  state.wind = mods.wind;
  state.accelMul = mods.accelMul;
  state.encounter = encounterFor(state.seed).id;
  state.dist = 0;
  state.lane = 0;
  state.vLat = 0;
  state.steer = 0;
  state.speed = 24;
  state.time = 0;
  state.wheelSpin = 0;
  state.hits = 0;
  state.hitCooldown = 0;
  state.hitTimer = 0;
  state.hitPower = 0;
  state.frontBlocked = false;
  state.softHit = false;
  state.crashShown = false;
  state.offroad = false;
  state.offroadClass = false;
  state.curv = 0;
  state.runTime = 0;
  state.offroadTime = 0;
  state.softHits = 0;
  state.maxSpeed = 24;
  state.finished = false;
  state.finishing = false;
  state.resultOpen = false;
  state.runStamps = [];
  state.milestonesPassed = 0;
  state.result = null;
  state.biomeType = 'meadow';
  state.hudTimer = 0;
  keys.left = keys.right = keys.up = keys.down = false;
  drag.id = null;
  drag.steer = 0;
  braking = false;
  brakeFade = 0;
  paintMats.brake.color.setHex(BRAKE_TUNING.lampOffColor);

  const base = -CHUNK_LEN;
  chunks.forEach((c, i) => rebuildChunk(c, base + i * CHUNK_LEN));

  // 环境立即回到田园起点配色（叠加今日天气）
  const pal = weatherTarget('meadow');
  skyUniforms.topColor.value.copy(pal.top);
  skyUniforms.horizonColor.value.copy(pal.horizon);
  skyUniforms.sunColor.value.copy(pal.sun);
  fog.color.copy(pal.fog);
  fog.near = pal.fogNear;
  fog.far = pal.fogFar;
  hemi.color.copy(pal.hemiSky);
  hemi.groundColor.copy(pal.hemiGround);
  hemi.intensity = pal.hemiInt;
  sunLight.color.copy(pal.sun);
  sunLight.intensity = pal.dirInt;
  for (const m of cloudMats) m.color.copy(pal.cloud);

  document.body.classList.remove('crash', 'offroad');
  applyCarModel();
  applyCarSkin();
  applyFlakeSkin();
  syncWeatherFx();
  refreshModifierLabels();
  refreshTouchLabels();
  camera.fov = camera.aspect < 0.8 ? 68 : 56;
  poseCarAndCamera(0);
  updateFinishGate();
  refreshHud();
}

// ---------- 结算 / 明信片 / 分享 ----------
function shareBaseUrl() {
  if (window.location.protocol === 'file:') {
    return window.location.href.split(/[?#]/)[0];
  }
  return `${window.location.origin}${window.location.pathname}`;
}

function finishRun() {
  if (state.finished || state.resultOpen) return;
  state.finished = true;
  state.speed = 0;
  keys.left = keys.right = keys.up = keys.down = false;
  drag.id = null;
  drag.steer = 0;

  const counted = state.mode === 'daily';
  const runMode = counted ? 'daily' : 'challenge';
  const run = {
    routeDate: state.routeDate,
    seed: state.seed,
    mode: runMode,
    completed: true,
    distance: state.goal,
    timeSec: state.runTime,
    maxSpeed: state.maxSpeed,
    hits: state.hits,
    offroadTime: state.offroadTime,
    softHits: state.softHits,
    stamps: STAMP_ORDER.filter((k) => state.runStamps.includes(k)),
    weather: state.weather,
    wind: state.wind,
    encounter: state.encounter,
  };
  const today = todayUTC8();
  const prevStatus = getTodayStatus(profile, today);
  const prevBestTime = profile.bestTimeSec;
  const firstToday = counted && !prevStatus.playedToday;
  profile = recordRun(profile, run, { today });
  const ach = unlockAchievements(profile, run, { today });
  profile = ach.profile;
  saveProfile(storage, profile);
  const status = getTodayStatus(profile, today);
  const newBest = counted && run.timeSec > 0 && (prevBestTime === 0 || run.timeSec < prevBestTime);
  const stars = computeStars(run);
  const summary = { ...run, stars, badges: [] };
  const shareUrl = buildChallengeUrl(shareBaseUrl(), { date: state.routeDate, seed: state.seed });
  const streak = counted ? status.streak : 0;
  state.result = {
    summary,
    shareUrl,
    run,
    badgeCtx: { firstToday, streak, newBest },
    counted,
    streak,
    newAchievements: ach.unlocked,
    badgePick: null,
  };
  state.resultOpen = true;

  // 先同步渲染一帧终点画面，让 Canvas 2D 能在同帧读取 WebGL 画面
  updateFinishGate();
  renderResultUI();

  document.body.classList.add('result-open');
  resultModal.classList.remove('hidden');
  resultModal.setAttribute('aria-hidden', 'false');
  refreshOverlay();
  refreshHud();
  audio.chime('finish');
  if (ach.unlocked.length) setTimeout(() => audio.chime('ach'), 420);
}

function toggleBadgePick(key) {
  const res = state.result;
  if (!res || !Array.isArray(res.badgePick)) return;
  const idx = res.badgePick.indexOf(key);
  if (idx >= 0) {
    if (res.badgePick.length <= 1) return; // 明信片至少保留 1 个徽章
    res.badgePick.splice(idx, 1);
  } else {
    if (res.badgePick.length >= 3) res.badgePick.shift(); // 最多 3 个，满了替换最早选的
    res.badgePick.push(key);
  }
  renderResultUI();
}

function renderResultUI() {
  const res = state.result;
  if (!res) return;
  const { summary, run, badgeCtx, counted, streak } = res;
  const stars = summary.stars;
  const newAch = Array.isArray(res.newAchievements) ? res.newAchievements : [];

  // 明信片徽章池：新成就优先，再本局表现徽章；同名去重，最多展示 3 个
  const pool = [];
  const seen = new Set();
  for (const id of newAch) {
    const label = T(`ach.${id}.title`);
    if (seen.has(label)) continue;
    seen.add(label);
    pool.push({ key: `ach:${id}`, label });
  }
  computeBadges(run, { ...badgeCtx, lang }).forEach((label, i) => {
    if (seen.has(label)) return;
    seen.add(label);
    pool.push({ key: `run:${i}`, label });
  });
  const validKeys = new Set(pool.map((item) => item.key));
  if (!Array.isArray(res.badgePick)) res.badgePick = pool.slice(0, 3).map((item) => item.key);
  res.badgePick = res.badgePick.filter((key) => validKeys.has(key)).slice(0, 3);
  if (res.badgePick.length === 0 && pool.length) res.badgePick = pool.slice(0, 3).map((item) => item.key);
  summary.badges = res.badgePick
    .map((key) => pool.find((item) => item.key === key))
    .filter(Boolean)
    .map((item) => item.label);

  // 每次重绘都先同步渲染一帧，保证切换语言后明信片预览同步更新
  renderer.render(scene, camera);
  renderPostcard({
    canvas: postcardPreview, sceneCanvas: renderer.domElement, summary, width: 648, height: 810, lang,
  });

  resultEyebrowEl.textContent = T('result.eyebrow', {
    mode: T(run.mode === 'challenge' ? 'trip.challenge' : 'trip.daily'),
  });
  resultTitleEl.textContent = T(stars === 3 ? 'result.title.perfect' : stars === 2 ? 'result.title.good' : 'result.title.arrive');
  resultDateEl.textContent = T('result.date', { date: state.routeDate, seed: state.seed });
  resultModifierEl.textContent = [
    T('modifier.label', {
      weather: T(`weather.${run.weather || state.weather}`),
      wind: T(`wind.${run.wind || state.wind}`),
    }),
    T('encounter.label', { name: T(`encounter.${run.encounter || state.encounter}`) }),
  ].join(' · ');
  resDistanceEl.textContent = formatDistance(run.distance);
  resTimeEl.textContent = formatDuration(run.timeSec);
  resSpeedEl.textContent = `${Math.round(run.maxSpeed * 3.6)} km/h`;
  resHitsEl.textContent = String(run.hits);
  resOffroadEl.textContent = `${run.offroadTime.toFixed(1)}s`;
  resStampsEl.textContent = `${run.stamps.length}/${STAMP_ORDER.length}`;
  [...resultStarsEl.children].forEach((el, i) => el.classList.toggle('on', i < stars));

  resNewAchEl.textContent = '';
  resNewAchEl.hidden = newAch.length === 0;
  for (const id of newAch) {
    const chip = document.createElement('div');
    chip.className = 'new-ach';
    chip.textContent = T('result.newAch', { name: T(`ach.${id}.title`) });
    resNewAchEl.appendChild(chip);
  }

  resBadgesEl.textContent = '';
  resBadgesEl.hidden = pool.length === 0;
  for (const item of pool) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'badge-chip';
    const on = res.badgePick.includes(item.key);
    if (!on) chip.classList.add('off');
    chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    chip.textContent = item.label;
    chip.addEventListener('click', () => toggleBadgePick(item.key));
    resBadgesEl.appendChild(chip);
  }
  resBadgeHintEl.textContent = pool.length > 1 ? T('result.badgeHint') : '';

  resultHintEl.textContent = counted && streak > 0
    ? T('result.hint.streak', { n: streak })
    : T('result.hint.default');
  shareBtn.hidden = typeof navigator.share !== 'function';
}

function continueRoam() {
  if (!state.resultOpen) return;
  closeResult();
  state.finished = false;
  state.finishing = false;
  state.mode = 'freeroam';
  state.goal = null;
  state.paused = false;
  state.speed = 16;
  state.hits = 0;
  state.offroadTime = 0;
  state.runTime = 0;
  state.maxSpeed = state.speed;
  state.runStamps = [];
  state.milestonesPassed = 0;
  state.result = null;
  finishGate.visible = false;
  document.body.classList.remove('paused');
  document.body.classList.remove('trip-on');
  refreshTouchLabels();
  refreshHud();
  showToast(T('toast.roam'));
}

function renderPostcardToNewCanvas(summary, width = 1080, height = 1350) {
  const out = document.createElement('canvas');
  // 同步渲染当前 3D 画面再合成，规避 preserveDrawingBuffer:false 下异步导出空白
  renderer.render(scene, camera);
  renderPostcard({ canvas: out, sceneCanvas: renderer.domElement, summary, width, height, lang });
  return out;
}

function downloadCanvasBlob(canvasEl, filename) {
  return new Promise((resolve) => {
    if (!canvasEl || typeof canvasEl.toBlob !== 'function') {
      resolve(false);
      return;
    }
    canvasEl.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve(true);
      } catch {
        resolve(false);
      }
    }, 'image/png');
  });
}

// 拍照模式导出：即用当前里程/用时/邮戳信息（未抵达也能生成明信片）
function livePhotoSummary() {
  return {
    mode: state.mode === 'challenge' ? 'challenge' : 'daily',
    routeDate: state.routeDate,
    seed: state.seed,
    distance: Math.round(state.dist),
    timeSec: state.runTime,
    maxSpeed: state.maxSpeed,
    hits: state.hits,
    offroadTime: state.offroadTime,
    stars: computeStars({ completed: true, hits: state.hits, offroadTime: state.offroadTime }),
    badges: [],
    stamps: [...state.runStamps],
    weather: state.weather,
    wind: state.wind,
    encounter: state.encounter,
  };
}

// 同步渲染当前 3D 画面 → 套用风格滤镜（Canvas filter）→ 叠加色调/暗角/颗粒/相框
function renderStyledPhotoCanvas(styleId, { frame = true } = {}) {
  const style = getPhotoStyle(styleId);
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const out = document.createElement('canvas');
  const w = Math.max(1, src.width || 1);
  const h = Math.max(1, src.height || 1);
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  ctx.save();
  if (style.filter && style.filter !== 'none') ctx.filter = style.filter;
  ctx.drawImage(src, 0, 0, w, h);
  ctx.restore();
  applyPhotoStyle(ctx, w, h, style.id, { frame });
  return out;
}

async function savePhotoPostcard() {
  if (!state.photoMode) return false;
  const styleId = state.photoStyle;
  const summary = livePhotoSummary();
  const cover = renderStyledPhotoCanvas(styleId, { frame: false });
  const out = document.createElement('canvas');
  renderPostcard({ canvas: out, sceneCanvas: cover, summary, width: 1080, height: 1350, lang });
  const ok = await downloadCanvasBlob(out, postcardFilename(summary));
  showPhotoHint(ok ? T('photo.saved') : T('photo.fail'), 2200);
  return ok;
}

async function savePhotoShot() {
  if (!state.photoMode) return false;
  const styleId = state.photoStyle;
  const out = renderStyledPhotoCanvas(styleId, { frame: true });
  const ok = await downloadCanvasBlob(out, photoShotFilename(livePhotoSummary(), styleId));
  showPhotoHint(ok ? T('photo.savedShot') : T('photo.fail'), 2200);
  return ok;
}

function downloadPostcardBlob(summary) {
  return downloadCanvasBlob(renderPostcardToNewCanvas(summary, 1080, 1350), postcardFilename(summary));
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 尝试 execCommand 兜底 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

savePostcardBtn.addEventListener('click', async () => {
  if (!state.result) return;
  savePostcardBtn.disabled = true;
  const ok = await downloadPostcardBlob(state.result.summary);
  savePostcardBtn.disabled = false;
  resultHintEl.textContent = ok ? T('result.hint.saved') : T('result.hint.saveFail');
});

copyLinkBtn.addEventListener('click', async () => {
  if (!state.result) return;
  const { summary, shareUrl } = state.result;
  const ok = await copyText(buildShareText(summary, shareUrl, lang));
  resultHintEl.textContent = ok
    ? T('result.hint.copied')
    : T('result.hint.copyFail', { url: shareUrl });
});

shareBtn.addEventListener('click', async () => {
  if (!state.result) return;
  const { summary, shareUrl } = state.result;
  const text = buildShareText(summary, shareUrl, lang);
  const title = `Road of the Day · ${T('trip.daily')}`;
  try {
    const out = renderPostcardToNewCanvas(summary, 1080, 1350);
    const blob = await new Promise((res) => out.toBlob(res, 'image/png'));
    const file = blob ? new File([blob], postcardFilename(summary), { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
    } else {
      await navigator.share({ title, text, url: shareUrl });
    }
    resultHintEl.textContent = T('result.hint.shared');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    resultHintEl.textContent = T('result.hint.shareFail');
  }
});

retryBtn.addEventListener('click', () => {
  // 同一条路再来一局
  closeResult();
  beginRun();
});

newRoadBtn.addEventListener('click', () => {
  closeResult();
  state.mode = 'freeroam';
  state.goal = null;
  state.seed = randomSeed();
  state.routeDate = todayUTC8();
  try {
    history.replaceState(null, '', location.pathname);
  } catch {
    /* file:// 等环境忽略 */
  }
  beginRun();
});

roamBtn.addEventListener('click', continueRoam);

langBtn.addEventListener('click', () => {
  lang = lang === 'zh' ? 'en' : 'zh';
  profile.settings.lang = lang;
  saveProfile(storage, profile);
  applyLanguage();
});

// ---------- 输入事件 ----------
window.addEventListener('keydown', (e) => {
  if (state.guideOpen) {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      nextGuideStep();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      finishGuide();
    }
    return;
  }
  if (state.photoMode) {
    switch (e.code) {
      case 'Escape': case 'KeyP': e.preventDefault(); closePhoto(); break;
      case 'ArrowLeft': case 'KeyA': e.preventDefault(); nudgePhoto({ yaw: 0.06 }); break;
      case 'ArrowRight': case 'KeyD': e.preventDefault(); nudgePhoto({ yaw: -0.06 }); break;
      case 'ArrowUp': case 'KeyW': e.preventDefault(); nudgePhoto({ height: 0.14 }); break;
      case 'ArrowDown': case 'KeyS': e.preventDefault(); nudgePhoto({ height: -0.14 }); break;
      case 'Equal': case 'NumpadAdd': e.preventDefault(); nudgePhoto({ zoom: -0.05 }); break;
      case 'Minus': case 'NumpadSubtract': e.preventDefault(); nudgePhoto({ zoom: 0.05 }); break;
      case 'KeyC': toggleCamera(); break;
      case 'KeyR': toggleRadio(); break;
      case 'KeyM': toggleMute(); break;
      default: break;
    }
    return;
  }
  if (state.collectionOpen || state.garageOpen || state.settingsOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      if (state.collectionOpen) closeCollection();
      else if (state.garageOpen) closeGarage();
      else closeSettings();
    }
    return;
  }
  if (state.resultOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      continueRoam();
    }
    return;
  }
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': keys.left = true; break;
    case 'ArrowRight': case 'KeyD': keys.right = true; break;
    case 'ArrowUp': case 'KeyW': keys.up = true; e.preventDefault(); break;
    case 'ArrowDown': case 'KeyS': keys.down = true; e.preventDefault(); break;
    case 'Space': e.preventDefault(); togglePause(); break;
    case 'KeyC': toggleCamera(); break;
    case 'KeyH': toggleHud(); break;
    case 'KeyM': toggleMute(); break;
    case 'KeyR': toggleRadio(); break;
    case 'KeyP': togglePhoto(); break;
    case 'Enter': start(); break;
    default: break;
  }
});
window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': keys.left = false; break;
    case 'ArrowRight': case 'KeyD': keys.right = false; break;
    case 'ArrowUp': case 'KeyW': keys.up = false; break;
    case 'ArrowDown': case 'KeyS': keys.down = false; break;
    default: break;
  }
});
window.addEventListener('blur', () => {
  keys.left = keys.right = keys.up = keys.down = false;
  drag.id = null;
  drag.steer = 0;
  if (state.started && !state.paused && !state.finished && !state.guideOpen && !state.resultOpen && !state.photoMode) {
    togglePause();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.started && !state.paused && !state.finished && !state.guideOpen && !state.resultOpen && !state.photoMode) {
    togglePause();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.photoMode) {
    photoDrag.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (photoDrag.pointers.size === 2) photoDrag.pinchDist = photoPinchDistance();
    document.body.classList.add('photo-grab');
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    return;
  }
  drag.id = e.pointerId;
  drag.startX = e.clientX;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.photoMode) {
    const prev = photoDrag.pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    photoDrag.pointers.set(e.pointerId, cur);
    if (photoDrag.pointers.size >= 2) {
      const d = photoPinchDistance();
      if (photoDrag.pinchDist > 0 && d > 0) {
        state.photoView = nudgePhotoView(state.photoView, { zoom: (photoDrag.pinchDist - d) * 0.002 });
      }
      photoDrag.pinchDist = d;
      return;
    }
    state.photoView = photoViewFromDrag(state.photoView, cur.x - prev.x, cur.y - prev.y, Math.max(1, window.innerWidth));
    return;
  }
  if (drag.id !== e.pointerId) return;
  drag.steer = THREE.MathUtils.clamp((e.clientX - drag.startX) / 80, -1, 1);
});
canvas.addEventListener('wheel', (e) => {
  if (!state.photoMode) return;
  e.preventDefault();
  state.photoView = photoViewFromWheel(state.photoView, e.deltaY);
}, { passive: false });
const endDrag = (e) => {
  if (state.photoMode) {
    photoDrag.pointers.delete(e.pointerId);
    if (photoDrag.pointers.size < 2) photoDrag.pinchDist = 0;
    if (photoDrag.pointers.size === 0) document.body.classList.remove('photo-grab');
    return;
  }
  if (drag.id !== e.pointerId) return;
  drag.id = null;
  drag.steer = 0;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

startBtn.addEventListener('click', start);
randomBtn.addEventListener('click', () => {
  if (state.started) return;
  state.mode = 'freeroam';
  state.goal = null;
  state.seed = randomSeed();
  state.routeDate = todayUTC8();
  try {
    history.replaceState(null, '', location.pathname);
  } catch {
    /* file:// 等环境忽略 */
  }
  start();
});
guideSkipBtn.addEventListener('click', finishGuide);
guideNextBtn.addEventListener('click', nextGuideStep);

// ---------- 触屏按钮（仅触屏设备可见；桌面端走键盘） ----------
function bindHold(id, key) {
  const el = document.getElementById(id);
  const down = (e) => { e.preventDefault(); keys[key] = true; };
  const up = () => { keys[key] = false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindHold('tUp', 'up');
bindHold('tDown', 'down');
document.getElementById('tCam').addEventListener('click', toggleCamera);
document.getElementById('tHud').addEventListener('click', toggleHud);
document.getElementById('wpExit').addEventListener('click', toggleHud);
touchPhotoBtn.addEventListener('click', togglePhoto);
touchMuteBtn.addEventListener('click', toggleMute);
touchPauseBtn.addEventListener('click', togglePause);
photoExitBtn.addEventListener('click', closePhoto);
photoPostcardBtn.addEventListener('click', savePhotoPostcard);
photoShotBtn.addEventListener('click', savePhotoShot);

// 初始状态：应用本地设置、语言与开始页，并把车与相机摆到起点
applyMuted(profile.settings.muted);
applyRadio(profile.radio);
applyLanguage();
resetWorld();

// ---------- 环境过渡 ----------
function approachPalette(target, dt) {
  const k = 1 - Math.exp(-dt * 2.4);
  skyUniforms.topColor.value.lerp(target.top, k);
  skyUniforms.horizonColor.value.lerp(target.horizon, k);
  skyUniforms.sunColor.value.lerp(target.sun, k);
  fog.color.lerp(target.fog, k);
  fog.near += (target.fogNear - fog.near) * k;
  fog.far += (target.fogFar - fog.far) * k;
  hemi.color.lerp(target.hemiSky, k);
  hemi.groundColor.lerp(target.hemiGround, k);
  hemi.intensity += (target.hemiInt - hemi.intensity) * k;
  sunLight.color.lerp(target.sun, k);
  sunLight.intensity += (target.dirInt - sunLight.intensity) * k;
  for (const m of cloudMats) m.color.lerp(target.cloud, k);
}

// ---------- 碰撞：实体阻挡（正面撞停 / 侧面刮挡）与软障碍 ----------
function triggerHit(power) {
  const p = Math.min(1, Math.max(0, power));
  state.hits++;
  state.hitPower = Math.max(state.hitPower, p);
  state.hitTimer = 0.38;
  audio.crash(p);
}

function resolveCollisions(dt) {
  let ds = state.dist;
  let dl = state.lane;
  let front = false;
  let sideBlock = 0; // +1 障碍在右（被向左推），-1 障碍在左（被向右推）
  let sideImpact = 0;

  for (const chunk of chunks) {
    const list = chunk.colliders;
    if (!list || !list.length) continue;
    if (chunk.startS > ds + 40 || chunk.startS + CHUNK_LEN < ds - 40) continue;
    for (const c of list) {
      if (c.kind === 'wall') {
        // 连续墙（田园木栅栏）：横向阻挡，沿墙滑擦
        if (ds + CAR_HL < c.s0 || ds - CAR_HL > c.s1) continue;
        const pen = c.side * (dl + c.side * CAR_HW) - c.off;
        if (pen > 0) {
          dl -= c.side * pen;
          sideBlock = c.side;
          sideImpact = Math.max(sideImpact, c.side * state.vLat);
        }
      } else if (c.kind === 'circle') {
        // 圆形障碍（岩石/灯杆/仙人掌/电线杆/地标立柱/里程碑）
        if (c.s + c.r + CAR_HL < ds || c.s - c.r - CAR_HL > ds) continue;
        const cs = Math.min(ds + CAR_HL, Math.max(ds - CAR_HL, c.s));
        const cl = Math.min(dl + CAR_HW, Math.max(dl - CAR_HW, c.off));
        const dS = c.s - cs;
        const dL = c.off - cl;
        const d2 = dS * dS + dL * dL;
        if (d2 >= c.r * c.r) continue;
        let pushS = 0;
        let pushL = 0;
        if (d2 < 1e-6) {
          // 圆心已落入车身矩形：按较浅的轴退出
          const ovS = CAR_HL - Math.abs(c.s - ds) + c.r;
          const ovL = CAR_HW - Math.abs(c.off - dl) + c.r;
          if (ovS <= ovL) pushS = -Math.sign(c.s - ds || 1) * ovS;
          else pushL = -Math.sign(c.off - dl || 1) * ovL;
        } else {
          const d = Math.sqrt(d2);
          const k = (c.r - d) / d;
          pushS = -dS * k;
          pushL = -dL * k;
        }
        ds += pushS;
        dl += pushL;
        if (Math.abs(pushS) >= Math.abs(pushL)) {
          if (pushS < 0) front = true;
        } else if (pushL !== 0) {
          sideBlock = pushL < 0 ? 1 : -1;
          sideImpact = Math.max(sideImpact, sideBlock === 1 ? state.vLat : -state.vLat);
        }
      } else if (c.kind === 'box') {
        // 矩形障碍（城市建筑）
        const minS = c.s - c.hl;
        const maxS = c.s + c.hl;
        const minL = c.off - c.hw;
        const maxL = c.off + c.hw;
        const ovS = Math.min(ds + CAR_HL, maxS) - Math.max(ds - CAR_HL, minS);
        if (ovS <= 0) continue;
        const ovL = Math.min(dl + CAR_HW, maxL) - Math.max(dl - CAR_HW, minL);
        if (ovL <= 0) continue;
        if (ovL < ovS) {
          if (dl < c.off) { dl -= ovL; sideBlock = 1; }
          else { dl += ovL; sideBlock = -1; }
          sideImpact = Math.max(sideImpact, sideBlock === 1 ? state.vLat : -state.vLat);
        } else if (ds < c.s) {
          ds -= ovS;
          front = true;
        } else {
          ds += ovS;
        }
      }
    }
  }

  if (front) {
    if (state.speed > 4 && !state.frontBlocked && state.hitCooldown <= 0) {
      triggerHit(state.speed / 42);
      state.hitCooldown = 0.45;
    }
    state.speed = 0;
  }
  if (sideBlock !== 0) {
    // 朝障碍方向的速度清零，靠障碍摩擦减速
    if (sideBlock === 1) state.vLat = Math.min(state.vLat, 0);
    else state.vLat = Math.max(state.vLat, 0);
    state.speed = Math.max(9, state.speed - 9 * dt);
    if (sideImpact > 2 && state.hitCooldown <= 0) {
      triggerHit(Math.min(0.7, sideImpact / 8));
      state.hitCooldown = 0.5;
    }
  }

  const maxLane = sectionAt(ds + 4).type === 'tunnel' ? 4.4 : 6.2;
  dl = Math.min(maxLane, Math.max(-maxLane, dl));
  state.dist = ds;
  state.lane = dl;
  state.frontBlocked = front;

  // 软障碍（灌木/麦穗/野花）：可碾过，仅轻微减速；每丛首次碾过计入 softCrush 成就
  let softHit = false;
  for (const chunk of chunks) {
    const list = chunk.soft;
    if (!list || !list.length) continue;
    if (chunk.startS > state.dist + 10 || chunk.startS + CHUNK_LEN < state.dist - 10) continue;
    for (const c of list) {
      if (Math.abs(c.s - state.dist) > CAR_HL + c.r) continue;
      if (Math.abs(c.off - state.lane) > CAR_HW + c.r) continue;
      softHit = true;
      if (!c.crushed) {
        c.crushed = true;
        state.softHits++;
      }
    }
  }
  state.softHit = softHit;
  if (softHit) state.speed = Math.max(11, state.speed - 5 * dt);

  // 撞击提示胶囊显示状态
  const showCrash = state.hitTimer > 0 || front;
  if (showCrash !== state.crashShown) {
    state.crashShown = showCrash;
    document.body.classList.toggle('crash', showCrash);
  }
}

// ---------- 小车姿态与相机 ----------
function poseCarAndCamera(dt) {
  const dist = state.dist;
  const sec = sectionAt(dist + 6);
  const offroad = state.offroad;

  // 小车姿态（驶出路面时贴地形并颠簸）
  const cx = centerX(dist);
  const carX = cx + state.lane;
  const slope = roadSlope(dist);
  const absLane = Math.abs(state.lane);
  const groundY = absLane > ROAD_HALF ? groundHeight(sec.type, dist, absLane, state.lane > 0 ? 1 : -1) : 0;
  const bump = offroad ? Math.min(1, (absLane - EDGE) / 1.5) * (0.45 + state.speed / 60) : 0;
  car.position.set(
    carX,
    0.02 + groundY
      + 0.018 * Math.sin(state.time * 11) * (state.speed / 24)
      + Math.sin(state.time * 43) * 0.035 * bump
      + Math.sin(state.time * 33) * 0.02 * (state.softHit ? 1 : 0),
    0,
  );
  car.rotation.y = -Math.atan(slope);
  car.rotation.z = -state.steer * 0.045 + Math.sin(state.time * 31) * 0.018 * bump;
  car.rotation.x = 0.01 * Math.sin(state.time * 7) + Math.sin(state.time * 37) * 0.012 * bump;
  // 灯光骨架与车身同姿态（独立于 car，车头视角隐藏车身也不影响照明）
  carLights.position.copy(car.position);
  carLights.rotation.copy(car.rotation);
  // 主驾座舱与车身同姿态（独立于 car，第一人称隐藏外观车身仍显示引擎盖/仪表台）
  carCockpit.position.copy(car.position);
  carCockpit.rotation.copy(car.rotation);

  // 相机
  const portrait = camera.aspect < 0.8;
  // 车头视角（camMode 1）在拍照模式下临时切换为追尾基准，保证车身可见且环绕枢轴正确
  const chaseCam = state.camMode === 0 || state.photoMode;
  if (chaseCam) {
    if (portrait) {
      camera.position.set(carX + (centerX(dist + 7) - cx) * 0.35, 3.6, 10.2);
      lookTarget.set(carX + (centerX(dist + 24) - cx) * 0.45, 1.4, -24);
    } else if (offroad) {
      // 驶出路面时镜头锚定车身、弯道预判减半，避免车被甩出画面
      camera.position.set(carX + (centerX(dist + 7) - cx) * 0.3, 2.95, 7.4);
      lookTarget.set(carX + (centerX(dist + 26) - cx) * 0.5, 1.35, -26);
    } else {
      camera.position.set(
        cx + state.lane * 0.82 + (centerX(dist + 7) - cx) * 0.85,
        2.95,
        7.4,
      );
      lookTarget.set(centerX(dist + 26) + state.lane * 0.55, 1.35, -26);
    }
    car.visible = true;
    carCockpit.visible = false;
  } else {
    // 主驾引擎盖视角：左舵眼位随车身姿态变换，透过引擎盖/雨刷/A 柱看向前方
    const view = cockpitSpec || driverViewSpec(getCarModel(profile.carModel));
    driveEye.set(view.eye.x, view.eye.y, view.eye.z).applyEuler(car.rotation).add(car.position);
    camera.position.copy(driveEye);
    lookTarget.set(
      centerX(dist + view.lookAhead) + state.lane * 0.6,
      driveEye.y - view.lookDrop,
      -view.lookAhead,
    );
    car.visible = false;
    carCockpit.visible = true;
  }
  // 拍照模式：以车身为枢轴 360° 环绕/缩放/调高度，并按地形与隧道空间约束相机
  if (state.photoMode) {
    const orb = orbitPhotoView({
      pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      look: { x: lookTarget.x, y: lookTarget.y, z: lookTarget.z },
      pivot: { x: carX, y: getCarModel(profile.carModel).pivotY, z: 0 },
      view: state.photoView,
    });
    const span = tunnelSpanAt(dist);
    const fixed = constrainPhotoCamera(orb, {
      dist,
      centerX,
      groundHeight,
      sectionTypeAt: (s) => sectionAt(s).type,
      carInTunnel: sectionAt(dist).type === 'tunnel',
      tunnelStart: span ? span.start : null,
      tunnelEnd: span ? span.end : null,
    });
    camera.position.set(fixed.pos.x, fixed.pos.y, fixed.pos.z);
    lookTarget.set(fixed.look.x, fixed.look.y, fixed.look.z);
  }
  camera.lookAt(lookTarget);
  // 主驾视角跟随车身侧倾/颠簸（追尾与拍照模式镜头保持稳定）
  if (!chaseCam && cockpitSpec) camera.rotateZ(car.rotation.z * cockpitSpec.rollFollow);
  if (offroad && !state.photoMode && !lowSpecEnabled) {
    camera.position.x += Math.sin(state.time * 47) * 0.04 * bump;
    camera.position.y += Math.sin(state.time * 39) * 0.03 * bump;
  }
  if (state.hitTimer > 0 && !state.photoMode && !lowSpecEnabled) {
    // 撞击震屏：幅度随撞击力度与剩余时间衰减
    const k = (state.hitTimer / 0.38) * state.hitPower;
    camera.position.x += Math.sin(state.time * 91) * 0.22 * k;
    camera.position.y += Math.cos(state.time * 73) * 0.16 * k;
  }
  const baseFov = portrait ? 68 : 56;
  const speedFov = (state.photoMode || lowSpecEnabled) ? 0 : ((state.speed - 10) / 32) * (portrait ? 12 : 16);
  const targetFov = baseFov + speedFov;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();

  // 天空、太阳跟随相机
  sky.position.copy(camera.position);
  sunLight.position.set(camera.position.x + 55, 110, camera.position.z - 70);
  sunLight.target.position.set(camera.position.x, 0, camera.position.z - 20);
}

// ---------- 每帧更新 ----------
function update(dt) {
  state.time += dt;
  state.runTime += dt;
  if (state.hitCooldown > 0) state.hitCooldown = Math.max(0, state.hitCooldown - dt);
  if (state.hitTimer > 0) {
    state.hitTimer = Math.max(0, state.hitTimer - dt);
    if (state.hitTimer === 0) state.hitPower = 0;
  }

  // 方向与速度
  const steerTarget = THREE.MathUtils.clamp(keySteer() + drag.steer, -1, 1);
  state.steer += (steerTarget - state.steer) * Math.min(1, dt * 7);
  const spInput = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  if (spInput !== 0) {
    state.speed = THREE.MathUtils.clamp(state.speed + spInput * 13 * state.accelMul * dt, 10, 42);
  }

  // 横向动力学：玩家转向 + 弯道离心力 + 阻尼；冲出路面会被路肩拖慢
  const curv = roadCurvature(state.dist + 4);
  state.curv = curv;
  const offLane = state.offroad;
  state.vLat += (state.steer * STEER_ACC - curv * state.speed * state.speed * CENTRIFUGAL) * dt;
  state.vLat -= state.vLat * Math.min(1, dt * (offLane ? LAT_DAMP_OFF : LAT_DAMP));
  state.lane += state.vLat * dt;
  const maxLane = sectionAt(state.dist + 4).type === 'tunnel' ? 4.4 : 6.2;
  if (state.lane > maxLane) { state.lane = maxLane; state.vLat = Math.min(state.vLat, 0); }
  else if (state.lane < -maxLane) { state.lane = -maxLane; state.vLat = Math.max(state.vLat, 0); }
  const offroad = Math.abs(state.lane) > EDGE;
  state.offroad = offroad;
  if (offroad) {
    state.offroadTime += dt;
    const depth = Math.min(1, (Math.abs(state.lane) - EDGE) / (maxLane - EDGE));
    state.speed = Math.max(9, state.speed - (9 + 9 * depth) * dt);
  }
  if (offroad !== state.offroadClass) {
    state.offroadClass = offroad;
    document.body.classList.toggle('offroad', offroad);
    if (offroad) audio.bump();
  }
  if (state.speed > state.maxSpeed) state.maxSpeed = state.speed;

  // 前进，然后做碰撞解算（实体会把车推回 / 挡停）
  state.dist += state.speed * dt;
  resolveCollisions(dt);
  if (state.goal != null && state.dist >= state.goal) {
    state.dist = state.goal;
    state.speed = 0;
    state.finishing = true;
  }
  const dist = state.dist;

  // 五风景邮戳：进入对应风景带自动点亮（每局必得五枚；自由漫游不计）
  if (state.goal != null) {
    const stampType = sectionAt(dist + 4).type;
    if (STAMP_ORDER.includes(stampType) && !state.runStamps.includes(stampType)) {
      state.runStamps.push(stampType);
      showToast(T('toast.stamp', { name: T(`stamp.${stampType}Full`) }));
      audio.chime('stamp');
    }
  }

  // 里程碑：跨过 500m 整数里程时提示
  if (state.goal != null) {
    const passed = Math.min(Math.floor(dist / 500), Math.floor(state.goal / 500));
    if (passed > state.milestonesPassed) {
      state.milestonesPassed = passed;
      const meters = passed * 500;
      const label = meters >= 1000
        ? `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 1)} km`
        : `${meters} m`;
      showToast(T('toast.milestone', {
        label,
        tail: state.goal - meters <= 300 ? T('toast.milestone.finish') : T('toast.milestone.keep'),
      }));
      audio.chime('milestone');
    }
  }

  // 路段滚动与回收
  scrollChunks(dist);

  // 天空 / 雾 / 光照过渡：看前方 6m 所在的路段
  const sec = sectionAt(dist + 6);
  state.biomeType = sec.type;
  approachPalette(weatherTarget(sec.type), dt);

  // 车轮、姿态、相机与终点门
  state.wheelSpin -= (state.speed / 0.37) * dt;
  for (const w of wheels) w.rotation.x = state.wheelSpin;
  poseCarAndCamera(dt);
  updateFinishGate();

  advanceClouds(dt);
  tickHud(dt);

  // 抵达终点：完成结算（先摆好相机与终点门，再同步截图）
  if (state.finishing) {
    state.finishing = false;
    finishRun();
  }
}

// 路段块跟随里程滚动，后方驶过的块回收到最前方重建
function scrollChunks(dist) {
  for (const c of chunks) {
    c.group.position.z = -(c.startS - dist);
    if (c.startS < dist - 30) rebuildChunk(c, c.startS + CHUNK_COUNT * CHUNK_LEN);
  }
}

// 云缓慢后退并回收
function advanceClouds(dt) {
  for (const sp of clouds) {
    const p = sp.position;
    p.z += state.speed * dt * 0.35;
    p.x += dt * 0.4;
    if (p.z > 45) {
      p.z -= 600;
      p.x = (Math.random() * 2 - 1) * 280;
      p.y = 46 + Math.random() * 70;
      const sx = 60 + Math.random() * 70;
      sp.scale.set(sx, sx * 0.5, 1);
    } else if (p.x > 320) {
      p.x = -320;
    }
  }
}

// HUD（约每 0.12s 刷新一次 DOM）
function tickHud(dt) {
  state.hudTimer += dt;
  if (state.hudTimer > 0.12) {
    state.hudTimer = 0;
    refreshHud();
  }
}

// ---------- 开始页动态巡航（attract mode） ----------
// 未点开始前也让车沿公路匀速前进、轻微摆动车道并滚动世界：背景保持动态
function updateAttract(dt) {
  state.time += dt;
  const step = attractStep(state.dist, state.time, dt);
  state.dist = step.dist;
  state.lane = step.lane;
  state.steer = step.steer;
  state.speed = ATTRACT_TUNING.speed;
  const dist = state.dist;

  scrollChunks(dist);
  const sec = sectionAt(dist + 6);
  state.biomeType = sec.type;
  approachPalette(weatherTarget(sec.type), dt);

  state.wheelSpin -= (state.speed / 0.37) * dt;
  for (const w of wheels) w.rotation.x = state.wheelSpin;
  poseCarAndCamera(dt);

  advanceClouds(dt);
  tickHud(dt);
}

// ---------- 主循环 ----------
let lastT = 0;
let bootReady = false;
let frames = 0;
let fpsElapsed = 0;
function tick(now) {
  const rawDt = lastT ? (now - lastT) / 1000 : 0.016;
  lastT = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const active = state.started && !state.paused && !state.finished && !state.guideOpen && !state.photoMode;
  const attract = !state.started && !state.photoMode && !state.guideOpen && !state.resultOpen;
  if (active) {
    update(dt);
    updateExhaust(dt);
  } else if (attract) {
    updateAttract(dt);
    updateExhaust(dt);
  } else if (state.photoMode) {
    poseCarAndCamera(dt);
    stepPhotoBackdrop();
  }
  syncWeatherFx();
  updateHeadlights(dt);
  updateBrakes(dt);
  // 尾气只在运行中显示（暂停/拍照/结算冻结画面时不显示定格粒子），并按画布像素高度换算点精灵粒径
  exhaustPoints.visible = (active || attract) && !lowSpecEnabled && exhaustParticles.length > 0;
  exhaustMat.uniforms.uHeight.value = renderer.domElement.height;
  updateWeather(dt);
  audio.update(dt, { speed: state.speed, biome: state.biomeType, paused: !active });
  renderer.render(scene, camera);
  // 首帧渲染完成后淡出启动画面，露出已就绪的 3D 场景与开始页
  if (!bootReady) {
    bootReady = true;
    document.body.classList.add('ready');
  }

  frames++;
  fpsElapsed += rawDt;
  if (fpsElapsed >= 0.5) {
    state.fps = frames / fpsElapsed;
    frames = 0;
    fpsElapsed = 0;
    // 自动低配：未手动选择且连续低帧率时开启（不落盘，用户可在设置中手动固定）
    if (profile.lowSpec === null && !lowSpecEnabled && active && document.visibilityState !== 'hidden') {
      if (state.fps > 0 && state.fps < LOW_SPEC.fpsThreshold) state.lowFpsStreak += 1;
      else state.lowFpsStreak = 0;
      if (shouldAutoEnableLowSpec({ pref: profile.lowSpec, lowSpec: lowSpecEnabled, fps: state.fps, lowStreak: state.lowFpsStreak })) {
        applyLowSpec(true);
        if (!state.lowSpecAutoNotified) {
          state.lowSpecAutoNotified = true;
          showToast(T('toast.lowSpecAuto'), 2600);
        }
      }
    }
  }
}
renderer.setAnimationLoop(tick);

// ---------- 调试钩子（供浏览器验证用） ----------
window.__road = {
  state,
  get profile() { return profile; },
  get info() {
    const flakeSkin = normalizeFlakeSkin(profile.flakeSkin);
    return {
      dist: Math.round(state.dist),
      speed: Math.round(state.speed * 3.6),
      biome: PALETTES[sectionAt(state.dist + 6).type].name,
      lane: Number(state.lane.toFixed(2)),
      vLat: Number(state.vLat.toFixed(2)),
      curv: Number(state.curv.toFixed(4)),
      offroad: state.offroad,
      frontBlocked: state.frontBlocked,
      softHit: state.softHit,
      hits: state.hits,
      camMode: state.camMode,
      fov: Number(camera.fov.toFixed(1)),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      fps: Math.round(state.fps),
      mode: state.mode,
      lang,
      weather: state.weather,
      wind: state.wind,
      accelMul: state.accelMul,
      encounter: state.encounter,
      seed: state.seed,
      routeDate: state.routeDate,
      goal: state.goal,
      runTime: Number(state.runTime.toFixed(2)),
      offroadTime: Number(state.offroadTime.toFixed(2)),
      maxSpeed: Math.round(state.maxSpeed * 3.6),
      stamps: state.runStamps.length,
      softHits: state.softHits,
      carPaint: profile.carPaint,
      carModel: normalizeCarModel(profile.carModel),
      carSkin: hasCarSkin(profile.carSkin),
      carSkinApplied: Boolean(paintMats.body.map && paintMats.roof.map),
      flakeKind: flakeSkin.kind,
      flakeValue: flakeSkin.kind === 'preset' ? flakeSkin.value : flakeSkin.kind,
      flakeAlways: flakeSkin.always,
      flakeShape: flakePlan.shape,
      flakeSize: flakePlan.size,
      flakeColor: flakePlan.color,
      flakeTexture: flakeTextureKey,
      weatherFx: resolveWeatherFx({ weather: state.weather, biome: state.biomeType, skin: flakeSkin }).source,
      achievements: Object.keys(profile.achievements || {}).length,
      collectionOpen: state.collectionOpen,
      garageOpen: state.garageOpen,
      settingsOpen: state.settingsOpen,
      photoMode: state.photoMode,
      photoBackdrop: photoChunks.filter((c) => c.group.visible).length,
      photoStyle: state.photoStyle,
      photoView: {
        yaw: Number(state.photoView.yaw.toFixed(3)),
        zoom: Number(state.photoView.zoom.toFixed(3)),
        height: Number(state.photoView.height.toFixed(3)),
      },
      lowSpec: lowSpecEnabled,
      headlights: {
        on: headlightsOn(state.weather, state.biomeType),
        fade: Number(beamFade.toFixed(3)),
        intensity: Number((spotLights[0] ? spotLights[0].intensity : 0).toFixed(1)),
        spots: spotLights.length,
        poolVisible: beamPool.visible,
        poolOpacity: Number(beamPool.material.opacity.toFixed(3)),
        volumeVisible: beamVolumes.length > 0 && beamVolumes[0].visible,
        volumeOpacity: Number(beamVolumeMat.opacity.toFixed(3)),
        range: activeLightSpec ? activeLightSpec.range : 0,
        poolLength: activeLightSpec ? activeLightSpec.pool.length : 0,
        lampHeight: activeLightSpec ? activeLightSpec.lampHeight : 0,
      },
      brakes: {
        braking,
        fade: Number(brakeFade.toFixed(3)),
        lamps: brakeLamps.length,
        tailColor: `#${paintMats.tail.color.getHexString()}`,
        lampColor: `#${paintMats.brake.color.getHexString()}`,
      },
      exhaust: {
        tips: exhaustTipsLocal.length,
        particles: exhaustParticles.length,
        visible: exhaustPoints.visible,
        intensity: Number(exhaustIntensity({
          speed: state.speed, accelerating: keys.up, weather: state.weather, lowSpec: lowSpecEnabled,
        }).toFixed(3)),
      },
      cockpit: {
        visible: carCockpit.visible,
        meshes: carCockpit.children.length,
        eye: cockpitSpec ? { ...cockpitSpec.eye } : null,
      },
      pixelRatio: Number(renderer.getPixelRatio().toFixed(2)),
      rainCount: activeRainCount,
      snowCount: activeSnowCount,
      rainVisible: rain.visible,
      snowVisible: snow.visible,
      radio: audio.radioOn,
      radioStation: audio.station,
      muted: audio.muted,
      started: state.started,
      paused: state.paused,
      guideOpen: state.guideOpen,
      finished: state.finished,
      resultOpen: state.resultOpen,
      result: state.result,
    };
  },
  jump(s) {
    state.dist = s;
    // 调试用瞬移：按新里程重新铺满路段块（正常前进不会用到）
    const base = Math.round(s / CHUNK_LEN) * CHUNK_LEN - CHUNK_LEN;
    chunks.forEach((c, i) => rebuildChunk(c, base + i * CHUNK_LEN));
    if (state.photoMode) buildPhotoBackdrop();
    else clearPhotoBackdrop();
  },
  setSpeed(v) { state.speed = v; },
  start,
  beginRun,
  finishRun,
  continueRoam,
  shareBaseUrl,
  openCollection,
  closeCollection,
  openGarage,
  closeGarage,
  choosePaint,
  chooseCarModel,
  applyPaint,
  setCarSkin,
  clearCarSkin,
  setFlakeSkin,
  setFlakePreset,
  toggleFlakeAlways,
  resetFlakeSkin,
  openSettings,
  closeSettings,
  toggleRadio,
  toggleMute,
  toggleLowSpec,
  setLowSpec(on) {
    profile.lowSpec = Boolean(on);
    saveProfile(storage, profile);
    state.lowFpsStreak = 0;
    applyLowSpec(profile.lowSpec);
    return lowSpecEnabled;
  },
  openPhoto,
  closePhoto,
  togglePhoto,
  setPhotoStyle,
  nudgePhoto,
  savePhotoShot,
  savePhotoPostcard,
  photoShotDataUrl(styleId = state.photoStyle, frame = true) {
    return renderStyledPhotoCanvas(styleId, { frame }).toDataURL('image/png');
  },
  audio,
  scene,
  chunks,
  renderer,
  camera,
  carCockpit,
  exhaustPoints,
};
