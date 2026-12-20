import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_MODELS, DEFAULT_CAR_MODEL, getCarModel, normalizeCarModel, worldFaceUVs, groupCarParts,
} from '../src/cars.js';
import { hasKey } from '../src/i18n.js';

test('内置四款车型：默认轿车，非法值回退，且都有中英文案', () => {
  assert.deepEqual([...CAR_MODELS], ['sedan', 'suv', 'sports', 'offroad']);
  assert.equal(DEFAULT_CAR_MODEL, 'sedan');
  for (const id of CAR_MODELS) {
    const def = getCarModel(id);
    assert.equal(def.id, id);
    assert.ok(hasKey('zh', `car.${id}`) && hasKey('en', `car.${id}`), `缺车型名: ${id}`);
    assert.ok(hasKey('zh', `car.${id}.desc`) && hasKey('en', `car.${id}.desc`), `缺车型描述: ${id}`);
  }
  assert.equal(normalizeCarModel('suv'), 'suv');
  assert.equal(normalizeCarModel('sports'), 'sports');
  assert.equal(normalizeCarModel('offroad'), 'offroad');
  assert.equal(normalizeCarModel('tank'), 'sedan');
  assert.equal(normalizeCarModel(null), 'sedan');
  assert.equal(normalizeCarModel(42), 'sedan');
  assert.equal(getCarModel('nope').id, 'sedan');
  assert.equal(getCarModel().id, 'sedan');
});

test('车型部件结构完整：四轮、双尾灯、双前灯、可贴图车体，尺寸差异合理', () => {
  const defs = Object.fromEntries(CAR_MODELS.map((id) => [id, getCarModel(id)]));
  for (const def of Object.values(defs)) {
    assert.ok(Array.isArray(def.parts) && def.parts.length >= 10, `${def.id} 部件过少`);
    const mats = new Set(def.parts.map((p) => p.m));
    for (const m of ['body', 'roof', 'cabin', 'wheel', 'tail']) {
      assert.ok(mats.has(m), `${def.id} 缺少材质 ${m}`);
    }
    assert.equal(def.parts.filter((p) => p.tag === 'wheel').length, 4, `${def.id} 轮子数量`);
    assert.ok(def.parts.filter((p) => p.m === 'tail').length >= 2, `${def.id} 尾灯数量`);
    assert.ok(def.parts.filter((p) => p.tag === 'head').length >= 2, `${def.id} 前灯数量`);
    for (const p of def.parts) {
      assert.ok(Array.isArray(p.g) && p.g.length >= 2, `${def.id} 几何格式`);
      assert.ok(['box', 'cyl', 'plane', 'trap'].includes(p.g[0]), `${def.id} 未知几何 ${p.g[0]}`);
      assert.ok(Array.isArray(p.p) && p.p.length === 3, `${def.id} 位置格式`);
      for (const v of p.p) assert.ok(Number.isFinite(v), `${def.id} 位置需为数值`);
      if (p.g[0] === 'trap') {
        assert.equal(p.g.length, 6, `${def.id} 梯形棱柱参数 [w,h,bottomD,topD,offsetZ]`);
        for (const v of p.g.slice(1, 5)) assert.ok(Number.isFinite(v) && v > 0, `${def.id} 梯形尺寸需为正数`);
        assert.ok(Number.isFinite(p.g[5]), `${def.id} 梯形顶部偏移需为数值`);
      } else {
        for (const v of p.g.slice(1)) assert.ok(Number.isFinite(v) && v > 0, `${def.id} 几何尺寸需为正数`);
      }
      if (p.r != null) {
        assert.ok(Array.isArray(p.r) && p.r.length === 3, `${def.id} 旋转格式`);
      }
    }
    assert.ok(def.pivotY > 1 && def.pivotY < 2, `${def.id} 拍照枢轴高度`);
    assert.ok(def.height > 1, `${def.id} 车高`);
    assert.ok(def.wheelRadius > 0.25 && def.wheelRadius < 0.6, `${def.id} 轮径`);
    for (const part of ['body', 'roof']) {
      const r = def.skinRepeat[part];
      assert.ok(Array.isArray(r) && r.length === 2 && r[0] > 0 && r[1] > 0, `${def.id} 贴图重复参数`);
    }
  }
  // 造型差异：SUV / 越野车更高，跑车更低趴；SUV / 越野车轮径更大
  assert.ok(defs.suv.height > defs.sedan.height);
  assert.ok(defs.offroad.height > defs.sedan.height);
  assert.ok(defs.sports.height < defs.sedan.height);
  assert.ok(defs.suv.wheelRadius > defs.sports.wheelRadius);
  assert.ok(defs.offroad.wheelRadius > defs.sedan.wheelRadius);
  const body = defs.sedan.parts.find((p) => p.m === 'body');
  assert.ok(body && body.g[0] === 'box');
});

