// The page a game starts with covers part of the picture. What you see moves to the middle of the rest.
export const besides = (area, sheet) => {
  // On narrow screens the page comes up from below.
  const isBelow = sheet.offsetWidth >= area.clientWidth - 2;
  return isBelow ? { x: 0, y: sheet.offsetHeight / 2, isBelow } : { x: -sheet.offsetWidth / 2, y: 0, isBelow };
};
