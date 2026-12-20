// 每日词缀（天气/风力）与沿途偶遇：纯函数，由路线 seed 确定性派生（同一天所有人一致）

export const WEATHERS = ['clear', 'dusk', 'mist', 'rain', 'snow'];
export const WINDS = ['calm', 'tail', 'head'];
export const ENCOUNTERS = ['cropCircle', 'rooftopFireworks', 'oasisBirds', 'snowman', 'exitRainbow'];

// 风力只做轻微加速修正，避免叠加成负面体验
export const ACCEL_BY_WIND = { calm: 1, tail: 1.08, head: 0.92 };

const ENCOUNTER_BIOMES = {
  cropCircle: 'meadow',
  rooftopFireworks: 'city',
  oasisBirds: 'desert',
  snowman: 'mountain',
  exitRainbow: 'tunnel',
};

// 与 world.js 同风格的 32 位混合哈希，输出 [0, 1)
function mix32(a, b) {
  let x = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

export function weatherFor(seed) {
  const r = mix32(seed, 0x51ed);
  if (r < 0.34) return 'clear';
  if (r < 0.56) return 'dusk';
  if (r < 0.72) return 'mist';
  if (r < 0.88) return 'rain';
  return 'snow';
}

export function windFor(seed, weather) {
  const r = mix32(seed, 0x77a1);
  // 雨/雾/雪天不叠加逆风：只可能无风或顺风
  if (weather === 'rain' || weather === 'mist' || weather === 'snow') {
    return r < 0.5 ? 'calm' : 'tail';
  }
  return r < 0.4 ? 'calm' : r < 0.75 ? 'tail' : 'head';
}

export function modifiersFor(seed) {
  const weather = weatherFor(seed);
  const wind = windFor(seed, weather);
  return { weather, wind, accelMul: ACCEL_BY_WIND[wind] };
}

export function encounterBiome(id) {
  return ENCOUNTER_BIOMES[id] || 'meadow';
}

export function encounterFor(seed) {
  const id = ENCOUNTERS[Math.floor(mix32(seed, 0x3c9f) * ENCOUNTERS.length) % ENCOUNTERS.length];
  return { id, biome: encounterBiome(id) };
}
