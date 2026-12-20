import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVE_TUNING, COCKPIT_DEFS, driverViewSpec, cockpitCowl, cockpitParts } from '../src/driveview.js';
import { CAR_MODELS, getCarModel } from '../src/cars.js';

const SPECS = Object.fromEntries(CAR_MODELS.map((id) => [id, driverViewSpec({ id })]));

test('四款车型各有独立的主驾座舱视图：眼位偏左、位置与引擎盖/仪表台配套', () => {
  assert.deepEqual(Object.keys(COCKPIT_DEFS).sort(), [...CAR_MODELS].sort());
  const eyes = new Set();
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    const def = getCarModel(id);
    assert.equal(v.id, id);
    // 左舵主驾：眼位在车身中线左侧
    assert.ok(v.eye.x < -0.25 && v.eye.x > -0.5, `${id} 主驾眼位 x`);
    assert.ok(v.eye.z > -0.5 && v.eye.z < 1, `${id} 主驾眼位 z`);
    assert.ok(v.eye.y > 0.5 && v.eye.y <= def.height - 0.1, `${id} 眼位应低于车顶`);
    // 引擎盖：贴车头、宽度接近车身
    assert.equal(v.hood.g[0], 'box');
    const [, hw, hh, hd] = v.hood.g;
    assert.ok(hw > 1.5 && hw < 2.05, `${id} 引擎盖宽度`);
    assert.ok(hh >= 0.02 && hh <= 0.05, `${id} 引擎盖厚度`);
    assert.ok(hd >= 0.8 && hd <= 1.6, `${id} 引擎盖长度`);
    assert.ok(v.hood.p[2] < -1, `${id} 引擎盖应在车头`);
    // 视线高于引擎盖 12cm 以上
    const hoodTopY = v.hood.p[1] + hh / 2;
    assert.ok(v.eye.y - hoodTopY >= 0.12, `${id} 视线应高于引擎盖`);
    // 眼位在引擎盖后沿之后
    const hoodRearZ = v.hood.p[2] + hd / 2;
    assert.ok(v.eye.z > hoodRearZ, `${id} 眼位应在引擎盖后沿之后`);
    eyes.add(`${v.eye.x},${v.eye.y},${v.eye.z}`);
    // 仪表台：位于座舱前部（引擎盖后沿与眼位之间）
    assert.equal(v.dash.g[0], 'box');
    assert.ok(v.dash.p[2] > hoodRearZ && v.dash.p[2] < v.eye.z, `${id} 仪表台位置`);
    // 仪表台前沿不遮挡引擎盖下沿视线
    const dashTopY = v.dash.p[1] + v.dash.g[2] / 2;
    const dashFrontZ = v.dash.p[2] - v.dash.g[3] / 2;
    const slope = (v.eye.y - hoodTopY) / (v.eye.z - hoodRearZ);
    const sightY = v.eye.y - slope * (v.eye.z - dashFrontZ);
    assert.ok(dashTopY < sightY, `${id} 仪表台遮挡视线 (${dashTopY} vs ${sightY})`);
    // 雨刷：左右各一支，贴在引擎盖后沿上方
    assert.equal(v.wipers.length, 2);
    assert.ok(v.wipers[0].p[0] < 0 && v.wipers[1].p[0] > 0, `${id} 雨刷左右分布`);
    for (const w of v.wipers) {
      assert.ok(w.p[1] > hoodTopY && w.p[1] - hoodTopY < 0.05, `${id} 雨刷高度`);
      assert.ok(Math.abs(w.p[2] - hoodRearZ) < 0.15, `${id} 雨刷应贴近引擎盖后沿`);
      assert.ok(w.len >= 0.3 && w.len <= 0.6, `${id} 雨刷长度`);
      assert.ok(Number.isFinite(w.rotY));
    }
    // A 柱：左右对称，从舱底斜向车顶，跨过视线高度，头在柱顶后方
    assert.equal(v.pillars.length, 2);
    const [left, right] = v.pillars;
    assert.ok(left.from[0] < 0 && right.from[0] > 0);
    assert.ok(Math.abs(left.from[0] + right.from[0]) < 1e-9);
    assert.ok(Math.abs(left.to[0] + right.to[0]) < 1e-9);
    for (const pl of v.pillars) {
      assert.ok(pl.to[1] > pl.from[1], `${id} A 柱应向上延伸`);
      assert.ok(pl.to[2] > pl.from[2], `${id} A 柱应向后上倾`);
      assert.ok(pl.from[1] <= v.eye.y && v.eye.y <= pl.to[1], `${id} A 柱应跨过视线高度`);
      assert.ok(v.eye.z > pl.to[2], `${id} 头部应在 A 柱顶端后方`);
    }
  }
  assert.equal(eyes.size, 4, '四款车型眼位应各不相同');
});

