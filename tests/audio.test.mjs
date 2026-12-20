import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../src/audio.js';

test('无 WebAudio 环境下提示音安全空操作', () => {
  const audio = createAudio();
  assert.equal(audio.muted, false);
  assert.doesNotThrow(() => audio.chime('stamp'));
  assert.doesNotThrow(() => audio.chime('milestone'));
  assert.doesNotThrow(() => audio.chime('finish'));
  assert.doesNotThrow(() => audio.chime('unknown'));
});

test('setMuted 可设置静音状态并返回当前值', () => {
  const audio = createAudio();
  assert.equal(audio.setMuted(true), true);
  assert.equal(audio.muted, true);
  assert.equal(audio.setMuted(false), false);
  assert.equal(audio.muted, false);
});

test('电台开关默认开启，可切换并记录当前电台', () => {
  const audio = createAudio();
  assert.equal(audio.radioOn, true);
  assert.equal(audio.setRadio(false), false);
  assert.equal(audio.radioOn, false);
  assert.equal(audio.toggleRadio(), true);
  assert.equal(audio.radioOn, true);
  assert.equal(audio.setRadio(true), true);
  assert.equal(audio.toggleRadio(), false);
  audio.setRadio(true);
  audio.setStation('city');
  assert.equal(audio.station, 'city');
  audio.setStation('nope');
  assert.equal(audio.station, 'meadow');
});

test('无 WebAudio 环境下电台、成就提示音与出界音安全空操作', () => {
  const audio = createAudio();
  assert.doesNotThrow(() => {
    audio.start();
    audio.setStation('city');
    audio.update(0.016, { speed: 24, biome: 'city', paused: false });
    audio.chime('ach');
    audio.bump();
    audio.setRadio(false);
  });
  const info = audio.info;
  assert.equal(info.radio, false);
  assert.equal(info.station, 'city');
});
