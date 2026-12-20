import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAKE_TUNING, brakeLampSpec, brakeDemand, nextBrakeFade, mixHex, tailBrakeColor, brakeLampColor,
} from '../src/rearlights.js';
import { CAR_MODELS, getCarModel } from '../src/cars.js';

test('brakeLampSpec 为四款车型返回合法高位刹车灯副本，非法数据回退 null', () => {
  for (const id of CAR_MODELS) {
    const def = getCarModel(id);
    const spec = brakeLampSpec(def);
    assert.ok(spec, `${id} 应有高位刹车灯配置`);
    assert.deepEqual(spec.g, def.brake.g);
    assert.deepEqual(spec.p, def.brake.p);
    assert.equal(spec.m, 'brake');
    // 副本隔离：改动返回值不影响车型定义
    spec.g[1] = 99;
    spec.p[0] = 99;
    assert.notEqual(def.brake.g[1], 99);
    assert.notEqual(def.brake.p[0], 99);
  }
  const bad = [
    undefined,
    null,
    {},
    { brake: null },
    { brake: { g: ['cyl', 0.5, 0.5, 0.03], p: [0, 1, 2] } },
    { brake: { g: ['box', 0, 0.04, 0.03], p: [0, 1, 2] } },
    { brake: { g: ['box', 0.5, -1, 0.03], p: [0, 1, 2] } },
    { brake: { g: ['box', 0.5, 0.04, NaN], p: [0, 1, 2] } },
    { brake: { g: ['box', 0.5, 0.04, 0.03], p: [0, 1] } },
    { brake: { g: ['box', 0.5, 0.04, 0.03], p: [0, 1, Infinity] } },
    { brake: { g: ['box', 0.5, 0.04], p: [0, 1, 2] } },
  ];
  for (const def of bad) assert.equal(brakeLampSpec(def), null);
});

test('brakeDemand 汇总刹车输入：踩刹车 / 正面撞停 / 撞击瞬间 / 终点都亮', () => {
  assert.equal(brakeDemand(), false);
  assert.equal(brakeDemand(null), false);
  assert.equal(brakeDemand({}), false);
  assert.equal(brakeDemand({ pressing: false, frontBlocked: false, finished: false, hitTimer: 0 }), false);
  assert.equal(brakeDemand({ pressing: true }), true);
  assert.equal(brakeDemand({ frontBlocked: true }), true);
  assert.equal(brakeDemand({ finished: true }), true);
  assert.equal(brakeDemand({ hitTimer: 0.2 }), true);
  assert.equal(brakeDemand({ hitTimer: 0 }), false);
  assert.equal(brakeDemand({ hitTimer: NaN }), false);
  assert.equal(brakeDemand({ hitTimer: -1 }), false);
});

test('nextBrakeFade 平滑亮灭：亮起快于熄灭、吸附目标、输入安全', () => {
  assert.ok(BRAKE_TUNING.fadeIn > BRAKE_TUNING.fadeOut, '刹车灯应快亮慢灭');
  // 亮起
  const up = nextBrakeFade(0, true, 0.05);
  assert.ok(up > 0 && up < 1);
  assert.ok(Math.abs(up - Math.min(1, 0.05 * BRAKE_TUNING.fadeIn)) < 1e-9);
  // 熄灭慢于亮起
  const down = nextBrakeFade(1, false, 0.05);
  assert.ok(down < 1 && down > 0);
  assert.ok(1 - down < up, '熄灭速度应低于亮起速度');
  assert.ok(Math.abs(down - Math.max(0, 1 - 0.05 * BRAKE_TUNING.fadeOut)) < 1e-9);
  // 接近目标时吸附
  assert.equal(nextBrakeFade(0.998, true, 0.00005), 1);
  assert.equal(nextBrakeFade(0.0015, false, 0.00005), 0);
  // 夹紧与非法输入
  assert.equal(nextBrakeFade(2, true, 0.05), 1);
  assert.equal(nextBrakeFade(-1, false, 0.05), 0);
  assert.equal(nextBrakeFade(NaN, true, 0.05), Math.min(1, 0.05 * BRAKE_TUNING.fadeIn));
  assert.equal(nextBrakeFade(0.5, true, 0), 0.5);
  assert.equal(nextBrakeFade(0.5, true, -1), 0.5);
  // 连续帧：最终到达目标
  let f = 0;
  for (let i = 0; i < 60; i++) f = nextBrakeFade(f, true, 1 / 60);
  assert.equal(f, 1);
  for (let i = 0; i < 120; i++) f = nextBrakeFade(f, false, 1 / 60);
  assert.equal(f, 0);
});

test('mixHex 与刹车灯配色：0/1 端点精确、按比例混合、非法安全', () => {
  assert.equal(mixHex(0x000000, 0xffffff, 0), 0x000000);
  assert.equal(mixHex(0x000000, 0xffffff, 1), 0xffffff);
  assert.equal(mixHex(0x000000, 0xffffff, 0.5), 0x808080);
  assert.equal(mixHex(0xff0000, 0x0000ff, 0.5), 0x800080);
  // 越界钳制 / NaN 视为 0 / 非有限输入安全
  assert.equal(mixHex(0x102030, 0xffffff, 2), 0xffffff);
  assert.equal(mixHex(0x102030, 0xffffff, -1), 0x102030);
  assert.equal(mixHex(0x102030, 0xffffff, NaN), 0x102030);
  assert.equal(mixHex(NaN, 0xffffff, 0), 0x000000);
  const v = mixHex(0x123456, 0xabcdef, 0.3);
  assert.ok(Number.isInteger(v) && v >= 0 && v <= 0xffffff);

  // 尾灯刹车增亮：0 帧保持涂装色，1 帧达到刹车亮色
  for (const base of [0xff4a3a, 0xff4fd8, 0xff5a4a]) {
    assert.equal(tailBrakeColor(base, 0), base);
    assert.equal(tailBrakeColor(base, 1), BRAKE_TUNING.tailColor);
    assert.equal(tailBrakeColor(base, 0.5), mixHex(base, BRAKE_TUNING.tailColor, 0.5));
  }
  assert.equal(brakeLampColor(0), BRAKE_TUNING.lampOffColor);
  assert.equal(brakeLampColor(1), BRAKE_TUNING.lampOnColor);
  assert.equal(brakeLampColor(0.5), mixHex(BRAKE_TUNING.lampOffColor, BRAKE_TUNING.lampOnColor, 0.5));
  assert.ok(BRAKE_TUNING.fadeIn > 0 && BRAKE_TUNING.fadeOut > 0);
});
