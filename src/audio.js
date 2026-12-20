// 全程序化 WebAudio 音效：风声、引擎声、各路段环境底噪与程序化电台，不引任何外部资源
import { stationFor, radioEvents } from './radio.js';

const BIOME_AUDIO = {
  meadow: { wind: 0.15, windFreq: 640, eng: 0.05, env: 0.05, envFreq: 400 },
  city: { wind: 0.09, windFreq: 460, eng: 0.06, env: 0.16, envFreq: 110 },
  desert: { wind: 0.18, windFreq: 780, eng: 0.05, env: 0.03, envFreq: 540 },
  mountain: { wind: 0.24, windFreq: 840, eng: 0.05, env: 0.07, envFreq: 300 },
  tunnel: { wind: 0.07, windFreq: 280, eng: 0.11, env: 0.10, envFreq: 90 },
};

// 每条风景带电台的混音：低通亮度、回声湿度与延迟时长
const STATION_MIX = {
  meadow: { filter: 5200, wet: 0.12, delay: 0.24 },
  city: { filter: 3600, wet: 0.1, delay: 0.18 },
  desert: { filter: 3000, wet: 0.38, delay: 0.34 },
  mountain: { filter: 6000, wet: 0.3, delay: 0.3 },
  tunnel: { filter: 1800, wet: 0.5, delay: 0.22 },
};

