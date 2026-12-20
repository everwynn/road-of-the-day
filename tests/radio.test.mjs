import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RADIO_STATION_IDS, getStation, stationFor, radioLoopSeconds, midiToFreq, radioEvents,
} from '../src/radio.js';

test('五条风景带各有一个电台站，循环时长 8–16 秒', () => {
  assert.deepEqual(RADIO_STATION_IDS, ['meadow', 'city', 'desert', 'mountain', 'tunnel']);
  for (const id of RADIO_STATION_IDS) {
    const st = getStation(id);
    assert.equal(st.id, id);
    assert.ok(st.nameKey, `${id} 缺 nameKey`);
    assert.ok(st.tempo >= 40 && st.tempo <= 160, `${id} tempo 异常`);
    assert.ok(Number.isInteger(st.steps) && st.steps >= 8, `${id} steps 异常`);
    const loop = radioLoopSeconds(id);
    assert.ok(loop >= 8 && loop <= 16, `${id} 循环 ${loop}s 超出 8–16s`);
    assert.ok(Array.isArray(st.notes) && st.notes.length >= 6, `${id} 音符过少`);
    for (const n of st.notes) {
      assert.ok(n.step >= 0 && n.step < st.steps, `${id} step 越界`);
      assert.ok(n.midi >= 36 && n.midi <= 96, `${id} midi 越界`);
      assert.ok(n.dur > 0 && n.dur <= 6, `${id} dur 异常`);
      assert.equal(typeof n.voice, 'string');
    }
  }
});

test('stationFor 按风景带映射，未知值回退田园', () => {
  assert.equal(stationFor('city'), 'city');
  assert.equal(stationFor('tunnel'), 'tunnel');
  assert.equal(stationFor('mountain'), 'mountain');
  assert.equal(stationFor('desert'), 'desert');
  assert.equal(stationFor('meadow'), 'meadow');
  assert.equal(stationFor('nope'), 'meadow');
  assert.equal(stationFor(undefined), 'meadow');
  assert.equal(getStation('nope').id, 'meadow');
});

test('midiToFreq 按十二平均律换算', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
  assert.ok(Math.abs(midiToFreq(57) - 220) < 1e-9);
  assert.ok(Math.abs(midiToFreq(81) - 880) < 1e-9);
});

test('radioEvents 在时间窗口内返回有序事件，并支持跨循环调度', () => {
  const id = 'meadow';
  const st = getStation(id);
  const loop = radioLoopSeconds(id);
  const all = radioEvents(id, 0, loop);
  assert.equal(all.length, st.notes.length);
  for (let i = 1; i < all.length; i++) assert.ok(all[i].time >= all[i - 1].time);
  for (const ev of all) {
    assert.ok(ev.time >= 0 && ev.time < loop);
    assert.ok(ev.freq > 40 && ev.freq < 2000);
    assert.equal(typeof ev.voice, 'string');
    assert.ok(ev.dur > 0);
  }

  // 第二个循环整体平移一个 loop
  const second = radioEvents(id, loop, loop * 2);
  assert.equal(second.length, all.length);
  for (let i = 0; i < all.length; i++) {
    assert.ok(Math.abs(second[i].time - (all[i].time + loop)) < 1e-9);
  }

  // 跨循环边界的窗口：只取窗口内事件，有序且数量等于「尾段 + 头段」
  const tail = all.filter((e) => e.time >= loop - 0.5).length;
  const head = all.filter((e) => e.time < 0.5).length;
  const bridge = radioEvents(id, loop - 0.5, loop + 0.5);
  assert.equal(bridge.length, tail + head);
  for (let i = 1; i < bridge.length; i++) assert.ok(bridge[i].time >= bridge[i - 1].time);
  for (const ev of bridge) {
    assert.ok(ev.time >= loop - 0.5 && ev.time < loop + 0.5);
  }

  // 空窗口与未知站
  assert.deepEqual(radioEvents(id, 10, 10), []);
  assert.deepEqual(radioEvents(id, 12, 10), []);
  assert.equal(radioEvents('nope', 0, radioLoopSeconds('meadow')).length, getStation('meadow').notes.length);
});

test('五个电台音色各不相同，整体至少使用四种合成音色', () => {
  const voices = new Set();
  for (const id of RADIO_STATION_IDS) {
    for (const n of getStation(id).notes) voices.add(n.voice);
  }
  assert.ok(voices.size >= 4, `音色种类过少: ${[...voices].join(',')}`);
  const tmpos = new Set(RADIO_STATION_IDS.map((id) => getStation(id).tempo));
  assert.ok(tmpos.size >= 4, '各站速度过于雷同');
});
