import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAR_SKIN_MAX_LENGTH, CAR_SKIN_SIZE, normalizeCarSkin, hasCarSkin, carSkinTextureOptions,
} from '../src/car-skin.js';
import { CAR_MODELS, getCarModel } from '../src/cars.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABD/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EB//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/EB//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EB//2Q==';
const WEBP = 'data:image/webp;base64,UklGRhIAAABXRUJQVlA4TAYAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

test('normalizeCarSkin 只接受本地图片 dataURL，非法输入返回 null', () => {
  assert.equal(normalizeCarSkin(null), null);
  assert.equal(normalizeCarSkin(undefined), null);
  assert.equal(normalizeCarSkin(123), null);
  assert.equal(normalizeCarSkin({}), null);
  assert.equal(normalizeCarSkin(''), null);
  assert.equal(normalizeCarSkin('   '), null);
  assert.equal(normalizeCarSkin('https://example.com/a.png'), null);
  assert.equal(normalizeCarSkin('javascript:alert(1)'), null);
  assert.equal(normalizeCarSkin('data:text/html;base64,PHNjcmlwdD4='), null);
  assert.equal(normalizeCarSkin('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(normalizeCarSkin('data:image/png;base64,'), null);
  assert.equal(normalizeCarSkin('data:image/png;base64,not base64!!'), null);
  assert.equal(normalizeCarSkin(PNG), PNG);
  assert.equal(normalizeCarSkin(JPEG), JPEG);
  assert.equal(normalizeCarSkin(WEBP), WEBP);
  assert.equal(normalizeCarSkin(`  ${PNG}  `), PNG);
  // 超长数据拒绝
  const huge = `data:image/png;base64,${'A'.repeat(CAR_SKIN_MAX_LENGTH)}`;
  assert.equal(normalizeCarSkin(huge), null);
});

test('hasCarSkin 判定与 carSkinTextureOptions 平铺参数', () => {
  assert.equal(hasCarSkin(null), false);
  assert.equal(hasCarSkin(PNG), true);
  assert.equal(hasCarSkin('bad'), false);
  const body = carSkinTextureOptions('body');
  const roof = carSkinTextureOptions('roof');
  assert.equal(body.wrapS, 'repeat');
  assert.equal(body.wrapT, 'repeat');
  assert.equal(body.colorSpace, 'srgb');
  assert.ok(body.anisotropy >= 1);
  assert.ok(Array.isArray(body.repeat) && body.repeat.length === 2);
  assert.ok(body.repeat[0] > 0 && body.repeat[1] > 0);
  assert.ok(Array.isArray(roof.repeat) && roof.repeat[0] > 0 && roof.repeat[1] > 0);
  // 未知部件回退车身参数
  assert.deepEqual(carSkinTextureOptions('nope'), body);
  assert.deepEqual(carSkinTextureOptions(), body);
  // 推荐方形压缩尺寸
  assert.ok(CAR_SKIN_SIZE >= 128 && CAR_SKIN_SIZE <= 512);
});

test('carSkinTextureOptions 按车型返回平铺参数，默认调用保持兼容', () => {
  for (const id of CAR_MODELS) {
    const def = getCarModel(id);
    const body = carSkinTextureOptions('body', id);
    const roof = carSkinTextureOptions('roof', id);
    assert.deepEqual(body.repeat, def.skinRepeat.body, `${id} body repeat`);
    assert.deepEqual(roof.repeat, def.skinRepeat.roof, `${id} roof repeat`);
    assert.equal(body.wrapS, 'repeat');
    assert.equal(roof.colorSpace, 'srgb');
  }
  // 世界尺度 UV 下每米重复次数应小于 1（不再用 1.6 把整张图挤在车尾/车顶）
  const sedan = carSkinTextureOptions('body', 'sedan');
  assert.ok(sedan.repeat[0] > 0 && sedan.repeat[0] < 1);
  // 未传车型保持旧默认参数
  assert.deepEqual(carSkinTextureOptions('body').repeat, [1.6, 1.6]);
  // 未知车型回退默认轿车
  assert.deepEqual(carSkinTextureOptions('body', 'nope').repeat, getCarModel('sedan').skinRepeat.body);
});
