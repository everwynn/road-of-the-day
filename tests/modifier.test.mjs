import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEATHERS, WINDS, ENCOUNTERS, ACCEL_BY_WIND,
  weatherFor, windFor, modifiersFor, encounterFor, encounterBiome,
} from '../src/modifier.js';
import { hasKey } from '../src/i18n.js';

test('天气词缀覆盖 5 种、确定性且分布均匀', () => {
  assert.deepEqual(WEATHERS, ['clear', 'dusk', 'mist', 'rain', 'snow']);
  const counts = Object.fromEntries(WEATHERS.map((w) => [w, 0]));
  for (let seed = 1; seed <= 2000; seed++) {
    const w = weatherFor(seed);
    assert.ok(WEATHERS.includes(w), `未知天气: ${w}`);
    assert.equal(weatherFor(seed), w);
    counts[w]++;
  }
  for (const w of WEATHERS) assert.ok(counts[w] > 100, `${w} 分布过少: ${counts[w]}`);
});

test('风力词缀：雨雾雪不叠加逆风，晴日/黄昏可出现三种风', () => {
  assert.deepEqual(WINDS, ['calm', 'tail', 'head']);
  for (let seed = 1; seed <= 1500; seed++) {
    for (const w of ['rain', 'mist', 'snow']) {
      const wind = windFor(seed, w);
      assert.ok(wind === 'calm' || wind === 'tail', `${w} 不应出现 ${wind}`);
    }
  }
  const seen = new Set();
  for (let seed = 1; seed <= 800; seed++) {
    seen.add(windFor(seed, 'clear'));
    seen.add(windFor(seed, 'dusk'));
  }
  assert.deepEqual([...seen].sort(), ['calm', 'head', 'tail']);
});

test('modifiersFor 汇总天气/风力/加速倍率且同 seed 可复现', () => {
  const m = modifiersFor(12345);
  assert.equal(m.weather, weatherFor(12345));
  assert.equal(m.wind, windFor(12345, m.weather));
  assert.equal(m.accelMul, ACCEL_BY_WIND[m.wind]);
  assert.deepEqual(m, modifiersFor(12345));
  assert.equal(ACCEL_BY_WIND.calm, 1);
  assert.ok(ACCEL_BY_WIND.tail > 1 && ACCEL_BY_WIND.head < 1);
  assert.ok(ACCEL_BY_WIND.head >= 0.9 && ACCEL_BY_WIND.tail <= 1.1, '风力只做微调，不破坏可玩性');
});

test('沿途偶遇按 seed 确定性选出一个，5 种都会出现且分别对应 5 个风景带', () => {
  assert.equal(ENCOUNTERS.length, 5);
  const seen = new Set();
  for (let seed = 1; seed <= 1500; seed++) {
    const e = encounterFor(seed);
    assert.ok(ENCOUNTERS.includes(e.id));
    assert.equal(encounterBiome(e.id), e.biome);
    assert.deepEqual(encounterFor(seed), e);
    seen.add(e.id);
  }
  assert.deepEqual([...seen].sort(), [...ENCOUNTERS].sort());
  const biomes = new Set(ENCOUNTERS.map(encounterBiome));
  assert.equal(biomes.size, 5);
  assert.deepEqual([...biomes].sort(), ['city', 'desert', 'meadow', 'mountain', 'tunnel']);
});

test('天气/风力/偶遇都有中英双语文案 key', () => {
  for (const w of WEATHERS) {
    assert.ok(hasKey('zh', `weather.${w}`) && hasKey('en', `weather.${w}`), `缺天气文案: ${w}`);
  }
  for (const w of WINDS) {
    assert.ok(hasKey('zh', `wind.${w}`) && hasKey('en', `wind.${w}`), `缺风力文案: ${w}`);
  }
  for (const id of ENCOUNTERS) {
    assert.ok(hasKey('zh', `encounter.${id}`) && hasKey('en', `encounter.${id}`), `缺偶遇文案: ${id}`);
  }
  for (const key of ['modifier.label', 'encounter.label', 'share.encounter', 'postcard.weather', 'postcard.encounter']) {
    assert.ok(hasKey('zh', key) && hasKey('en', key), `缺文案 key: ${key}`);
  }
});
