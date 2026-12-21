// Loads the objects that came from real ones.
import * as THREE from "./lib/three.js";
import { here } from "./files.js";

const loader = new THREE.GLTFLoader();
loader.setMeshoptDecoder(THREE.MeshoptDecoder);
const kept = new Map();

export const loadThing = (name) => {
  if (!kept.has(name)) {
    kept.set(name, (async () => {
      const load = () => loader.loadAsync(here(`things/${name}.glb`));
      const { scene } = await load().catch(load);
      scene.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = node.receiveShadow = true;
        for (const key of ["map", "normalMap", "roughnessMap"]) if (node.material[key]) node.material[key].anisotropy = 4;
      });
      return scene;
    })().catch((problem) => { kept.delete(name); throw problem; }));
  }
  return kept.get(name);
};