test('cockpitCowl 补上引擎盖后沿到仪表台前沿的缝隙，避免透过引擎盖下方看到路面', () => {
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    const cowl = cockpitCowl(v);
    assert.ok(cowl, `${id} 应需要补缝`);
    assert.equal(cowl.g[0], 'box');
    const [, cw, ch, cd] = cowl.g;
    const hoodRearZ = v.hood.p[2] + v.hood.g[3] / 2;
    const dashFrontZ = v.dash.p[2] - v.dash.g[3] / 2;
    assert.ok(cd >= dashFrontZ - hoodRearZ, `${id} 补缝长度应覆盖间隙`);
    assert.ok(cw >= v.hood.g[1] * 0.8, `${id} 补缝宽度应接近引擎盖`);
    assert.ok(ch > 0 && ch <= v.hood.g[2] + 1e-9, `${id} 补缝厚度不应超过引擎盖，不抬高机盖线`);
    assert.ok(Math.abs(cowl.p[1] - v.hood.p[1]) < 1e-9);
    assert.ok(cowl.p[2] >= hoodRearZ && cowl.p[2] <= dashFrontZ, `${id} 补缝应落在缝隙之间`);
  }
  // 仪表台前沿已贴上引擎盖后沿时无需补缝；非法输入安全
  assert.equal(cockpitCowl({
    hood: { g: ['box', 1.8, 0.03, 1], p: [0, 1, -1.6] },
    dash: { g: ['box', 2, 0.3, 0.4], p: [-0.3, 0.95, -0.9] },
  }), null);
  assert.equal(cockpitCowl(null), null);
  assert.equal(cockpitCowl(undefined), null);
  assert.equal(cockpitCowl({}), null);
});

test('驾驶视野参数与车型坐姿：跑车最低、越野最高，回退与副本隔离', () => {
  // 眼高排序符合真实驾驶坐姿
  assert.ok(SPECS.sports.eye.y < SPECS.sedan.eye.y);
  assert.ok(SPECS.sedan.eye.y < SPECS.suv.eye.y);
  assert.ok(SPECS.suv.eye.y < SPECS.offroad.eye.y);
  // 通用参数
  assert.ok(DRIVE_TUNING.lookAhead > 10 && DRIVE_TUNING.lookAhead < 80);
  assert.ok(DRIVE_TUNING.lookDrop >= 0 && DRIVE_TUNING.lookDrop < 1);
  assert.ok(DRIVE_TUNING.rollFollow > 0 && DRIVE_TUNING.rollFollow <= 1);
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    assert.equal(v.lookAhead, DRIVE_TUNING.lookAhead);
    assert.equal(v.lookDrop, DRIVE_TUNING.lookDrop);
    assert.equal(v.rollFollow, DRIVE_TUNING.rollFollow);
  }
  // 非法 / 缺失车型回退轿车
  assert.equal(driverViewSpec(null).id, 'sedan');
  assert.equal(driverViewSpec(undefined).id, 'sedan');
  assert.equal(driverViewSpec({ id: 'tank' }).id, 'sedan');
  assert.deepEqual(driverViewSpec({ id: 'nope' }).eye, SPECS.sedan.eye);
  // 返回深拷贝：改动不影响常量与后续调用
  const a = driverViewSpec({ id: 'suv' });
  a.eye.x = 9;
  a.hood.p[0] = 9;
  a.wipers[0].len = 9;
  a.pillars[0].from[1] = 9;
  a.dash.p[1] = 9;
  const b = driverViewSpec({ id: 'suv' });
  assert.notEqual(b.eye.x, 9);
  assert.notEqual(b.hood.p[0], 9);
  assert.notEqual(b.wipers[0].len, 9);
  assert.notEqual(b.pillars[0].from[1], 9);
  assert.notEqual(b.dash.p[1], 9);
  assert.notEqual(COCKPIT_DEFS.suv.eye[0], 9);
});

