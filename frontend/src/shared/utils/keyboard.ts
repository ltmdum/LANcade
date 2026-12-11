/** How much of the screen's height the viewport loses before it counts as the keyboard. */
const KEYBOARD_SHARE = 0.25;

/**
 * Keep the `keyboard-open` class on the page while the on-screen keyboard is up, so screens can
 * shrink what's above the text box and keep it in view. The keyboard shows as the viewport losing
 * a big share of its tallest height at the current width.
 * @param root The element to mark, normally `<html>`.
 * @param viewport The browser's visual viewport, if it has one.
 * @returns A function that stops watching.
 */
export function watchKeyboard(root: HTMLElement, viewport: VisualViewport | null): () => void {
  if (!viewport) return () => {};
  let width = viewport.width;
  let tallest = viewport.height;
  const update = () => {
    if (viewport.width !== width) {
      width = viewport.width;
      tallest = viewport.height;
    }
    tallest = Math.max(tallest, viewport.height);
    root.classList.toggle('keyboard-open', viewport.height < tallest * (1 - KEYBOARD_SHARE));
  };
  viewport.addEventListener('resize', update);
  return () => viewport.removeEventListener('resize', update);
}
