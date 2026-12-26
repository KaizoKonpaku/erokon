// A football that rolls. Its black patches sit at the corners of a shape with twenty sides, and turn
// with it.
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const corners = () => {
  const long = Math.hypot(1, GOLDEN);
  const spots = [];
  for (const a of [-1, 1]) {
    for (const b of [-GOLDEN, GOLDEN]) {
      spots.push([0, a / long, b / long], [a / long, b / long, 0], [b / long, 0, a / long]);
    }
  }
  return spots;
};

export class Roller {
  constructor() {
    this.spots = corners();
  }
  // It went this far, measured in its own radius.
  roll(x, y) {
    const far = Math.hypot(x, y);
    if (far < 1e-5) return;
    // It turns around the line across the way it goes.
    const [ax, ay] = [-y / far, x / far];
    const [sin, cos] = [Math.sin(far), Math.cos(far)];
    for (const spot of this.spots) {
      const [px, py, pz] = spot;
      const along = (ax * px + ay * py) * (1 - cos);
      spot[0] = px * cos + ay * pz * sin + ax * along;
      spot[1] = py * cos - ax * pz * sin + ay * along;
      spot[2] = pz * cos + (ax * py - ay * px) * sin;
    }
  }
  draw(pen, x, y, radius) {
    pen.save();
    pen.translate(x, y);
    pen.beginPath();
    pen.arc(0, 0, radius, 0, 2 * Math.PI);
    pen.fillStyle = "#f4f4ef";
    pen.fill();
    pen.save();
    pen.clip();
    pen.fillStyle = "#101010";
    for (const [sx, sy, sz] of this.spots) {
      if (sz < -0.2) continue;
      pen.beginPath();
      pen.ellipse(sx * radius, sy * radius, Math.max(0.05, sz + 0.12) * 0.32 * radius, 0.33 * radius, Math.atan2(sy, sx), 0, 2 * Math.PI);
      pen.fill();
    }
    pen.restore();
    const light = pen.createRadialGradient(-0.35 * radius, -0.45 * radius, 0.1 * radius, 0, 0, radius);
    light.addColorStop(0, "rgba(255, 255, 255, 0.35)");
    light.addColorStop(0.55, "rgba(255, 255, 255, 0)");
    light.addColorStop(1, "rgba(0, 0, 0, 0.32)");
    pen.fillStyle = light;
    pen.fill();
    pen.lineWidth = Math.max(1.5, radius * 0.09);
    pen.strokeStyle = "#101010";
    pen.stroke();
    pen.restore();
  }
}
