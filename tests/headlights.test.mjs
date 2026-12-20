import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIGHT_TUNING, headlightsOn, headlightSpec, poolHalfWidth, poolRowDistances, poolAlpha, spotIntensity,
  beamVolumeSpec, beamVolumeAlpha, beamVolumeShown,
} from '../src/headlights.js';
import { CAR_MODELS, getCarModel } from '../src/cars.js';

test('headlightsOn：隧道内任何天气都开灯，露天只在黄昏/雨/雾开灯', () => {
  for (const weather of ['clear', 'dusk', 'mist', 'rain', 'snow']) {
    assert.equal(headlightsOn(weather, 'tunnel'), true, `隧道 ${weather}`);
  }
  assert.equal(headlightsOn('dusk', 'meadow'), true);
  assert.equal(headlightsOn('rain', 'city'), true);
  assert.equal(headlightsOn('mist', 'mountain'), true);
  assert.equal(headlightsOn('clear', 'meadow'), false);
  assert.equal(headlightsOn('snow', 'desert'), false);
  // 未知天气不误开
  assert.equal(headlightsOn('unknown', 'city'), false);
  assert.equal(headlightsOn(undefined, undefined), false);
});

test('headlightSpec：灯位取自 head 部件且左右对称；四车型照射距离/光池范围各不相同', () => {
  const specs = Object.fromEntries(CAR_MODELS.map((id) => [id, headlightSpec(getCarModel(id))]));
  for (const [id, spec] of Object.entries(specs)) {
    const def = getCarModel(id);
    const heads = def.parts.filter((p) => p.tag === 'head');
    assert.equal(spec.lamps.length, 2, `${id} 应有左右两盏灯`);
    const [l, r] = spec.lamps;
    assert.ok(l.x < 0 && r.x > 0 && Math.abs(l.x + r.x) < 1e-6, `${id} 灯位左右对称`);
    assert.ok(Math.abs(l.y - heads[0].p[1]) < 1e-6 && Math.abs(l.z - heads[0].p[2]) < 1e-6, `${id} 灯位取自 head 部件`);
    // 光池从大灯前方极近处起步（几乎贴住保险杠，避免灯下断层）
    assert.ok(spec.pool.nearDistance > Math.abs(l.z), `${id} 光池不应压在机舱内`);
    assert.ok(spec.pool.nearDistance - Math.abs(l.z) <= 0.1, `${id} 光池近端应贴近大灯`);
    assert.ok(spec.pool.farDistance > spec.pool.nearDistance + 8, `${id} 光池长度`);
    assert.ok(spec.pool.farWidth > spec.pool.nearWidth, `${id} 光池应近窄远宽`);
    assert.ok(spec.range > spec.pool.length, `${id} 聚光灯射程应比地面光池更远`);
    assert.ok(spec.intensity > 0 && spec.angle > 0 && spec.penumbra > 0 && spec.decay > 0);
    // 瞄准点落在灯前约半个光池长度的地面，压低光束让近地也进入锥内
    const aimAhead = spec.pool.length * 0.5;
    assert.ok(Math.abs(spec.target.z + Math.abs(l.z) + aimAhead) < 1e-6, `${id} 瞄准点应在灯前半个光池处`);
    assert.ok(spec.target.y <= 0.2);
    assert.ok(spec.penumbra <= 0.45, `${id} 半影应收窄，让近地进入全亮区`);
    // 真实聚光灯的地面全亮起点须落在车头 2.8m 内，与近端高亮光池衔接
    const axisDown = Math.atan2(spec.lampHeight - spec.target.y, aimAhead);
    const inner = spec.angle * (1 - spec.penumbra);
    const fullReach = spec.lampHeight / Math.tan(inner + axisDown);
    assert.ok(fullReach > 0.5 && fullReach <= 2.8, `${id} 地面全亮起点 ${fullReach.toFixed(2)}m 过远`);
  }
  // 车型差异：越野/SUV 灯位更高、照得更远；跑车最低趴、射程最短、光束更宽
  assert.ok(specs.offroad.lampHeight > specs.suv.lampHeight);
  assert.ok(specs.suv.lampHeight > specs.sedan.lampHeight);
  assert.ok(specs.sedan.lampHeight > specs.sports.lampHeight);
  assert.ok(specs.offroad.range > specs.suv.range);
  assert.ok(specs.suv.range > specs.sedan.range);
  assert.ok(specs.sedan.range > specs.sports.range);
  assert.ok(specs.offroad.pool.length > specs.suv.pool.length);
  assert.ok(specs.suv.pool.length > specs.sedan.pool.length);
  assert.ok(specs.sedan.pool.length > specs.sports.pool.length);
  assert.ok(specs.sports.angle > specs.suv.angle, '跑车低灯位光束更宽');
  assert.ok(specs.offroad.intensity > specs.sedan.intensity);
  assert.ok(specs.sports.intensity < specs.sedan.intensity);
  // 非法车型兜底，不产生 NaN
  const fallback = headlightSpec(null);
  assert.equal(fallback.lamps.length, 2);
  for (const v of [fallback.range, fallback.angle, fallback.intensity, fallback.pool.length]) {
    assert.ok(Number.isFinite(v) && v > 0);
  }
});

