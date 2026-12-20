import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXHAUST_TUNING, exhaustTips, exhaustIntensity, exhaustSpawnInterval,
} from '../src/exhaust.js';
import { getCarModel } from '../src/cars.js';

test('exhaustTips 从车型排气管提取尾口坐标与半径：四车型数量/布局与排气管一致', () => {
  const sedan = exhaustTips(getCarModel('sedan'));
  const suv = exhaustTips(getCarModel('suv'));
  const sports = exhaustTips(getCarModel('sports'));
  const offroad = exhaustTips(getCarModel('offroad'));
  assert.equal(sedan.length, 1);
  assert.equal(suv.length, 2);
  assert.equal(sports.length, 2);
  assert.equal(offroad.length, 1);
  for (const tip of [...sedan, ...suv, ...sports, ...offroad]) {
    assert.ok(Number.isFinite(tip.x) && Number.isFinite(tip.y) && Number.isFinite(tip.z));
    assert.ok(tip.r > 0.02 && tip.r < 0.08);
    assert.ok(tip.z > 2.2, '尾口应在车尾后端');
  }
  // 轿车右单出
  assert.ok(sedan[0].x > 0.3);
  // SUV 双边对称
  assert.ok(suv[0].x < 0 && suv[1].x > 0);
  assert.ok(Math.abs(suv[0].x + suv[1].x) < 1e-9);
  assert.equal(suv[0].y, suv[1].y);
  // 跑车中置双出
  assert.ok(sports.every((t) => Math.abs(t.x) < 0.25));
  assert.ok(Math.abs(sports[0].x + sports[1].x) < 1e-9);
  // 越野车右后高置
  assert.ok(offroad[0].x > 0.4 && offroad[0].y >= 0.5);
  // 深色内腔口比外管端面略突出，作为尾气发射点
  assert.ok(Math.abs(sedan[0].z - 2.394) < 1e-6);
  assert.ok(Math.abs(sedan[0].r - 0.056 * 0.72) < 1e-6);
});

test('exhaustTips 优先内腔口、回退外管，非法输入安全', () => {
  const def = {
    parts: [
      { g: ['cyl', 0.05, 0.05, 0.2, 8], m: 'trim', p: [-0.5, 0.4, 2.2], r: [Math.PI / 2, 0, 0], tag: 'exhaust' },
      { g: ['cyl', 0.05, 0.05, 0.2, 8], m: 'trim', p: [0.5, 0.4, 2.2], r: [Math.PI / 2, 0, 0], tag: 'exhaust' },
      { g: ['cyl', 0.03, 0.03, 0.204, 10], m: 'exhaustDark', p: [0.5, 0.4, 2.302], r: [Math.PI / 2, 0, 0], tag: 'exhaustTip' },
    ],
  };
  const tips = exhaustTips(def);
  assert.equal(tips.length, 1, '有内腔口时只取内腔口');
  assert.equal(tips[0].x, 0.5);
  assert.ok(Math.abs(tips[0].z - (2.302 + 0.102)) < 1e-9);
  assert.equal(tips[0].r, 0.03);
  // 无内腔口回退到外管
  const outerOnly = {
    parts: [
      { g: ['box', 0.22, 0.1, 0.08], m: 'exhaust', p: [0.6, 0.4, 2.3], tag: 'exhaust' },
      { g: ['cyl', 0.06, 0.06, 0.18, 10], m: 'exhaust', p: [-0.6, 0.4, 2.3], r: [Math.PI / 2, 0, 0], tag: 'exhaust' },
    ],
  };
  const fallback = exhaustTips(outerOnly);
  assert.equal(fallback.length, 2);
  assert.equal(fallback[0].r, 0.05, '矩形罩取短边一半作为半径');
  assert.ok(Math.abs(fallback[0].z - 2.34) < 1e-9);
  assert.equal(fallback[1].r, 0.06);
  assert.ok(Math.abs(fallback[1].z - 2.39) < 1e-9);
  // 非法输入
  assert.deepEqual(exhaustTips(null), []);
  assert.deepEqual(exhaustTips(undefined), []);
  assert.deepEqual(exhaustTips({}), []);
  assert.deepEqual(exhaustTips({ parts: 'nope' }), []);
  assert.deepEqual(exhaustTips({ parts: [{ tag: 'exhaust', g: ['cyl', 0.05], p: [0, 0, 2] }] }), []);
  assert.deepEqual(exhaustTips({ parts: [{ tag: 'exhaust', g: ['cyl', 0.05, 0.05, 0.18], p: [0, 0, NaN] }] }), []);
});

