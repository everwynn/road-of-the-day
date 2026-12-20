// 程序化电台：五条风景带各一段 8–16 秒可循环的合成短动机（纯数据 + 调度，不触 WebAudio）
// 音色由 audio.js 合成：pluck 拨弦 / flute 口琴长音 / bass 低音 / synth 合成器 / pad 空灵长音 / bell 钟声 / echo 回声

export const RADIO_STATION_IDS = ['meadow', 'city', 'desert', 'mountain', 'tunnel'];

// 每步为八分音符：loopSeconds = steps * 30 / tempo
const STATIONS = {
  meadow: {
    id: 'meadow',
    nameKey: 'radio.station.meadow',
    tempo: 84,
    steps: 24, // 8.57s
    notes: [
      { step: 0, midi: 48, dur: 1.1, voice: 'pluck', vel: 0.9 },
      { step: 0, midi: 60, dur: 0.7, voice: 'pluck' },
      { step: 2, midi: 64, dur: 0.7, voice: 'pluck' },
      { step: 4, midi: 67, dur: 0.7, voice: 'pluck' },
      { step: 6, midi: 72, dur: 1.4, voice: 'flute' },
      { step: 8, midi: 69, dur: 0.7, voice: 'pluck' },
      { step: 10, midi: 67, dur: 0.7, voice: 'pluck' },
      { step: 12, midi: 64, dur: 0.7, voice: 'pluck' },
      { step: 14, midi: 62, dur: 0.7, voice: 'pluck' },
      { step: 16, midi: 60, dur: 0.8, voice: 'pluck' },
      { step: 18, midi: 67, dur: 1.2, voice: 'flute' },
      { step: 20, midi: 69, dur: 0.6, voice: 'pluck' },
      { step: 22, midi: 72, dur: 0.6, voice: 'pluck' },
      { step: 23, midi: 74, dur: 0.4, voice: 'pluck' },
    ],
  },
  city: {
    id: 'city',
    nameKey: 'radio.station.city',
    tempo: 108,
    steps: 32, // 8.89s
    notes: [
      { step: 0, midi: 45, dur: 0.9, voice: 'bass' },
      { step: 0, midi: 57, dur: 0.45, voice: 'synth' },
      { step: 2, midi: 64, dur: 0.4, voice: 'synth' },
      { step: 4, midi: 67, dur: 0.4, voice: 'synth' },
      { step: 6, midi: 72, dur: 0.4, voice: 'synth' },
      { step: 8, midi: 45, dur: 0.9, voice: 'bass' },
      { step: 8, midi: 60, dur: 0.4, voice: 'synth' },
      { step: 10, midi: 67, dur: 0.4, voice: 'synth' },
      { step: 12, midi: 69, dur: 0.4, voice: 'synth' },
      { step: 14, midi: 64, dur: 0.4, voice: 'synth' },
      { step: 16, midi: 43, dur: 0.9, voice: 'bass' },
      { step: 16, midi: 55, dur: 0.5, voice: 'synth' },
      { step: 18, midi: 62, dur: 0.4, voice: 'synth' },
      { step: 20, midi: 67, dur: 0.4, voice: 'synth' },
      { step: 22, midi: 71, dur: 0.4, voice: 'synth' },
      { step: 24, midi: 45, dur: 0.9, voice: 'bass' },
      { step: 24, midi: 57, dur: 0.45, voice: 'synth' },
      { step: 26, midi: 64, dur: 0.4, voice: 'synth' },
      { step: 28, midi: 69, dur: 0.4, voice: 'synth' },
      { step: 30, midi: 72, dur: 0.4, voice: 'synth' },
    ],
  },
  desert: {
    id: 'desert',
    nameKey: 'radio.station.desert',
    tempo: 60,
    steps: 16, // 8s
    notes: [
      { step: 0, midi: 50, dur: 3.6, voice: 'pad', vel: 0.9 },
      { step: 0, midi: 57, dur: 3.2, voice: 'pad', vel: 0.75 },
      { step: 4, midi: 64, dur: 2.2, voice: 'pad', vel: 0.7 },
      { step: 7, midi: 69, dur: 1.8, voice: 'pad', vel: 0.65 },
      { step: 8, midi: 45, dur: 3.0, voice: 'pad', vel: 0.85 },
      { step: 8, midi: 62, dur: 2.6, voice: 'pad', vel: 0.7 },
      { step: 12, midi: 65, dur: 2.4, voice: 'pad', vel: 0.7 },
      { step: 14, midi: 69, dur: 1.4, voice: 'pad', vel: 0.6 },
    ],
  },
  mountain: {
    id: 'mountain',
    nameKey: 'radio.station.mountain',
    tempo: 76,
    steps: 24, // 9.47s
    notes: [
      { step: 0, midi: 52, dur: 2.8, voice: 'pad', vel: 0.8 },
      { step: 2, midi: 76, dur: 1.4, voice: 'bell' },
      { step: 6, midi: 83, dur: 1.2, voice: 'bell' },
      { step: 9, midi: 79, dur: 1.2, voice: 'bell' },
      { step: 12, midi: 71, dur: 1.4, voice: 'bell' },
      { step: 12, midi: 64, dur: 2.4, voice: 'pad', vel: 0.7 },
      { step: 15, midi: 76, dur: 1.2, voice: 'bell' },
      { step: 18, midi: 86, dur: 1.0, voice: 'bell' },
      { step: 21, midi: 79, dur: 1.2, voice: 'bell' },
    ],
  },
  tunnel: {
    id: 'tunnel',
    nameKey: 'radio.station.tunnel',
    tempo: 56,
    steps: 16, // 8.57s
    notes: [
      { step: 0, midi: 40, dur: 1.6, voice: 'echo', vel: 1 },
      { step: 3, midi: 47, dur: 1.4, voice: 'echo', vel: 0.85 },
      { step: 6, midi: 52, dur: 1.2, voice: 'echo', vel: 0.8 },
      { step: 9, midi: 47, dur: 1.2, voice: 'echo', vel: 0.8 },
      { step: 11, midi: 55, dur: 1.0, voice: 'echo', vel: 0.75 },
      { step: 13, midi: 52, dur: 1.0, voice: 'echo', vel: 0.8 },
      { step: 14, midi: 40, dur: 1.4, voice: 'echo', vel: 0.9 },
    ],
  },
};

export function stationFor(biome) {
  return RADIO_STATION_IDS.includes(biome) ? biome : 'meadow';
}

export function getStation(id) {
  return STATIONS[stationFor(id)];
}

export function radioLoopSeconds(id) {
  const st = getStation(id);
  return (st.steps * 30) / st.tempo;
}

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

// 返回 [fromTime, toTime) 内按时间排好的音符事件（时间轴与 AudioContext.currentTime 对齐）
export function radioEvents(stationId, fromTime, toTime) {
  const st = getStation(stationId);
  const loop = radioLoopSeconds(st.id);
  const from = Number(fromTime);
  const to = Number(toTime);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];
  const stepSec = loop / st.steps;
  const events = [];
  const kStart = Math.floor(from / loop);
  const kEnd = Math.floor((to - 1e-9) / loop);
  for (let k = kStart; k <= kEnd; k++) {
    for (const n of st.notes) {
      const time = k * loop + n.step * stepSec;
      if (time >= from - 1e-9 && time < to - 1e-9) {
        events.push({
          time,
          freq: midiToFreq(n.midi),
          midi: n.midi,
          dur: n.dur,
          voice: n.voice,
          vel: n.vel == null ? 1 : n.vel,
        });
      }
    }
  }
  events.sort((a, b) => a.time - b.time);
  return events;
}
