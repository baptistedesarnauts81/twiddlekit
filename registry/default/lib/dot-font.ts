/** Letters on a grid of dots, 7 rows high. Each number is a row, read as bits from left to right. */
const FONT: Record<string, [width: number, ...rows: number[]]> = {
  "0": [5, 14, 17, 17, 17, 17, 17, 14], "1": [5, 4, 12, 4, 4, 4, 4, 14], "2": [5, 14, 17, 1, 6, 8, 16, 31],
  "3": [5, 14, 17, 1, 6, 1, 17, 14], "4": [5, 2, 6, 10, 18, 31, 2, 2], "5": [5, 31, 16, 30, 1, 1, 17, 14],
  "6": [5, 14, 16, 16, 30, 17, 17, 14], "7": [5, 31, 1, 2, 4, 8, 8, 8], "8": [5, 14, 17, 17, 14, 17, 17, 14],
  "9": [5, 14, 17, 17, 15, 1, 1, 14],
  A: [5, 14, 17, 17, 31, 17, 17, 17], B: [5, 30, 17, 17, 30, 17, 17, 30], C: [5, 14, 17, 16, 16, 16, 17, 14],
  D: [5, 30, 17, 17, 17, 17, 17, 30], E: [5, 31, 16, 16, 30, 16, 16, 31], F: [5, 31, 16, 16, 30, 16, 16, 16],
  G: [5, 14, 17, 16, 23, 17, 17, 14], H: [5, 17, 17, 17, 31, 17, 17, 17], I: [3, 7, 2, 2, 2, 2, 2, 7],
  J: [5, 1, 1, 1, 1, 17, 17, 14], K: [5, 17, 18, 20, 24, 20, 18, 17], L: [5, 16, 16, 16, 16, 16, 16, 31],
  M: [5, 17, 27, 21, 21, 17, 17, 17], N: [5, 17, 25, 21, 19, 17, 17, 17], O: [5, 14, 17, 17, 17, 17, 17, 14],
  P: [5, 30, 17, 17, 30, 16, 16, 16], Q: [5, 14, 17, 17, 17, 21, 18, 13], R: [5, 30, 17, 17, 30, 20, 18, 17],
  S: [5, 15, 16, 16, 14, 1, 1, 30], T: [5, 31, 4, 4, 4, 4, 4, 4], U: [5, 17, 17, 17, 17, 17, 17, 14],
  V: [5, 17, 17, 17, 17, 17, 10, 4], W: [5, 17, 17, 17, 21, 21, 27, 17], X: [5, 17, 17, 10, 4, 10, 17, 17],
  Y: [5, 17, 17, 10, 4, 4, 4, 4], Z: [5, 31, 1, 2, 4, 8, 16, 31],
  " ": [2, 0, 0, 0, 0, 0, 0, 0], ",": [2, 0, 0, 0, 0, 0, 1, 2], ".": [1, 0, 0, 0, 0, 0, 0, 1], ":": [1, 0, 0, 1, 0, 1, 0, 0],
  "!": [1, 1, 1, 1, 1, 1, 0, 1], "-": [3, 0, 0, 0, 7, 0, 0, 0], "+": [5, 0, 4, 4, 31, 4, 4, 0], "/": [3, 1, 1, 2, 2, 2, 4, 4],
  "%": [5, 24, 25, 2, 4, 8, 19, 3], $: [5, 4, 15, 20, 14, 5, 30, 4], "€": [5, 7, 8, 30, 8, 30, 8, 7], "£": [5, 6, 9, 8, 28, 8, 8, 31],
};

export const FONT_HEIGHT = 7;
const glyph = (char: string) => FONT[char] ?? FONT[char.toUpperCase()] ?? FONT[/\s/.test(char) ? " " : "-"];

/** How many dots wide a text is. */
export const widthOf = (text: string) => [...text].reduce((sum, char) => sum + glyph(char)[0] + 1, -1);

/** Which dots are lit, row by row, on a line of `columns` by `rows`. */
export function setText(text: string, columns: number, rows: number, align: "left" | "center" | "right") {
  const lit = new Array<boolean>(columns * rows).fill(false);
  const free = columns - widthOf(text), top = Math.floor((rows - FONT_HEIGHT) / 2);
  let x = align === "left" ? 0 : align === "right" ? free : Math.floor(free / 2);
  for (const char of text) {
    const [width, ...lines] = glyph(char);
    lines.forEach((bits, r) => {
      for (let c = 0; c < width; c++) {
        const at = x + c;
        if (bits & (1 << (width - 1 - c)) && at >= 0 && at < columns) lit[(top + r) * columns + at] = true;
      }
    });
    x += width + 1;
  }
  return lit;
}
