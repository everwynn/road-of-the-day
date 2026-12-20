// 开始页动态巡航（attract mode）纯逻辑：不依赖 DOM/three，可在 Node 中测试
// 让未点「开始」时背景里的车也沿公路匀速前进并轻微摆动车道

export const ATTRACT_TUNING = {
  speed: 24, // 巡航速度 m/s（约 86 km/h，与默认 HUD 读数一致）
  laneAmp: 1.15, // 车道横向摆动幅度（m）
  laneFreq: 0.5, // 摆动角频率（rad/s）
  steerGain: 0.55, // 摆动导数映射到视觉转向量（仅驱动车身轻微侧倾）
  laneLimit: 1.5, // 摆动上限：远小于路缘 EDGE 3.35，不会触发驶出路面
};

const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

// 时刻 t 的横向车道偏移（m）
export function attractLane(t) {
  return Math.sin(num(t) * ATTRACT_TUNING.laneFreq) * ATTRACT_TUNING.laneAmp;
}

// 时刻 t 的视觉转向量（-1..1，仅用于车身侧倾与镜头动态）
export function attractSteer(t) {
  return Math.cos(num(t) * ATTRACT_TUNING.laneFreq) * ATTRACT_TUNING.steerGain;
}

// 推进一帧：里程按巡航速度增长，非法 dt（<=0/NaN）不推进
export function attractStep(dist, t, dt) {
  const d = num(dt, 0);
  const move = d > 0 ? ATTRACT_TUNING.speed * d : 0;
  return {
    dist: num(dist) + move,
    lane: attractLane(t),
    steer: attractSteer(t),
  };
}
