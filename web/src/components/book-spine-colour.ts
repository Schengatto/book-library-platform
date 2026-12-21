const DEFAULT_CLOTH_COLOUR = "#2c6a4c";

export const CLOTH_COLOURS = [DEFAULT_CLOTH_COLOUR, "#2f4a6b", "#7a3b3b", "#8a6424", "#5f6b6e", "#4b5a3a"];

export function spineColour(isbn: string): string {
  let hash = 0;
  for (const character of isbn) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return CLOTH_COLOURS[hash % CLOTH_COLOURS.length] ?? DEFAULT_CLOTH_COLOUR;
}