test('四款车型具备完整汽车细节：常显大灯/格栅/保险杠/后视镜/玻璃座舱/车牌/排气/轮眉', () => {
  const defs = Object.fromEntries(CAR_MODELS.map((id) => [id, getCarModel(id)]));
  for (const def of Object.values(defs)) {
    const byTag = (tag) => def.parts.filter((p) => p.tag === tag);
    const heads = byTag('head');
    assert.ok(heads.length >= 2, `${def.id} 缺少常显前大灯`);
    for (const h of heads) {
      assert.equal(h.m, 'head', `${def.id} 前大灯应使用 head 材质`);
      assert.ok(h.p[2] < -1, `${def.id} 前大灯应在车头`);
    }
    // 前大灯本体常显；地面光束单独作为天气部件，二者不能混在同一 tag
    const beams = def.parts.filter((p) => p.m === 'beam' || p.tag === 'beam');
    assert.equal(beams.length, 1, `${def.id} 光束部件数量`);
    assert.equal(beams[0].tag, 'beam');
    assert.equal(beams[0].m, 'beam');
    assert.ok(byTag('grille').length >= 1, `${def.id} 缺少前格栅`);
    assert.ok(byTag('bumper').length >= 2, `${def.id} 缺少前后保险杠`);
    assert.equal(byTag('mirror').length, 2, `${def.id} 需要左右后视镜`);
    const glass = byTag('glass');
    assert.ok(glass.some((p) => p.g[0] === 'trap' && p.m === 'cabin'), `${def.id} 缺少倾斜玻璃座舱`);
    assert.ok(byTag('plate').length >= 2, `${def.id} 缺少前后车牌`);
    assert.ok(byTag('exhaust').length >= 1, `${def.id} 缺少排气`);
    assert.equal(byTag('arch').length, 4, `${def.id} 缺少四轮轮眉`);
    assert.ok(byTag('tail').length >= 2, `${def.id} 尾灯数量`);
    assert.ok(def.parts.filter((p) => p.m === 'body').length >= 2, `${def.id} 车身覆盖件过少`);
    // 车轮外沿不能被后视镜/轮眉内收吞掉，且前大灯左右对称
    assert.ok(heads.some((h) => h.p[0] < 0) && heads.some((h) => h.p[0] > 0), `${def.id} 前大灯需左右对称`);
  }
  assert.ok(getCarModel('sports').parts.some((p) => p.tag === 'wing'), '跑车保留固定尾翼');
  assert.ok(getCarModel('offroad').parts.some((p) => p.tag === 'spare'), '越野车保留外挂备胎');
});

