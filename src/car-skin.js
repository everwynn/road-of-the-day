// 车辆自定义贴图纯逻辑：数据校验、压缩尺寸与纹理平铺参数（不依赖 DOM/three，可在 Node 中测试）

import { getCarModel } from './cars.js';

export const CAR_SKIN_MAX_LENGTH = 400000;
export const CAR_SKIN_SIZE = 256;
export const CAR_SKIN_QUALITY = 0.86;
export const CAR_SKIN_REPEAT = { body: [1.6, 1.6], roof: [1.2, 1.2] };

const DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;

// 只接受本地压缩后的图片 dataURL；任何远程地址或非图片数据一律拒绝
export function normalizeCarSkin(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > CAR_SKIN_MAX_LENGTH) return null;
  return DATA_URL_RE.test(value) ? value : null;
}

export function hasCarSkin(raw) {
  return normalizeCarSkin(raw) !== null;
}

// 贴图平铺参数：车身与车顶分别使用不同重复次数，wrap 为 RepeatWrapping，sRGB 色彩空间
// 传入车型时使用该车型的每米重复频率（车体几何按 worldFaceUVs 世界比例展开，不再整面挤满一张图）
export function carSkinTextureOptions(part = 'body', modelId) {
  const key = part === 'roof' ? 'roof' : 'body';
  const def = modelId ? getCarModel(modelId) : null;
  const repeat = def ? def.skinRepeat[key] : CAR_SKIN_REPEAT[key];
  return {
    repeat: [repeat[0], repeat[1]],
    wrapS: 'repeat',
    wrapT: 'repeat',
    colorSpace: 'srgb',
    anisotropy: 4,
  };
}
