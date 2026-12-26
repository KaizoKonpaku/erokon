// A sheet of graph paper in the colours of the page: something to try a game on before there's a
// picture. board.css draws the same lines, so nobody sees when this one takes over.
const SQUARE = 24;
const EVERY = 4;

export const drawPaper = (width, height, longestSide) => {
  const scale = Math.min(devicePixelRatio, longestSide / Math.max(width, height));
  const paper = document.createElement("canvas");
  paper.width = Math.round(width * scale);
  paper.height = Math.round(height * scale);

  const page = getComputedStyle(document.documentElement);
  const pen = paper.getContext("2d");
  pen.scale(paper.width / width, paper.height / height);
  const fill = (colour, ...box) => {
    pen.fillStyle = page.getPropertyValue(colour);
    pen.fillRect(...box);
  };
  fill("--paper", 0, 0, width, height);
  fill("--panel", 0, 0, width, height);
  for (const [colour, gap] of [["--line-soft", SQUARE], ["--line", SQUARE * EVERY]]) {
    for (let x = gap - 1; x < width; x += gap) fill(colour, x, 0, 1, height);
    for (let y = gap - 1; y < height; y += gap) fill(colour, 0, y, width, 1);
  }
  return paper;
};