test('groupCarParts 按容器+材质合批：静态件合并、车轮/光束/行李架独立，整车 draw call 大幅减少', () => {
  for (const id of CAR_MODELS) {
    const def = getCarModel(id);
    const grouped = groupCarParts(def.parts);
    // 所有部件恰好归类一次，不丢件
    const total = grouped.merged.reduce((n, b) => n + b.parts.length, 0)
      + grouped.wheels.length + grouped.beam.length;
    assert.equal(total, def.parts.length, `${id} 合批分组丢件`);
    // 车轮 4 只保持独立（需随车速滚动），地面光束独立（受天气控制）
    assert.equal(grouped.wheels.length, 4, `${id} 车轮应保持 4 个独立部件`);
    assert.ok(grouped.wheels.every((p) => p.tag === 'wheel'), `${id} 车轮桶混入非车轮`);
    assert.equal(grouped.beam.length, 1, `${id} 光束应单独 1 件`);
    assert.equal(grouped.beam[0].tag, 'beam');
    // 每个合并桶只含同一容器、同一材质，且桶名唯一
    const keys = new Set();
    for (const b of grouped.merged) {
      assert.ok(b.group === 'body' || b.group === 'rack', `${id} 未知容器 ${b.group}`);
      const key = `${b.group}:${b.material}`;
      assert.ok(!keys.has(key), `${id} 合并桶重复 ${key}`);
      keys.add(key);
      assert.ok(b.parts.length >= 1);
      for (const p of b.parts) {
        assert.equal(p.m, b.material, `${id} 桶内材质不一致`);
        assert.notEqual(p.tag, 'wheel', `${id} 车轮不应进合并桶`);
        assert.notEqual(p.tag, 'beam', `${id} 光束不应进合并桶`);
        assert.notEqual(p.m, 'beam', `${id} 光束材质不应进合并桶`);
        assert.equal(b.group === 'rack', p.tag === 'rack', `${id} 行李架与车身混桶`);
      }
    }
    // 静态车身按材质合并后桶数 = 实际用到的材质种类（远少于 40+ 个独立部件）
    const bodyParts = def.parts.filter((p) => p.tag !== 'wheel' && p.tag !== 'beam' && p.tag !== 'rack' && p.m !== 'beam');
    const bodyBuckets = grouped.merged.filter((b) => b.group === 'body');
    assert.equal(
      bodyBuckets.length,
      new Set(bodyParts.map((p) => p.m)).size,
      `${id} 车身应按材质各合并为一桶`,
    );
    assert.ok(bodyBuckets.length <= 9, `${id} 车身材质桶过多: ${bodyBuckets.length}`);
    // 整车 draw call 估算：合并桶 + 车轮（轮胎 + 轮毂 2 个）+ 光束，须 ≤ 18
    const drawCalls = grouped.merged.length + grouped.wheels.length * 2 + grouped.beam.length;
    assert.ok(drawCalls <= 18, `${id} 合批后整车 draw call 应 ≤ 18，实际 ${drawCalls}`);
  }
  // 空/非法输入安全
  assert.deepEqual(groupCarParts([]), { merged: [], wheels: [], beam: [] });
  assert.deepEqual(groupCarParts(null), { merged: [], wheels: [], beam: [] });
});

test('worldFaceUVs 按真实长宽高给出六面 UV 尺度，避免一张图整面拉伸', () => {
  const uv = worldFaceUVs(1.95, 0.52, 4.3);
  assert.equal(uv.length, 6);
  // BoxGeometry 面顺序：+x, -x, +y, -y, +z, -z（宽 x、高 y、长 z）
  assert.deepEqual(uv[0], [4.3, 0.52]);
  assert.deepEqual(uv[1], [4.3, 0.52]);
  assert.deepEqual(uv[2], [4.3, 1.95]);
  assert.deepEqual(uv[3], [4.3, 1.95]);
  assert.deepEqual(uv[4], [1.95, 0.52]);
  assert.deepEqual(uv[5], [1.95, 0.52]);
  // 非法尺寸回退为 1，不产生 0 / 负 UV
  const safe = worldFaceUVs(0, -2, NaN);
  assert.equal(safe.length, 6);
  for (const face of safe) assert.deepEqual(face, [1, 1]);
});
