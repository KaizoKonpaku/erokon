// Getting pictures in: choosing, dropping and pasting work the same way everywhere.
const isPicture = (file) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);

// Redrawing shrinks big photos and leaves out hidden details such as where they were taken.
export const readPicture = async (file, longestSide) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
};

export const cantOpen = (names) => `This browser can’t open ${names}. Try it as a JPG or PNG.`;

export const onPictures = (input, zone, take) => {
  const pass = (files) => {
    const pictures = [...files].filter(isPicture);
    if (pictures.length) take(pictures);
  };

  input.addEventListener("change", () => {
    pass(input.files);
    input.value = "";
  });

  addEventListener("paste", (event) => {
    if (!event.clipboardData.files.length) return;
    event.preventDefault();
    pass(event.clipboardData.files);
  });

  // Catch drops anywhere, so a near miss doesn’t make the browser open the file.
  addEventListener("dragover", (event) => {
    event.preventDefault();
    zone.classList.add("is-over");
  });
  addEventListener("dragleave", (event) => {
    if (!event.relatedTarget) zone.classList.remove("is-over");
  });
  addEventListener("drop", (event) => {
    event.preventDefault();
    zone.classList.remove("is-over");
    pass(event.dataTransfer.files);
  });
};