test('四款车型主驾座舱各有辨识特征件，互相之间一眼可区分', () => {
  const signatures = {
    sedan: ['crease', 'binnacle', 'wheel'],
    suv: ['fender', 'screen', 'roof', 'wheel'],
    sports: ['fender', 'vent', 'binnacle', 'wheel'],
    offroad: ['snorkel', 'latch', 'fender', 'grab', 'roof', 'wheel'],
  };
  const fingerprints = new Set();
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    assert.ok(Array.isArray(v.extras), `${id} 应有额外座舱特征件`);
    const tags = new Set(v.extras.map((e) => e.tag));
    for (const need of signatures[id]) assert.ok(tags.has(need), `${id} 缺少特征件 ${need}`);
    fingerprints.add([...tags].sort().join(','));
    // 每个特征件都是合法部件
    for (const e of v.extras) {
      assert.ok(Array.isArray(e.g) && Array.isArray(e.p), `${id} 特征件结构`);
      assert.ok(['box', 'cyl', 'torus'].includes(e.g[0]), `${id} 特征件几何类型 ${e.g[0]}`);
      assert.ok(e.g.slice(1).every((n) => Number.isFinite(n) && n > 0), `${id} 特征件尺寸应为正数`);
      assert.ok(e.p.length === 3 && e.p.every(Number.isFinite), `${id} 特征件位置`);
      assert.ok(e.p[0] >= -1.1 && e.p[0] <= 1.1, `${id} 特征件不应超出车身宽度`);
      assert.ok(e.p[1] > 0.3 && e.p[1] < 2.3, `${id} 特征件高度合理`);
      assert.ok(['body', 'trim', 'rim'].includes(e.m), `${id} 特征件材质 ${e.m}`);
      assert.ok(typeof e.tag === 'string' && e.tag.length > 0, `${id} 特征件应有标签`);
      if (e.r) assert.ok(Array.isArray(e.r) && e.r.length === 3 && e.r.every(Number.isFinite), `${id} 特征件旋转`);
    }
  }
  assert.equal(fingerprints.size, 4, '四款车型的特征件组合应各不相同');
  // 车身同色特征件（筋线/轮拱隆起）跟随涂装颜色，深色附件与饰件用 trim/rim 固定
  const byTag = (id, tag) => SPECS[id].extras.find((e) => e.tag === tag);
  assert.equal(byTag('sedan', 'crease').m, 'body');
  assert.equal(byTag('suv', 'fender').m, 'body');
  assert.equal(byTag('sports', 'fender').m, 'body');
  assert.equal(byTag('offroad', 'snorkel').m, 'trim');
  assert.equal(byTag('offroad', 'fender').m, 'trim');
  assert.equal(byTag('suv', 'screen').m, 'trim');
  assert.equal(byTag('suv', 'trimline').m, 'rim');
  assert.equal(byTag('sports', 'vent').m, 'trim');
  assert.equal(byTag('offroad', 'grab').m, 'trim');
  // 返回深拷贝：改动特征件不影响常量与后续调用
  const a = driverViewSpec({ id: 'offroad' });
  a.extras[0].p[0] = 9;
  a.extras[0].g[1] = 9;
  assert.notEqual(driverViewSpec({ id: 'offroad' }).extras[0].p[0], 9);
  assert.notEqual(driverViewSpec({ id: 'offroad' }).extras[0].g[1], 9);
});

test('每款车型都有可见的方向盘上沿：位于主驾正前方、高于仪表台顶面', () => {
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    const wheel = v.extras.find((e) => e.tag === 'wheel');
    assert.ok(wheel, `${id} 应有方向盘`);
    assert.equal(wheel.g[0], 'torus');
    const [, R, tube] = wheel.g;
    assert.ok(R >= 0.14 && R <= 0.24, `${id} 方向盘半径`);
    assert.ok(tube >= 0.015 && tube <= 0.04, `${id} 方向盘粗细`);
    assert.ok(Math.abs(wheel.p[0] - v.eye.x) < 0.12, `${id} 方向盘应在主驾正前方`);
    assert.ok(wheel.p[2] < v.eye.z && v.eye.z - wheel.p[2] < 0.85, `${id} 方向盘应在眼前一臂内`);
    const dashTopY = v.dash.p[1] + v.dash.g[2] / 2;
    assert.ok(wheel.p[1] + R * 0.9 > dashTopY, `${id} 方向盘上沿应露出仪表台`);
    const tilt = wheel.r?.[0] ?? 0;
    // 方向盘向后上方倾斜（顶部向车头方向倒）
    assert.ok(tilt < 0 && tilt > -0.7, `${id} 方向盘倾角`);
  }
});

test('cockpitParts 按材质分桶并带上各车型特征件，返回副本不共享常量', () => {
  for (const id of CAR_MODELS) {
    const v = SPECS[id];
    const parts = cockpitParts(v);
    assert.equal(parts.body[0].tag, 'hood');
    assert.equal(parts.body[0].m, 'body');
    assert.ok(parts.body.some((p) => p.tag === 'cowl'), `${id} body 桶应含补缝盖板`);
    assert.equal(parts.trim[0].tag, 'dash');
    assert.equal(parts.trim[0].m, 'trim');
    assert.equal(parts.trim.filter((p) => p.tag === 'wiper').length, 2, `${id} trim 桶应含两支雨刷`);
    const tagsBy = { body: parts.body.map((p) => p.tag), trim: parts.trim.map((p) => p.tag), rim: parts.rim.map((p) => p.tag) };
    // 特征件按材质落到对应桶，且桶内材质一致
    for (const e of v.extras) {
      assert.ok(tagsBy[e.m].includes(e.tag), `${id} ${e.tag} 应合入 ${e.m} 桶`);
      assert.ok(parts[e.m].every((p) => p.m === e.m), `${id} ${e.m} 桶材质应一致`);
    }
    // 每款车都有深色特征件（方向盘等），合批不会丢件
    assert.ok(parts.trim.length > 3, `${id} trim 桶应含深色特征件`);
    // 返回深拷贝，修改结果不影响后续调用
    parts.body[0].p[0] = 99;
    assert.notEqual(cockpitParts(driverViewSpec({ id })).body[0].p[0], 99);
  }
  // 非法输入回退轿车分桶
  assert.ok(cockpitParts(null).body.length >= 2);
});
