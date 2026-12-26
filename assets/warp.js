// Draws a picture on a fine grid. Each grid point remembers which spot of the picture it shows
// and how light it is there, and bending the picture changes both.
// Positions run from 0 to 1 along the picture's longest side.
const CELLS = 200;
const MOST_LIGHT = 0.12;
const MOST_SHADE = 0.22;

const VERTEX = `
  attribute vec2 place;
  attribute vec3 source;
  uniform vec2 extent;
  varying vec2 spot;
  varying float light;
  void main() {
    spot = source.xy / extent;
    light = source.z;
    vec2 p = place / extent * 2.0 - 1.0;
    gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  }
`;

const FRAGMENT = `
  precision highp float;
  uniform sampler2D picture;
  varying vec2 spot;
  varying float light;
  void main() {
    vec4 colour = texture2D(picture, spot);
    gl_FragColor = vec4(min(colour.rgb * (1.0 + light), colour.a), colour.a);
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
      this.made = null;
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

    const points = (this.columns + 1) * (this.rows + 1);
    this.places = new Float32Array(points * 2);
    // `settled` is the picture as it was before the press going on right now.
    this.settled = new Float32Array(points * 3);
    for (let row = 0, i = 0; row <= this.rows; row += 1) {
      for (let column = 0; column <= this.columns; column += 1, i += 1) {
        const x = (column / this.columns) * this.width;
        const y = (row / this.rows) * this.height;
        this.places.set([x, y], i * 2);
        this.settled.set([x, y], i * 3);
      }
    }
    this.sources = this.settled.slice();
    this.bent = new Float32Array(points * 3);
    this.heights = new Float32Array(points);

    this.canvas.width = picture.width;
    this.canvas.height = picture.height;
    this.prepare();
    this.draw();
  }

  prepare() {
    const { gl, columns, rows } = this;
    // What the picture before this one needed.
    if (this.made) {
      for (const buffer of this.made.buffers) gl.deleteBuffer(buffer);
      gl.deleteTexture(this.made.texture);
      gl.deleteProgram(this.made.program);
    }
    const program = gl.createProgram();
    const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
    const texture = gl.createTexture();
    this.made = { program, buffers, texture };
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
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

    const feed = (buffer, name, data, size) => {
      const slot = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 0, 0);
    };
    feed(buffers[0], "place", this.places, 2);
    // Fed last, so it stays bound for draw() to update.
    feed(buffers[1], "source", this.sources, 3);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[2]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);

    gl.bindTexture(gl.TEXTURE_2D, texture);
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

  // Shows the settled picture, bent inside a box. `from(x, y, spot)` fills in which spot of it shows
  // up at x and y, and how deep that is pushed in. With `relief`, what gets pushed together sticks
  // out that much, and light from above shows it.
  bend({ left, top, right, bottom, from, relief = 0 }) {
    const { columns, rows, settled, sources, places, bent } = this;
    const stride = columns + 1;
    const toColumn = columns / this.width;
    const toRow = rows / this.height;
    const spot = [0, 0, 0];
    sources.set(settled);

    // Two points more on every side, since the light looks at what's next to each point.
    const box = {
      left: Math.max(0, Math.floor(left * toColumn) - 2),
      top: Math.max(0, Math.floor(top * toRow) - 2),
      right: Math.min(columns, Math.ceil(right * toColumn) + 2),
      bottom: Math.min(rows, Math.ceil(bottom * toRow) + 2),
    };
    for (let row = box.top; row <= box.bottom; row += 1) {
      for (let column = box.left; column <= box.right; column += 1) {
        const point = row * stride + column;
        const i = point * 3;
        from(places[point * 2], places[point * 2 + 1], spot);
        bent[i] = spot[0];
        bent[i + 1] = spot[1];
        bent[i + 2] = spot[2];

        const atColumn = Math.min(columns, Math.max(0, spot[0] * toColumn));
        const atRow = Math.min(rows, Math.max(0, spot[1] * toRow));
        const c = Math.min(columns - 1, Math.floor(atColumn));
        const r = Math.min(rows - 1, Math.floor(atRow));
        const s = atColumn - c;
        const t = atRow - r;
        const a = (r * stride + c) * 3;
        const b = a + stride * 3;
        for (let k = 0; k < 3; k += 1) {
          sources[i + k] =
            (settled[a + k] * (1 - s) + settled[a + 3 + k] * s) * (1 - t) +
            (settled[b + k] * (1 - s) + settled[b + 3 + k] * s) * t;
        }
      }
    }
    if (relief) this.shine(box, relief);
    this.draw();
  }

  // Lights the last bend: its slopes that face up and left get lighter, the others darker.
  shine(box, relief) {
    const { columns, rows, places, bent, heights, sources } = this;
    const stride = columns + 1;
    // Goes over the points inside the box, with the points left, right, above and below each.
    const visit = (margin, use) => {
      const left = box.left && box.left + margin;
      const top = box.top && box.top + margin;
      const right = box.right === columns ? columns : box.right - margin;
      const bottom = box.bottom === rows ? rows : box.bottom - margin;
      for (let row = top; row <= bottom; row += 1) {
        for (let column = left; column <= right; column += 1) {
          const i = row * stride + column;
          const l = column > 0 ? i - 1 : i;
          const r = column < columns ? i + 1 : i;
          const u = row > 0 ? i - stride : i;
          const d = row < rows ? i + stride : i;
          use(i, l, r, u, d, places[r * 2] - places[l * 2], places[d * 2 + 1] - places[u * 2 + 1]);
        }
      }
    };
    visit(1, (i, l, r, u, d, wide, high) => {
      const across = (bent[r * 3] - bent[l * 3]) * (bent[d * 3 + 1] - bent[u * 3 + 1]);
      const twisted = (bent[d * 3] - bent[u * 3]) * (bent[r * 3 + 1] - bent[l * 3 + 1]);
      // How much of the picture is pushed together here: 1 is as it was.
      const together = (across - twisted) / (wide * high);
      heights[i] = relief * together - bent[i * 3 + 2];
    });
    visit(2, (i, l, r, u, d, wide, high) => {
      const light = (0.5 * (heights[r] - heights[l])) / wide + (0.65 * (heights[d] - heights[u])) / high;
      // Levels off, so nothing glares however hard the press is.
      sources[i * 3 + 2] += light > 0 ? MOST_LIGHT * Math.tanh(light) : MOST_SHADE * Math.tanh(light);
    });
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
