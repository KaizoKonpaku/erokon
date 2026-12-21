// Building: shows where the next piece goes, puts it there, and takes pieces away.
import * as THREE from "./lib/three.js";
import { groundAt } from "./land.js";
import * as noise from "./noise.js";
import { partGeometry, PARTS, STUFFS } from "./world.js";
import { remember } from "./panel.js";

const V = THREE.Vector3;
export class Builder {
  constructor(world, player) {
    Object.assign(this, { world, player, shape: "box", size: [1, 1, 1], stuff: "wood", colour: "#ffffff", loose: false, turn: 0, tip: 0, on: false, snap: true });
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false }));
    this.edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#ffffff" }));
    this.ghost.add(this.edges);
    this.reshape();
  }

  reshape() {
    this.ghost.geometry.dispose();
    this.ghost.geometry = partGeometry(this.shape, this.size);
    this.edges.geometry.dispose();
    this.edges.geometry = new THREE.EdgesGeometry(this.ghost.geometry, 30);
    this.onChange?.();
  }

  cycle(key, names, by = 1) { this[key] = names[(names.indexOf(this[key]) + by + names.length) % names.length]; this.reshape(); noise.click(); }
  nextShape() { this.cycle("shape", Object.keys(PARTS)); }
  nextStuff() { this.cycle("stuff", Object.keys(STUFFS)); }

  update(inputs) {
    const { player, world, ghost } = this, on = player.tool === "build" && inputs.on && !player.busy && !player.ragdoll;
    if (on !== this.on) { this.on = on; if (on) world.scene.add(ghost); else ghost.removeFromParent(); }
    if (!on) return;
    const way = player.eyeWay, from = world.stage.camera.position.clone().addScaledVector(way, player.zoomNow * 0.9);
    const hit = world.look(from, way, 16, (collider) => world.owners.get(collider.handle)?.person === player);
    if (inputs.hit("turn")) { this.turn += Math.PI / 4; noise.click(); }
    if (inputs.hit("use")) this.nextShape();
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.tip, this.turn, 0, "YXZ"));
    const normal = hit?.normal ?? new V(0, 1, 0), at = hit?.at ?? from.addScaledVector(way, 7);
    // Half the size of the piece in the direction of the surface it goes on.
    const half = new V(...this.size).multiplyScalar(0.5), away = normal.clone().applyQuaternion(turn.clone().invert());
    const gap = Math.abs(away.x) * half.x + Math.abs(away.y) * half.y + Math.abs(away.z) * half.z;
    at.addScaledVector(normal, gap + 0.002);
    if (this.snap) { const s = 0.25; if (Math.abs(normal.x) < 0.7) at.x = Math.round(at.x / s) * s; if (Math.abs(normal.z) < 0.7) at.z = Math.round(at.z / s) * s; if (Math.abs(normal.y) < 0.7) { const base = groundAt(at.x, at.z); at.y = base + Math.round((at.y - base) / s) * s; } }
    ghost.position.copy(at);
    ghost.quaternion.copy(turn);
    const target = hit?.owner?.yours ? hit.owner : null;
    ghost.material.color.set(inputs.held("second") && target ? "#ff4030" : this.colour);
    if (inputs.hit("act")) this.place(at, turn);
    if ((inputs.hit("second") || inputs.hit("remove")) && target) { world.remove(target); this.save(); noise.thud(4); world.bits.burst(target.mesh.position, 14, { speed: 2, up: 2, spread: 0.6, colour: [0.8, 0.76, 0.66], size: 0.2, grow: 0.6, life: 0.6 }); }
  }

  async place(at, turn) {
    const { shape, size, stuff, colour, loose, world } = this;
    noise.place();
    await world.build({ shape, size: [...size], stuff, colour, loose, at: at.toArray(), turn: turn.toArray(), yours: true });
    this.save();
  }

  save() { remember("built", this.world.save()); }
}
