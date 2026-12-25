// Balls: what they are made of, how fast they go, and which lines they are when they hit someone.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3;
export const SHOTS = { stone: { size: 0.1, weight: 1300, stuff: "stone", colour: "#8b877e" }, rubber: { size: 0.14, weight: 420, bounce: 0.85, colour: "#c23b22" }, steel: { size: 0.085, weight: 3200, stuff: "metal", colour: "#d5d8dc", metal: 1 } };
export const TRAILS = { stone: "#ffffff", rubber: "#ff6a4a", steel: "#cfe4ff" };
export const launchSpeed = (pull) => 7 + pull * 31;

export const makeBall = (name) => {
  const kind = SHOTS[name], mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(kind.size, 5), new THREE.MeshPhysicalMaterial({ color: kind.colour, roughness: kind.metal ? 0.18 : 0.75, metalness: kind.metal ?? 0, clearcoat: name === "rubber" ? 0.4 : 0 }));
  if (name === "stone") { const p = mesh.geometry.attributes.position, v = new V(); for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); v.multiplyScalar(1 + 0.07 * Math.sin(n.x * 5 + 1) * Math.cos(n.y * 4) + 0.04 * Math.sin(n.z * 11 + n.x * 7)); p.setXYZ(i, v.x, v.y, v.z); } mesh.geometry.computeVertexNormals(); }
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

// Dots along the way something is going to fly.
export class Path extends THREE.InstancedMesh {
  constructor(most = 40) {
    super(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }), most);
    Object.assign(this, { most, frustumCulled: false, visible: false });
  }
  // each hears where every dot is, and ends the line by answering true.
  show(from, speed, each, { step = 0.035, small = 0.65, grow = 0 } = {}) {
    // The dots move along, so it's clear which way it goes.
    const matrix = new THREE.Matrix4(), shift = (performance.now() / 500) % 1;
    let count = 0;
    for (let i = 0; i < this.most; i += 1) {
      const time = (i + shift) * step, at = from.clone().addScaledVector(speed, time).setY(from.y + speed.y * time - 4.905 * time * time);
      if (each(at, time)) break;
      const size = (1 - (i / this.most) * small) * (1 + at.distanceTo(from) * grow);
      this.setMatrixAt(count, matrix.makeScale(size, size, size).setPosition(at));
      count += 1;
    }
    this.count = count;
    this.visible = count > 0;
    this.instanceMatrix.needsUpdate = true;
  }
}

// Balls, people and models you brought knock over whoever they really touch, arm, leg or head.
export const linesOf = ({ model, thing }) => {
  if (model && !model.isGuest) return model.limbs();
  const { mesh, half } = thing, at = mesh.position;
  if (!half) return [{ a: at.clone(), b: at.clone(), thick: thing.radius }];
  // A model you brought is a line along its longest side.
  const sides = half.toArray(), i = sides.indexOf(Math.max(...sides)), rest = sides.filter((_, n) => n !== i), thick = Math.min(...rest) * 0.4 + Math.max(...rest) * 0.4, along = new V().setComponent(i, Math.max(0, half.getComponent(i) - thick)).applyQuaternion(mesh.quaternion);
  return [{ a: at.clone().sub(along), b: at.clone().add(along), thick }];
};
