// Loads the packed models and movements, and the pictures that go on them.
import * as THREE from "./lib/three.js";

export const here = (path) => new URL(path, import.meta.url).href;
const kept = new Map();
const once = (key, load) => {
  if (!kept.has(key)) kept.set(key, load().catch((problem) => { kept.delete(key); throw problem; }));
  return kept.get(key);
};

const fetchWell = async (url) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      throw new Error(`${response.status} for ${url}`);
    } catch (problem) {
      if (attempt === 2) throw problem;
      await new Promise((done) => setTimeout(done, 500 * 2 ** attempt));
    }
  }
};

const ARRAYS = { Int16Array, Uint16Array, Uint8Array, Float32Array, Uint32Array };

export const loadPack = (path) =>
  once(path, async () => {
    const response = await fetchWell(here(path));
    let buffer = await response.arrayBuffer();
    // Some hosts unzip .gz files on the way, so only unzip what is still zipped.
    const start = new Uint8Array(buffer, 0, 2);
    if (start[0] === 0x1f && start[1] === 0x8b) {
      buffer = await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }
    const length = new DataView(buffer).getUint32(0, true);
    const pack = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
    for (const [name, type, offset, count] of pack.arrays) {
      pack[name] = new ARRAYS[type](buffer, 4 + length + offset, count);
    }
    return pack;
  });

const pictures = new THREE.TextureLoader();
export const loadPicture = (path, { colour = true, repeat = 0 } = {}) =>
  once(`${path} ${colour} ${repeat}`, async () => {
    const texture = await pictures.loadAsync(here(path)).catch(() => pictures.loadAsync(here(path)));
    texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.anisotropy = 8;
    if (repeat) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.setScalar(repeat);
    }
    return texture;
  });

// For pictures that arrive while somebody plays: unpacked beside the game, not in the middle of it.
export const loadBigPicture = async (path, { colour = true } = {}) => {
  const blob = await (await fetchWell(here(path))).blob();
  const texture = new THREE.Texture(await createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
  texture.flipY = false;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
};
