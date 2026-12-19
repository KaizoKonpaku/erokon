// Draws a picture on a fine grid. Each grid point remembers which spot of the
// picture it shows, and a press pulls those spots towards its centre or pushes them away.
// Positions run from 0 to 1 along the picture's longest side.
const CELLS = 200;

const VERTEX = `
  attribute vec2 place;
  attribute vec2 source;
  uniform vec2 extent;
  varying vec2 spot;
  void main() {
    spot = source / extent;
    vec2 p = place / extent * 2.0 - 1.0;
    gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  }
`;

const FRAGMENT = `
  precision highp float;
  uniform sampler2D picture;
  varying vec2 spot;
  void main() {
    gl_FragColor = texture2D(picture, spot);
  }
`;

export class Warp {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl");
    if (!this.gl) throw new Error("no webgl");
    this.longestSide = Math.min(3000, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));

    // Phones can drop the graphics context while the page is in the background.
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => {
      if (!this.picture) return;
      this.texture = null;
      this.prepare();
      this.draw();
    });
  }

  load(picture) {
    const longest = Math.max(picture.width, picture.height);
    this.picture = picture;
    this.width = picture.width / longest;
    this.height = picture.height / longest;
    this.columns = Math.max(1, Math.round(CELLS * this.width));
    this.rows = Math.max(1, Math.round(CELLS * this.height));

    this.places = new Float32Array((this.columns + 1) * (this.rows + 1) * 2);
    for (let row = 0, i = 0; row <= this.rows; row += 1) {
      for (let column = 0; column <= this.columns; column += 1, i += 2) {
        this.places[i] = (column / this.columns) * this.width;
        this.places[i + 1] = (row / this.rows) * this.height;
      }
    }
    // `settled` is the picture as it was before the press going on right now.
    this.settled = this.places.slice();
    this.sources = this.places.slice();

    this.canvas.width = picture.width;
    this.canvas.height = picture.height;
    this.prepare();
    this.draw();
  }

  prepare() {
    const { gl, columns, rows } = this;
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);

    const corners = new Uint16Array(columns * rows * 6);
    for (let row = 0, i = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1, i += 6) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        corners.set([a, b, a + 1, a + 1, b, b + 1], i);
      }
    }

    const feed = (name, data) => {
      const buffer = gl.createBuffer();
      const slot = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);
    };
    feed("place", this.places);
    // Fed last, so it stays bound for draw() to update.
    feed("source", this.sources);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);

    if (this.texture) gl.deleteTexture(this.texture);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    gl.uniform2f(gl.getUniformLocation(program, "extent"), this.width, this.height);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  draw() {
    const { gl } = this;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sources);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, this.columns * this.rows * 6, gl.UNSIGNED_SHORT, 0);
  }

  // Shows the settled picture with one press on top, centred on x and y.
  // `across` and `down` say how much it grows that way: up to just under 1 to swell, down to
  // about -1.2 to shrink. `turn` tilts both. With `spill`, what is squeezed across at the middle
  // pushes out again above and below. `pullX` and `pullY` say how far the middle was dragged.
  press({ x, y, radius, across = 0, down = 0, turn = 0, spill = 0, pullX = 0, pullY = 0 }) {
    const { columns, rows, width, height, settled, sources, places } = this;
    const stride = columns + 1;
    const toColumn = columns / width;
    const toRow = rows / height;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    sources.set(settled);

    const top = Math.max(0, Math.floor((y - radius) * toRow));
    const bottom = Math.min(rows, Math.ceil((y + radius) * toRow));
    const left = Math.max(0, Math.floor((x - radius) * toColumn));
    const right = Math.min(columns, Math.ceil((x + radius) * toColumn));

    for (let row = top; row <= bottom; row += 1) {
      for (let column = left; column <= right; column += 1) {
        const i = (row * stride + column) * 2;
        const dx = (places[i] - x) / radius;
        const dy = (places[i + 1] - y) / radius;
        const falloff = 1 - dx * dx - dy * dy;
        if (falloff <= 0) continue;
        const reach = falloff * falloff;

        // Look up what the settled picture shows closer to the centre, further out or where
        // the drag came from.
        const u = dx * cos + dy * sin;
        const v = dy * cos - dx * sin;
        const fromU = u * (1 - across * reach * (1 - spill * v * v));
        const fromV = v * (1 - down * reach);
        const fromX = x + (fromU * cos - fromV * sin) * radius - pullX * reach;
        const fromY = y + (fromU * sin + fromV * cos) * radius - pullY * reach;

        const atColumn = Math.min(columns, Math.max(0, fromX * toColumn));
        const atRow = Math.min(rows, Math.max(0, fromY * toRow));
        const c = Math.min(columns - 1, Math.floor(atColumn));
        const r = Math.min(rows - 1, Math.floor(atRow));
        const s = atColumn - c;
        const t = atRow - r;
        const a = (r * stride + c) * 2;
        const b = a + stride * 2;
        for (const k of [0, 1]) {
          sources[i + k] =
            (settled[a + k] * (1 - s) + settled[a + 2 + k] * s) * (1 - t) +
            (settled[b + k] * (1 - s) + settled[b + 2 + k] * s) * t;
        }
      }
    }
    this.draw();
  }

  // Keeps what is on screen and returns what was there before, for undo.
  settle() {
    const before = this.settled;
    this.settled = this.sources.slice();
    return before;
  }

  restore(sources) {
    this.settled = sources;
    this.sources.set(sources);
    this.draw();
  }
}