test('poolRowDistances / poolHalfWidth：光池分段单调递增，宽度近窄远宽并限制在 [0,1]', () => {
  const spec = headlightSpec(getCarModel('sedan'));
  const rows = poolRowDistances(spec);
  assert.equal(rows.length, LIGHT_TUNING.rows + 1);
  assert.ok(Math.abs(rows[0] - spec.pool.nearDistance) < 1e-6);
  assert.ok(Math.abs(rows[rows.length - 1] - spec.pool.farDistance) < 1e-6);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i] > rows[i - 1], '分段应沿前进方向递增');
  assert.ok(Math.abs(poolHalfWidth(0, spec) - spec.pool.nearWidth / 2) < 1e-6);
  assert.ok(Math.abs(poolHalfWidth(1, spec) - spec.pool.farWidth / 2) < 1e-6);
  assert.ok(poolHalfWidth(0.5, spec) > poolHalfWidth(0, spec));
  // 越界输入钳制，不出现负宽
  assert.equal(poolHalfWidth(-2, spec), poolHalfWidth(0, spec));
  assert.equal(poolHalfWidth(3, spec), poolHalfWidth(1, spec));
});

test('poolAlpha：贴近灯头即高亮并沿距离衰减，双灯热区从灯位向远端展开，边缘羽化', () => {
  // 横向两端与纵向两端都淡出到 0，避免出现贴图硬边矩形
  for (const u of [0, 0.2, 0.6, 1]) {
    assert.equal(poolAlpha(u, 0), 0);
    assert.equal(poolAlpha(u, 1), 0);
  }
  assert.equal(poolAlpha(0, 0.5), 0);
  assert.equal(poolAlpha(1, 0.5), 0);
  // 近端 2% 处就已高亮（灯前约 0.3m，消除灯下断层），随后沿纵向衰减
  assert.ok(poolAlpha(0.02, 0.2) > 0.8, '近端 2% 处应已高亮');
  assert.ok(poolAlpha(0.02, 0.2) >= poolAlpha(0.12, 0.2));
  assert.ok(poolAlpha(0.12, 0.2) > poolAlpha(0.45, 0.2));
  assert.ok(poolAlpha(0.45, 0.2) > poolAlpha(0.85, 0.2));
  // 双峰热区：近端对准大灯位置（v≈0.2 / 0.8），远端向 0.32 / 0.68 展开
  assert.ok(poolAlpha(0.05, 0.2) > poolAlpha(0.05, 0.5));
  assert.ok(poolAlpha(0.05, 0.8) > poolAlpha(0.05, 0.5));
  assert.ok(poolAlpha(0.05, 0.2) > poolAlpha(0.05, 0.32), '近端热区应贴近灯位而不是偏内');
  assert.ok(poolAlpha(0.9, 0.308) > poolAlpha(0.9, 0.2), '远端热区应展开到 0.32 / 0.68 附近');
  // 任意采样都在 [0,1] 且越界/NaN 安全
  for (const u of [-0.5, 0, 0.1, 0.5, 0.9, 1, 1.5, NaN]) {
    for (const v of [-0.5, 0, 0.5, 1, 1.5, NaN]) {
      const a = poolAlpha(u, v);
      assert.ok(Number.isFinite(a) && a >= 0 && a <= 1, `alpha(${u},${v})=${a}`);
    }
  }
});

