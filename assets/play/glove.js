// The same glove as in slap, for games that draw everything themselves.
const FINGERS = [
  [54, 118, 102, 98, 32, 0, 0, 0],
  [54, 38, 24, 112, 12, -11, 66, 150],
  [80, 14, 24, 130, 12, -3, 92, 150],
  [107, 22, 24, 124, 12, 5, 119, 150],
  [132, 52, 23, 100, 11.5, 14, 143, 152],
  [52, 104, 27, 92, 13.5, -50, 66, 182],
  [60, 208, 90, 36, 12, 0, 0, 0],
];
let shapes = null;
const shape = () => {
  if (shapes) return shapes;
  shapes = new Path2D();
  for (const [x, y, width, height, corner, turn, cx, cy] of FINGERS) {
    const one = new Path2D();
    one.roundRect(x, y, width, height, corner);
    shapes.addPath(one, new DOMMatrix().translate(cx, cy).rotate(turn).translate(-cx, -cy));
  }
  return shapes;
};
let lines = null;

// Its middle is at `x` and `y`. Without a turn the fingers point up.
export const drawGlove = (pen, { x, y, width, turn = 0, flat = 1, colour = "#f4f4ef" }) => {
  lines ??= new Path2D("M82 158v24M105 154v28M128 158v24M66 213h78");
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(width / 200, (width / 200) * flat);
  pen.translate(-105, -130);
  pen.lineJoin = "round";
  pen.lineCap = "round";
  pen.strokeStyle = "#101010";
  pen.fillStyle = "#101010";
  pen.lineWidth = 11;
  pen.stroke(shape());
  pen.fill(shape());
  pen.fillStyle = colour;
  pen.fill(shape());
  pen.lineWidth = 5;
  pen.stroke(lines);
  pen.restore();
};
