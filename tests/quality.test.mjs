import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOW_SPEC, detectDeviceLowSpec, resolveLowSpec, pixelRatioFor, scaledCount, shouldAutoEnableLowSpec,
} from '../src/quality.js';

test('LOW_SPEC 参数处于合理区间', () => {
  assert.ok(LOW_SPEC.maxDpr > 0 && LOW_SPEC.maxDpr <= 1);
  assert.ok(LOW_SPEC.particleScale >= 0.25 && LOW_SPEC.particleScale <= 0.6);
  assert.ok(LOW_SPEC.fpsThreshold >= 20 && LOW_SPEC.fpsThreshold <= 30);
  assert.ok(LOW_SPEC.fpsSamples >= 2 && LOW_SPEC.fpsSamples <= 5);
});

test('detectDeviceLowSpec 按设备内存、核心数与省流模式判断', () => {
  assert.equal(detectDeviceLowSpec({}), false);
  assert.equal(detectDeviceLowSpec(null), false);
  assert.equal(detectDeviceLowSpec({ deviceMemory: 8, hardwareConcurrency: 8 }), false);
  assert.equal(detectDeviceLowSpec({ deviceMemory: 2 }), true);
  assert.equal(detectDeviceLowSpec({ deviceMemory: 1 }), true);
  assert.equal(detectDeviceLowSpec({ deviceMemory: '2' }), true);
  assert.equal(detectDeviceLowSpec({ deviceMemory: 2.5 }), false);
  assert.equal(detectDeviceLowSpec({ hardwareConcurrency: 2 }), true);
  assert.equal(detectDeviceLowSpec({ deviceMemory: 8, hardwareConcurrency: 1 }), true);
  assert.equal(detectDeviceLowSpec({ saveData: true }), true);
  assert.equal(detectDeviceLowSpec({ saveData: false, deviceMemory: 4 }), false);
  assert.equal(detectDeviceLowSpec({ deviceMemory: null, hardwareConcurrency: undefined }), false);
  assert.equal(detectDeviceLowSpec({ deviceMemory: NaN, hardwareConcurrency: -1 }), false);
});

test('resolveLowSpec：手动偏好优先，自动值由环境检测决定', () => {
  assert.equal(resolveLowSpec(true, { deviceMemory: 8 }), true);
  assert.equal(resolveLowSpec(false, { deviceMemory: 1, saveData: true }), false);
  assert.equal(resolveLowSpec(null, { deviceMemory: 1 }), true);
  assert.equal(resolveLowSpec(null, { deviceMemory: 8, hardwareConcurrency: 8 }), false);
  assert.equal(resolveLowSpec(undefined, { hardwareConcurrency: 2 }), true);
  assert.equal(resolveLowSpec('auto', { saveData: true }), true);
});

test('pixelRatioFor：常规按设备与宽度封顶，低配封顶为 maxDpr', () => {
  assert.equal(pixelRatioFor(false, 2, 375), 1.5);
  assert.equal(pixelRatioFor(false, 2, 1280), 1.75);
  assert.equal(pixelRatioFor(false, 1.25, 1280), 1.25);
  assert.equal(pixelRatioFor(false, 1, 375), 1);
  assert.equal(pixelRatioFor(true, 2, 1280), 1);
  assert.equal(pixelRatioFor(true, 3, 375), 1);
  assert.equal(pixelRatioFor(true, 0.8, 1280), 0.8);
  assert.equal(pixelRatioFor(false, NaN, 1280), 1);
  assert.equal(pixelRatioFor(false, 0, 1280), 1);
  assert.equal(pixelRatioFor(true, -2, 375), 1);
});

test('scaledCount：低配按比例降低雨雪粒子数量且至少保留 1', () => {
  assert.equal(scaledCount(300, false), 300);
  assert.equal(scaledCount(360, false), 360);
  assert.equal(scaledCount(300, true), Math.round(300 * LOW_SPEC.particleScale));
  assert.equal(scaledCount(360, true), Math.round(360 * LOW_SPEC.particleScale));
  assert.ok(scaledCount(360, true) < 360);
  assert.equal(scaledCount(0, true), 0);
  assert.equal(scaledCount(-5, false), 0);
  assert.equal(scaledCount(NaN, false), 0);
  assert.equal(scaledCount(1, true), 1);
});

test('shouldAutoEnableLowSpec：仅自动模式下连续低帧才触发', () => {
  const low = LOW_SPEC.fpsThreshold - 4;
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: false, fps: low, lowStreak: LOW_SPEC.fpsSamples }), true);
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: false, fps: low, lowStreak: LOW_SPEC.fpsSamples - 1 }), false);
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: false, fps: LOW_SPEC.fpsThreshold + 10, lowStreak: 9 }), false);
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: false, fps: 0, lowStreak: 9 }), false);
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: false, fps: NaN, lowStreak: 9 }), false);
  // 手动关闭或已开启时不再自动切换
  assert.equal(shouldAutoEnableLowSpec({ pref: false, lowSpec: false, fps: low, lowStreak: 9 }), false);
  assert.equal(shouldAutoEnableLowSpec({ pref: true, lowSpec: false, fps: low, lowStreak: 9 }), false);
  assert.equal(shouldAutoEnableLowSpec({ pref: null, lowSpec: true, fps: low, lowStreak: 9 }), false);
  assert.equal(shouldAutoEnableLowSpec({}), false);
});
