// Models you bring yourself. They are read in the browser and kept on this device.
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import { RAPIER } from "../suck/world.js";
import { DRACOLoader, FBXLoader, MTLLoader, OBJLoader, PLYLoader, STLLoader } from "./loaders.js";

const V = THREE.Vector3;
export const TYPES = ["glb", "gltf", "vrm", "fbx", "obj", "stl", "ply"];
const ending = (name) => name.toLowerCase().split(".").pop();

// Files can point at pictures and parts next to them. Only files you picked yourself are ever opened.
const readModel = async (files) => {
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
  let scene, clips = [];
  if (["glb", "gltf", "vrm"].includes(kind)) {
    const loader = new THREE.GLTFLoader(manager), draco = new DRACOLoader().setDecoderPath(new URL("draco/", import.meta.url).href);
    loader.setMeshoptDecoder(THREE.MeshoptDecoder);
    loader.setDRACOLoader(draco);
    const result = await loader.parseAsync(data, "");
    draco.dispose();
    scene = result.scene ?? result.scenes[0];
    clips = result.animations;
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
  return { scene, clips };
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
export const keptModels = () => store("readonly", (models) => models.getAll()).then((list) => list.sort((a, b) => a.when - b.when)).catch(() => []);
const keep = (entry) => store("readwrite", (models) => models.put(entry));
const forget = (id) => store("readwrite", (models) => models.delete(id)).catch(() => {});

export class Guest {
  constructor(world, entry) { Object.assign(this, { world, entry, clips: [], isGuest: true }); }
  get name() { return this.entry.name; }
  get spot() { return this.entry.spot; }

  static async open(world, entry) {
    const guest = new Guest(world, entry), { scene, clips } = await readModel(entry.files);
    guest.inner = new THREE.Group().add(scene);
    guest.clips = clips.filter((clip) => clip.tracks.length);
    guest.mixer = new THREE.AnimationMixer(scene);
    // Files use metres, centimetres or anything else, so odd sizes become person sized.
    scene.updateMatrixWorld(true);
    // Standing still looks better than the first movement, which is often arms straight out.
    if (entry.spot.clip === undefined) { const best = [/idle/i, /stand|breath/i, /walk/i].map((word) => guest.clips.filter(({ name }) => word.test(name)).sort((a, b) => a.name.length - b.name.length)[0]).find(Boolean); entry.spot.clip = Math.max(0, guest.clips.indexOf(best)); }
    guest.play(entry.spot.clip);
    const size = guest.measure().getSize(new V()), tall = Math.max(size.x, size.y, size.z);
    if (!(tall > 0)) throw new Error("empty");
    guest.base = tall > 5 || tall < 0.25 ? 1.75 / tall : 1;
    guest.place();
    return guest;
  }

  measure() {
    const box = new THREE.Box3();
    this.inner.updateMatrixWorld(true);
    this.inner.traverse((node) => { if (!node.isMesh) return; if (node.isSkinnedMesh) { node.skeleton.update(); node.computeBoundingBox(); box.union(node.boundingBox.clone().applyMatrix4(node.matrixWorld)); } else box.expandByObject(node, true); });
    return box;
  }

  play(number) {
    this.mixer.stopAllAction();
    this.spot.clip = number;
    const clip = this.clips[number];
    if (clip) { this.mixer.clipAction(clip).play(); this.mixer.update(0); }
  }

  // Puts it on the ground at its spot, with a body of the right size.
  place() {
    const { spot, inner, world } = this;
    if (this.thing) world.remove(this.thing);
    inner.removeFromParent();
    inner.position.set(0, 0, 0);
    inner.rotation.set(THREE.MathUtils.degToRad(spot.tilt ?? 0), 0, 0);
    inner.scale.setScalar(this.base * spot.size);
    const box = this.measure(), centre = box.getCenter(new V()), half = box.getSize(new V()).multiplyScalar(0.5).max(new V(0.02, 0.02, 0.02));
    inner.position.sub(centre);
    const turn = new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), (spot.yaw * Math.PI) / 180), at = new V(spot.x, groundAt(spot.x, spot.z) + half.y + 0.01, spot.z);
    // Arms stick out of the box, so the part that gets hit is a little slimmer.
    const shape = RAPIER.ColliderDesc.cuboid(half.x * (half.x > half.z * 2.5 ? 0.6 : 0.92), half.y, half.z * 0.92);
    this.thing = world.addBody(new THREE.Group().add(inner), [shape], at, { turn, fixed: !spot.falls, weight: Math.min(900, Math.max(12, 45 / (half.x * half.y * half.z * 8))), slip: 0.9, label: this.name, half });
    this.thing.guest = this;
    this.thing.mesh.userData.guest = this;
    this.half = half;
    this.thing.body.sleep?.();
  }

  update(delta) { if (this.clips.length) this.mixer.update(delta); }
  save() { return keep(this.entry); }
  remove() { this.world.remove(this.thing); return forget(this.entry.id); }
}