export function createAudio() {
  let ctx = null;
  let master, windGain, windFilter, envGain, envFilter, engGain, engFilter, engOsc1, engOsc2;
  let musicGain, musicFilter, echoDelay, echoFeedback, echoWet;
  let started = false;
  let muted = false;
  let crashes = 0;
  let radioOn = true;
  let stationId = 'meadow';
  let nextRadioTime = 0;

  function makeNoise(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    // 首尾短淡入淡出，消除循环接缝
    const fade = Math.floor(ctx.sampleRate * 0.06);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[i] *= k;
      data[len - 1 - i] *= k;
    }
    return buf;
  }

  function ensure() {
    if (ctx) return;
    const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AC) return;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // 风：带通白噪声，随速度和路段变亮/变暗
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = makeNoise(3);
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();

    // 环境底噪：低通白噪声（城市低频 hum、山野风声等）
    const envSrc = ctx.createBufferSource();
    envSrc.buffer = makeNoise(4);
    envSrc.loop = true;
    envFilter = ctx.createBiquadFilter();
    envFilter.type = 'lowpass';
    envFilter.frequency.value = 300;
    envGain = ctx.createGain();
    envGain.gain.value = 0;
    envSrc.connect(envFilter).connect(envGain).connect(master);
    envSrc.start();

    // 引擎：两个失谐锯齿波经低通，音高随速度变化
    engOsc1 = ctx.createOscillator();
    engOsc1.type = 'sawtooth';
    engOsc1.frequency.value = 60;
    engOsc2 = ctx.createOscillator();
    engOsc2.type = 'sawtooth';
    engOsc2.frequency.value = 90;
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc1.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engGain).connect(master);
    engOsc1.start();
    engOsc2.start();

    // 电台音乐总线：合成音符 → 低通 → musicGain → master；另带反馈延迟支路做空间感
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = STATION_MIX.meadow.filter;
    musicFilter.connect(musicGain).connect(master);
    echoDelay = ctx.createDelay(1);
    echoDelay.delayTime.value = STATION_MIX.meadow.delay;
    echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.3;
    echoWet = ctx.createGain();
    echoWet.gain.value = STATION_MIX.meadow.wet;
    musicFilter.connect(echoDelay);
    echoDelay.connect(echoWet).connect(musicGain);
    echoDelay.connect(echoFeedback).connect(echoDelay);
  }

  function ram(param, value, tc = 0.22) {
    param.setTargetAtTime(value, ctx.currentTime, tc);
  }

  // 须在用户手势（点击开始 / 按键）内调用，满足浏览器自动播放策略
  function start() {
    ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    started = true;
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function setMuted(value) {
    muted = Boolean(value);
    return muted;
  }

  // 电台开关（静音由 master 统一控制，二者互不影响）
  function setRadio(value) {
    radioOn = Boolean(value);
    if (!radioOn && ctx) nextRadioTime = 0;
    return radioOn;
  }

  function toggleRadio() {
    return setRadio(!radioOn);
  }

  // 切台：更新低通/回声参数，并从当前时刻继续调度新站动机
  function setStation(id) {
    const next = stationFor(id);
    if (next === stationId) return stationId;
    stationId = next;
    if (ctx) {
      const mix = STATION_MIX[stationId];
      ram(musicFilter.frequency, mix.filter, 0.4);
      ram(echoWet.gain, mix.wet, 0.4);
      ram(echoDelay.delayTime, mix.delay, 0.4);
      nextRadioTime = ctx.currentTime + 0.06;
    }
    return stationId;
  }

  // 单个合成音符：按 voice 选择振荡器/包络，全部接在音乐总线上
  function playNote(ev) {
    const t = Math.max(ev.time, ctx.currentTime);
    const dur = Math.max(0.08, ev.dur);
    const vel = ev.vel == null ? 1 : ev.vel;
    const f = ev.freq;
    const out = ctx.createGain();
    out.connect(musicFilter);
    const osc = (type, freq, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      return o;
    };
    const stopAt = (nodes, end) => {
      for (const n of nodes) {
        n.start(t);
        n.stop(end);
      }
    };
    switch (ev.voice) {
      case 'pluck': {
        // 田园：木吉他式拨弦，低通快速衰减
        const o = osc('triangle', f);
        const o2 = osc('sawtooth', f, 4);
        const g2 = ctx.createGain();
        g2.gain.value = 0.3;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2400, t);
        lp.frequency.exponentialRampToValueAtTime(520, t + dur * 1.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.9);
        o.connect(lp);
        o2.connect(g2).connect(lp);
        lp.connect(g).connect(out);
        stopAt([o, o2], t + dur * 2 + 0.05);
        break;
      }
      case 'flute': {
        // 田园：口琴式长音，带轻微颤音
        const o = osc('sine', f);
        const o2 = osc('triangle', f * 2);
        const g2 = ctx.createGain();
        g2.gain.value = 0.16;
        const vib = osc('sine', 5.2);
        const vibG = ctx.createGain();
        vibG.gain.value = 3.5;
        vib.connect(vibG);
        vibG.connect(o.detune);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.15 * vel, t + 0.07);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        o2.connect(g2).connect(g);
        g.connect(out);
        stopAt([o, o2, vib], t + dur + 0.1);
        break;
      }
      case 'bass': {
        // 城市：低八度锯齿低音
        const o = osc('sawtooth', f);
        const o2 = osc('triangle', f * 2, 5);
        const g2 = ctx.createGain();
        g2.gain.value = 0.3;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 280;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22 * vel, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.2);
        o.connect(lp);
        o2.connect(g2).connect(lp);
        lp.connect(g).connect(out);
        stopAt([o, o2], t + dur * 1.3 + 0.05);
        break;
      }
      case 'synth': {
        // 城市：双失谐方波/锯齿合成器
        const o = osc('square', f, -6);
        const o2 = osc('sawtooth', f, 7);
        const g2 = ctx.createGain();
        g2.gain.value = 0.55;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1800, t);
        lp.frequency.exponentialRampToValueAtTime(700, t + dur * 1.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.085 * vel, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.7);
        o.connect(lp);
        o2.connect(g2).connect(lp);
        lp.connect(g).connect(out);
        stopAt([o, o2], t + dur * 1.9 + 0.05);
        break;
      }
      case 'pad': {
        // 沙漠/山脉：五度叠加的慢起音长音
        const o = osc('sine', f);
        const o2 = osc('sine', f * 1.5, 3);
        const g2 = ctx.createGain();
        g2.gain.value = 0.4;
        const atk = Math.min(0.9, dur * 0.35);
        const holdUntil = Math.max(atk + 0.05, dur * 0.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.13 * vel, t + atk);
        g.gain.setValueAtTime(0.13 * vel, t + holdUntil);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.15);
        o.connect(g);
        o2.connect(g2).connect(g);
        g.connect(out);
        stopAt([o, o2], t + dur * 1.2 + 0.05);
        break;
      }
      case 'bell': {
        // 山脉：冷冽钟声，非谐泛音短促衰减
        const o = osc('sine', f);
        const o2 = osc('sine', f * 2.76);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, t);
        g2.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.006);
        g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);
        o.connect(g).connect(out);
        o2.connect(g2).connect(out);
        stopAt([o], t + dur * 1.7 + 0.05);
        stopAt([o2], t + dur * 0.6 + 0.05);
        break;
      }
      default: {
        // 隧道：低沉回声长音（空间感来自广播总线的反馈延迟）
        const o = osc('sine', f);
        const o2 = osc('triangle', f * 2, 4);
        const g2 = ctx.createGain();
        g2.gain.value = 0.22;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.2 * vel, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        o2.connect(g2).connect(g);
        g.connect(out);
        stopAt([o, o2], t + dur + 0.1);
        break;
      }
    }
  }

  // 提前 0.35s 调度窗口内的电台音符（高速移动也不掉拍）
  function scheduleRadio() {
    if (!ctx || !started || !radioOn || muted) return;
    const now = ctx.currentTime;
    if (nextRadioTime < now) nextRadioTime = now + 0.03;
    const horizon = now + 0.35;
    if (nextRadioTime >= horizon) return;
    for (const ev of radioEvents(stationId, nextRadioTime, horizon)) playNote(ev);
    nextRadioTime = horizon;
  }

  // 短提示音：邮戳 / 里程碑 / 抵达 / 成就（纯振荡器合成，随主音量与静音状态）
  const CHIME_NOTES = {
    stamp: [880, 1318.5],
    milestone: [659.3, 987.8],
    finish: [523.3, 659.3, 784, 1046.5],
    ach: [784, 987.8, 1174.7],
  };
  function chime(kind = 'stamp') {
    if (!ctx || !started || muted) return;
    const notes = CHIME_NOTES[kind];
    if (!notes) return;
    const t0 = ctx.currentTime;
    const step = kind === 'finish' ? 0.13 : kind === 'ach' ? 0.11 : 0.09;
    const tri = kind === 'finish' || kind === 'ach';
    notes.forEach((freq, i) => {
      const t = t0 + i * step;
      const osc = ctx.createOscillator();
      osc.type = tri ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(tri ? 0.22 : 0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.9);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + step * 2);
    });
  }

  // 撞击闷响：短噪声 + 低频下扫，power 0~1 控制力度
  function crash(power = 0.6) {
    if (!ctx || !started || muted) return;
    crashes++;
    const p = Math.min(1, Math.max(0, power));
    const t = ctx.currentTime;
    const dur = 0.3;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      data[i] = (Math.random() * 2 - 1) * (1 - k) * (1 - k);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 520 + 900 * p;
    const ng = ctx.createGain();
    ng.gain.value = 0.14 + 0.22 * p;
    noise.connect(nf).connect(ng).connect(master);
    noise.start(t);

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, t);
    thud.frequency.exponentialRampToValueAtTime(36, t + 0.24);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(0.22 + 0.26 * p, t + 0.014);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    thud.connect(tg).connect(master);
    thud.start(t);
    thud.stop(t + dur);
  }

  // 驶出路面瞬间的路肩颠簸：短促低音量带通噪声
  function bump() {
    if (!ctx || !started || muted) return;
    const t = ctx.currentTime;
    const dur = 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      data[i] = (Math.random() * 2 - 1) * (1 - k);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 190;
    nf.Q.value = 0.8;
    const ng = ctx.createGain();
    ng.gain.value = 0.22;
    noise.connect(nf).connect(ng).connect(master);
    noise.start(t);
  }

  function update(dt, { speed = 24, biome = 'meadow', paused = false } = {}) {
    if (!ctx || !started) return;
    const silent = paused || muted;
    ram(master.gain, silent ? 0 : 0.85, silent ? 0.12 : 0.5);
    if (paused) return; // 暂停时其余参数冻结
    const b = BIOME_AUDIO[biome] || BIOME_AUDIO.meadow;
    const sp = Math.min(1, Math.max(0, (speed - 10) / 32));
    ram(windGain.gain, b.wind * (0.4 + 0.6 * sp));
    ram(windFilter.frequency, b.windFreq * (0.55 + 0.45 * sp));
    ram(envGain.gain, b.env);
    ram(envFilter.frequency, b.envFreq);
    const f = 34 + speed * 2.4;
    ram(engOsc1.frequency, f, 0.1);
    ram(engOsc2.frequency, f * 1.503, 0.1);
    ram(engFilter.frequency, 170 + speed * 10, 0.15);
    ram(engGain.gain, b.eng * (0.45 + 0.55 * sp));

    // 电台：按风景自动切台，音量随速度轻微调制
    setStation(biome);
    ram(musicGain.gain, radioOn ? 0.5 + 0.22 * sp : 0, 0.35);
    scheduleRadio();
  }

  return {
    start,
    update,
    toggleMute,
    setMuted,
    setRadio,
    toggleRadio,
    setStation,
    chime,
    crash,
    bump,
    get muted() { return muted; },
    get radioOn() { return radioOn; },
    get station() { return stationId; },
    get info() {
      return {
        started,
        muted,
        radio: radioOn,
        station: stationId,
        crashes,
        ctx: ctx ? ctx.state : 'none',
        master: ctx ? Number(master.gain.value.toFixed(3)) : 0,
        music: ctx ? Number(musicGain.gain.value.toFixed(3)) : 0,
        wind: ctx ? Number(windGain.gain.value.toFixed(3)) : 0,
        windFreq: ctx ? Math.round(windFilter.frequency.value) : 0,
        env: ctx ? Number(envGain.gain.value.toFixed(3)) : 0,
        eng: ctx ? Number(engGain.gain.value.toFixed(3)) : 0,
        engFreq: ctx ? Math.round(engOsc1.frequency.value) : 0,
      };
    },
  };
}
