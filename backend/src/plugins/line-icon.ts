/**
 * Wrap SVG shapes in the frame every game icon shares: a 24×24 line drawing
 * in `currentColor`, so each screen can colour it.
 * @param shapes The icon's SVG shapes, drawn on a 24×24 grid.
 * @returns The complete SVG.
 */
export function lineIcon(shapes: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
}