test('exhaustIntensity 怠速/加速/车速/天气/低配强度模型合理', () => {
  const cruise = exhaustIntensity({ speed: 24, accelerating: false, weather: 'clear' });
  const fast = exhaustIntensity({ speed: 40, accelerating: false, weather: 'clear' });
  const slow = exhaustIntensity({ speed: 10, accelerating: false, weather: 'clear' });
  const accel = exhaustIntensity({ speed: 24, accelerating: true, weather: 'clear' });
  const snow = exhaustIntensity({ speed: 24, accelerating: false, weather: 'snow' });
  assert.ok(cruise > 0.05 && cruise < 0.8);
  assert.ok(slow > fast, '低速时尾气更明显');
  assert.ok(accel > cruise, '加速时尾气更浓');
  assert.ok(snow > cruise, '雪天尾气更明显');
  assert.ok(accel > 0.5);
  assert.ok(snow <= 1 && accel <= 1);
  // 低配关闭尾气
  assert.equal(exhaustIntensity({ speed: 24, accelerating: true, weather: 'snow', lowSpec: true }), 0);
  // 范围钳制与非法速度安全
  assert.equal(exhaustIntensity({ speed: 1, accelerating: true, weather: 'snow' }), 1);
  assert.ok(exhaustIntensity({ speed: 999 }) >= 0);
  assert.ok(exhaustIntensity({ speed: NaN }) > 0);
  assert.ok(exhaustIntensity() > 0);
  const low = exhaustIntensity({ speed: 42, accelerating: false, weather: 'clear' });
  assert.ok(low >= 0 && low <= 1);
});

test('exhaustSpawnInterval 间隔随强度收窄，非法强度安全', () => {
  assert.equal(exhaustSpawnInterval(0), Infinity);
  assert.equal(exhaustSpawnInterval(-0.5), Infinity);
  assert.equal(exhaustSpawnInterval(NaN), Infinity);
  assert.equal(exhaustSpawnInterval(Infinity), Infinity);
  assert.equal(exhaustSpawnInterval(undefined), Infinity);
  assert.equal(exhaustSpawnInterval(1), EXHAUST_TUNING.intervalMin);
  const mid = exhaustSpawnInterval(0.5);
  assert.ok(mid > EXHAUST_TUNING.intervalMin && mid < EXHAUST_TUNING.intervalMax);
  assert.ok(exhaustSpawnInterval(0.9) < exhaustSpawnInterval(0.1));
  assert.equal(exhaustSpawnInterval(2), EXHAUST_TUNING.intervalMin);
  assert.ok(exhaustSpawnInterval(0.0001) <= EXHAUST_TUNING.intervalMax);
});

test('EXHAUST_TUNING 参数合法：粒子上限、寿命、尺寸、透明度与颜色', () => {
  const t = EXHAUST_TUNING;
  assert.ok(Number.isInteger(t.maxParticles) && t.maxParticles >= 16 && t.maxParticles <= 64);
  assert.ok(t.lifeMin > 0 && t.lifeMin < t.lifeMax);
  assert.ok(t.intervalMin > 0 && t.intervalMin < t.intervalMax);
  assert.ok(t.backSpeedMin > 0 && t.backSpeedMin < t.backSpeedMax);
  assert.ok(t.riseSpeed > 0);
  assert.ok(t.spreadX > 0 && t.spreadZ > 0);
  assert.ok(t.sizeMin > 0 && t.sizeMin < t.sizeMax);
  assert.ok(t.alpha > 0 && t.alpha <= 1);
  assert.ok(Number.isInteger(t.color) && t.color >= 0 && t.color <= 0xffffff);
});
