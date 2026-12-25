// Models you bring yourself. They are read in the browser and kept on this device, sorted by what's in them, so a friend's screen can show the very same one.
import * as THREE from "../suck/lib/three.js";
import { DRACOLoader, FBXLoader, MTLLoader, OBJLoader, PLYLoader, STLLoader } from "./loaders.js";

export const TYPES = ["glb", "gltf", "vrm", "fbx", "obj", "stl", "ply"];
// More than this takes too long to send to someone.
export const MOST_SHARED = 24_000_000;
const ending = (name) => name.toLowerCase().split(".").pop();

// Files can point at pictures and parts next to them. Only files you picked yourself are ever opened.
export const readModel = async (files) => {
  const main = files.find(({ name }) => TYPES.includes(ending(name)));
  if (!main) throw new Error("no model");
  const urls = new Map(files.map(({ name, data }) => [name.toLowerCase(), URL.createObjectURL(new Blob([data]))]));
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:") || url.startsWith("data:")) { const name = decodeURIComponent(url.split("/").pop()).toLowerCase(); return urls.get(name) ?? url; }
    return urls.get(decodeURIComponent(url.split(/[\\/]/).pop().split("?")[0]).toLowerCase()) ?? "data:,";
  });
  const kind = ending(main.name), data = main.data.slice(0), plain = () => new THREE.MeshPhysicalMaterial({ color: "#c9c5bb", roughness: 0.6 });
  // Pictures next to the model arrive a little later than the model itself.
  const pictures = files.length > 1 ? new Promise((go) => { manager.onLoad = go; setTimeout(go, 6000); }) : null;
  let scene, clips = [], human = null;
  if (["glb", "gltf", "vrm"].includes(kind)) {
    const loader = new THREE.GLTFLoader(manager), draco = new DRACOLoader().setDecoderPath(new URL("draco/", import.meta.url).href);
    loader.setMeshoptDecoder(THREE.MeshoptDecoder);
    loader.setDRACOLoader(draco);
    const result = await loader.parseAsync(data, "");
    draco.dispose();
    scene = result.scene ?? result.scenes[0];
    clips = result.animations;
    // Files made for avatars say which bone is which.
    const { VRM: older, VRMC_vrm: newer } = result.parser.json.extensions ?? {}, named = (older?.humanoid?.humanBones ?? Object.entries(newer?.humanoid?.humanBones ?? {}).map(([bone, { node }]) => ({ bone, node }))).filter(({ node }) => Number.isInteger(node));
    if (named.length) { const byNumber = new Map(); for (const [object, { nodes }] of result.parser.associations) if (nodes !== undefined) byNumber.set(nodes, object); human = Object.fromEntries(named.map(({ bone, node }) => [bone, byNumber.get(node)])); }
  } else if (kind === "fbx") {
    scene = new FBXLoader(manager).parse(data, "");
    clips = scene.animations;
    await pictures;
  } else if (kind === "obj") {
    const loader = new OBJLoader(manager), colours = files.find(({ name }) => ending(name) === "mtl");
    if (colours) { const set = new MTLLoader(manager).parse(new TextDecoder().decode(colours.data), ""); set.preload(); loader.setMaterials(set); }
    scene = loader.parse(new TextDecoder().decode(data));
    if (colours) await pictures;
    if (!colours) scene.traverse((node) => { if (node.isMesh) node.material = plain(); });
  } else {
    const geometry = (kind === "stl" ? new STLLoader() : new PLYLoader()).parse(data);
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const material = plain();
    if (geometry.attributes.color) { material.vertexColors = true; material.color.set("#fff"); }
    scene = new THREE.Group().add(new THREE.Mesh(geometry, material));
    if (kind === "stl") scene.rotation.x = -Math.PI / 2;
  }
  setTimeout(() => { for (const url of urls.values()) URL.revokeObjectURL(url); }, 20000);

  let meshes = 0;
  const extra = [];
  scene.traverse((node) => {
    // Lights and cameras inside a file would change the whole place.
    if (node.isLight || node.isCamera) extra.push(node);
    if (!node.isMesh) return;
    meshes += 1;
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = !node.isSkinnedMesh;
    for (const material of [node.material].flat()) for (const key of ["map", "normalMap"]) if (material[key]) material[key].anisotropy = 8;
  });
  for (const node of extra) node.removeFromParent();
  if (!meshes) throw new Error("empty");
  return { scene, clips, human };
};

