// Dots on the joints. Drag one and that arm, leg or head follows.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3, Q = THREE.Quaternion;

const dotPicture = () => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), pen = canvas.getContext("2d");
  pen.arc(32, 32, 24, 0, Math.PI * 2);
  pen.fillStyle = "#ffffff";
  pen.fill();
  pen.lineWidth = 9;
  pen.strokeStyle = "#101010";
  pen.stroke();
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
};

export class Joints {
  constructor(stage) { Object.assign(this, { stage, dots: [], model: null, over: null }); }

  open(model) {
    this.shut();
    this.model = model;
    this.picture ??= dotPicture();
    this.dots = model.joints().map((link) => {
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.picture, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
      dot.renderOrder = 20;
      this.stage.scene.add(dot);
      return { link, dot, size: 0 };
    });
  }
  shut() {
    for (const { dot } of this.dots) { dot.removeFromParent(); dot.material.dispose(); }
    Object.assign(this, { dots: [], model: null, over: null });
  }

  update(real) {
    const spot = new V(), ease = 1 - Math.exp(-real * 14);
    for (const one of this.dots) {
      one.dot.position.copy(one.link.at(spot));
      const { fov } = this.stage.camera;
      one.size += ((one.link === this.over ? 0.034 : 0.021) * Math.tan((fov * Math.PI) / 360) * 2.6 - one.size) * ease;
      one.dot.scale.setScalar(Math.max(0.0001, one.size));
    }
  }

  // The joint closest to a point on the screen.
  near(x, y, reach) {
    const { camera, renderer: { domElement: { clientWidth: w, clientHeight: h } } } = this.stage, spot = new V();
    let best = null, least = reach;
    for (const { link } of this.dots) {
      link.at(spot).project(camera);
      const far = Math.hypot(((spot.x + 1) / 2) * w - x, ((1 - spot.y) / 2) * h - y);
      if (spot.z < 1 && far < least) { least = far; best = link; }
    }
    return best;
  }

  // Turns the part so its joint points at the finger.
  drag(link, ray) {
    const { camera } = this.stage, from = link.bone.getWorldPosition(new V()), end = link.at(new V()), flat = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V()), end), to = ray.intersectPlane(flat, new V());
    if (!to || to.distanceTo(from) < 0.02) return;
    const turn = new Q().setFromUnitVectors(end.sub(from).normalize(), to.sub(from).normalize());
    const outer = link.bone.parent.getWorldQuaternion(new Q()), degrees = THREE.MathUtils.degToRad, [x, y, z] = this.model.turnOf(link.name).map(degrees);
    const before = new Q().setFromEuler(new THREE.Euler(x, y, z)), after = outer.clone().invert().multiply(turn).multiply(outer).multiply(before);
    const { x: a, y: b, z: c } = new THREE.Euler().setFromQuaternion(after.normalize());
    this.model.setTurn(link.name, [a, b, c].map((n) => Math.round(THREE.MathUtils.radToDeg(n) * 10) / 10));
  }
}