test('spotIntensity：低配只保留贴花，聚光灯强度归零；随淡入淡出线性缩放', () => {
  const spec = headlightSpec(getCarModel('sedan'));
  assert.equal(spotIntensity(spec, 1, true), 0);
  assert.equal(spotIntensity(spec, 0.5, true), 0);
  assert.equal(spotIntensity(spec, 0, false), 0);
  assert.equal(spotIntensity(spec, 1, false), spec.intensity);
  assert.ok(Math.abs(spotIntensity(spec, 0.5, false) - spec.intensity * 0.5) < 1e-6);
  assert.equal(spotIntensity(null, 1, false), 0);
  assert.equal(spotIntensity(spec, 2, false), spec.intensity, '淡出系数需钳制到 1');
});

test('beamVolumeSpec：体积光束仅非低配启用，长度/半径随车型光池缩放且在合理范围', () => {
  const spec = headlightSpec(getCarModel('sedan'));
  const vol = beamVolumeSpec(spec, false);
  assert.ok(vol, '正常配置应生成体积光束参数');
  assert.ok(vol.length > 2 && vol.length < spec.pool.length);
  assert.ok(vol.startRadius > 0 && vol.endRadius > vol.startRadius);
  assert.ok(vol.opacity > 0 && vol.opacity < 0.2);
  for (const id of CAR_MODELS) {
    const s = headlightSpec(getCarModel(id));
    const v = beamVolumeSpec(s, false);
    assert.ok(v && v.length > 0 && v.length < s.pool.length, `${id} 体积光束长度应在光池范围内`);
    assert.ok(v.endRadius > v.startRadius, `${id} 体积光束应近窄远宽`);
  }
  assert.equal(beamVolumeSpec(spec, true), null, '低配不显示体积光束');
  assert.equal(beamVolumeSpec(null, false), null);
});

test('beamVolumeAlpha：灯口处快速起亮、向远端渐隐、越界与 NaN 安全', () => {
  assert.equal(beamVolumeAlpha(0), 0);
  assert.equal(beamVolumeAlpha(1), 0);
  assert.equal(beamVolumeAlpha(-1), 0);
  assert.equal(beamVolumeAlpha(2), 0);
  assert.ok(beamVolumeAlpha(0.04) > 0.75, '靠近灯口亮度应高');
  assert.ok(beamVolumeAlpha(0.1) > beamVolumeAlpha(0.4));
  assert.ok(beamVolumeAlpha(0.4) > beamVolumeAlpha(0.8));
  assert.ok(beamVolumeAlpha(0.5) < 0.2, '中后段快速衰减，避免追尾视角出现灰雾团');
  for (const t of [-1, 0, 0.05, 0.3, 0.7, 1, 2, NaN]) {
    const a = beamVolumeAlpha(t);
    assert.ok(Number.isFinite(a) && a >= 0 && a <= 1, `alpha(${t})=${a}`);
  }
});

test('beamVolumeShown：低配或第一人称隐藏体积光束，其余情况显示', () => {
  assert.equal(beamVolumeShown(false, false), true);
  assert.equal(beamVolumeShown(true, false), false);
  assert.equal(beamVolumeShown(false, true), false);
  assert.equal(beamVolumeShown(true, true), false);
});