// ---- picking files. Everything picked together belongs together.
const EXTRAS = ["bin", "mtl", "png", "jpg", "jpeg", "webp", "tga"];
export const bundles = async (files) => {
  const list = [...files], mains = list.filter(({ name }) => TYPES.includes(ending(name))), rest = list.filter((file) => !mains.includes(file));
  return Promise.all(mains.map(async (main) => ({ file: main.name, name: main.name.replace(/\.[^.]+$/, "").slice(0, 40), files: await Promise.all([main, ...rest].map(async (one) => ({ name: one.name, data: await one.arrayBuffer() }))) })));
};
export const pickFiles = () => new Promise((done) => { const input = Object.assign(document.createElement("input"), { type: "file", multiple: true, accept: [...TYPES, ...EXTRAS].map((type) => `.${type}`).join(",") }); input.addEventListener("change", () => done(input.files)); input.addEventListener("cancel", () => done([])); input.click(); });

// ---- all files of a model in one piece, always the same way round
const packed = (files) => {
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : 1)), list = new TextEncoder().encode(JSON.stringify(sorted.map(({ name, data }) => [name, data.byteLength]))), all = new Uint8Array(4 + list.length + sorted.reduce((sum, { data }) => sum + data.byteLength, 0));
  new DataView(all.buffer).setUint32(0, list.length);
  all.set(list, 4);
  let at = 4 + list.length;
  for (const { data } of sorted) { all.set(new Uint8Array(data), at); at += data.byteLength; }
  return all.buffer;
};
const unpacked = (buffer) => {
  const long = new DataView(buffer).getUint32(0), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long)));
  if (!Array.isArray(list) || !list.length || list.length > 60) throw new Error("not a model");
  let at = 4 + long;
  return list.map(([name, size]) => { if (typeof name !== "string" || !Number.isInteger(size) || size < 0 || at + size > buffer.byteLength) throw new Error("not a model"); const data = buffer.slice(at, at + size); at += size; return { name: name.slice(0, 200), data }; });
};
// Forty letters and digits that say exactly which files these are.
const codeOf = async (buffer) => {
  if (globalThis.crypto?.subtle) return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", buffer)), (n) => n.toString(16).padStart(2, "0")).join("");
  const sums = [2166136261, 3339675911, 1540483477, 2654435761, 668265263], bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 1) { const k = i % 5; sums[k] = Math.imul(sums[k] ^ bytes[i], 16777619 + k * 2); }
  return sums.map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
};

// ---- kept on this device
const store = (mode, run) => new Promise((done, fail) => {
  const open = indexedDB.open("slingshot", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("models", { keyPath: "id" });
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const work = open.result.transaction("models", mode), answer = run(work.objectStore("models"));
    work.oncomplete = () => { open.result.close(); done(answer?.result); };
    work.onerror = work.onabort = () => { open.result.close(); fail(work.error); };
  };
});
// The ones standing about as they are. Those that turned into somebody have no spot of their own.
export const keptModels = () => store("readonly", (models) => models.getAll()).then((list) => list.filter(({ spot }) => spot).sort((a, b) => a.when - b.when)).catch(() => []);
export const keep = (entry) => store("readwrite", (models) => models.put(entry));
export const forget = (id) => store("readwrite", (models) => models.delete(id)).catch(() => {});

const near = new Map();
const hold = (id, one) => { near.delete(id); near.set(id, one); if (near.size > 10) near.delete(near.keys().next().value); return one; };
export const library = {
  // In a room, this asks the others.
  ask: null,
  async add(files, name) { const id = await codeOf(packed(files)), one = { id, name, files }; hold(id, one); await keep({ ...one, when: Date.now() }).catch(() => {}); return id; },
  async mine(id) { if (near.has(id)) return hold(id, near.get(id)); const kept = await store("readonly", (models) => models.get(id)).catch(() => null); return kept ? hold(id, { id, name: kept.name, files: kept.files }) : null; },
  async get(id) { const one = (await this.mine(id)) ?? (await this.ask?.(id)); if (!one) throw new Error("nobody has that model"); return one; },
  async find(id) { return readModel((await this.get(id)).files); },
  async bytes(id) { const one = await this.get(id); return packed(one.files); },
  // Something that came from someone else only counts if it's really what was asked for.
  async take(id, buffer) { if (buffer.byteLength > MOST_SHARED || (await codeOf(buffer)) !== id) throw new Error("not that model"); return hold(id, { id, name: "", files: unpacked(buffer) }); },
  // Throws out what nobody uses any more.
  async tidy(used) { const all = await store("readonly", (models) => models.getAll()).catch(() => []); for (const { id, spot } of all) if (!spot && !used.has(id)) await forget(id); },
};
