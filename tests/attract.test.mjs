import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTRACT_TUNING, attractLane, attractSteer, attractStep } from '../src/attract.js';

test('开始页动态巡航：车道摆动始终在路面内，不会触及路缘', () => {
  assert.ok(ATTRACT_TUNING.speed > 0);
  assert.ok(ATTRACT_TUNING.laneLimit < 3.35);
  for (let t = 0; t <= 120; t += 0.05) {
    const lane = attractLane(t);
    assert.ok(Math.abs(lane) <= ATTRACT_TUNING.laneLimit, `t=${t} lane=${lane}`);
    assert.ok(Math.abs(lane) < 3.35);
    assert.ok(Math.abs(attractSteer(t)) <= 1);
  }
  assert.ok(Math.abs(attractLane(1.2)) > 0.2, '摆动幅度应肉眼可见');
});

test('开始页动态巡航：按巡航速度推进里程并给出平滑车道/转向', () => {
  const a = attractStep(100, 2, 0.5);
  assert.equal(a.dist, 100 + ATTRACT_TUNING.speed * 0.5);
  assert.equal(a.lane, attractLane(2));
  assert.equal(a.steer, attractSteer(2));
  assert.equal(attractStep(100, 2, 0).dist, 100);
  assert.equal(attractStep(100, 2, -1).dist, 100);
  const bad = attractStep(NaN, 2, NaN);
  assert.ok(Number.isFinite(bad.dist));
  assert.ok(Number.isFinite(bad.lane));
  assert.ok(Number.isFinite(bad.steer));
  // 相邻 60fps 帧的车道变化很小（无跳变）
  let prev = attractLane(0);
  for (let t = 0.016; t < 20; t += 0.016) {
    const cur = attractLane(t);
    assert.ok(Math.abs(cur - prev) < 0.06, `t=${t} 跳变 ${cur - prev}`);
    prev = cur;
  }
});
