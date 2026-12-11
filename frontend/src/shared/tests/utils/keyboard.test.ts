import { describe, it, expect } from 'vitest';
import { watchKeyboard } from '../../utils/keyboard';

/**
 * A stand-in for the browser's visual viewport, which can be resized.
 * @param width Starting width.
 * @param height Starting height.
 * @returns The viewport, and a way to resize it.
 */
function fakeViewport(width: number, height: number) {
  const viewport = Object.assign(new EventTarget(), { width, height });
  const resize = (nextWidth: number, nextHeight: number) => {
    Object.assign(viewport, { width: nextWidth, height: nextHeight });
    viewport.dispatchEvent(new Event('resize'));
  };
  return { viewport: viewport as unknown as VisualViewport, resize };
}

describe('watchKeyboard', () => {
  it('marks the page while the on-screen keyboard takes up the bottom of the screen', () => {
    const root = document.createElement('html');
    const { viewport, resize } = fakeViewport(400, 800);
    watchKeyboard(root, viewport);
    expect(root).not.toHaveClass('keyboard-open');
    resize(400, 420);
    expect(root).toHaveClass('keyboard-open');
    resize(400, 800);
    expect(root).not.toHaveClass('keyboard-open');
  });

  it('ignores small changes, such as the address bar hiding', () => {
    const root = document.createElement('html');
    const { viewport, resize } = fakeViewport(400, 800);
    watchKeyboard(root, viewport);
    resize(400, 740);
    expect(root).not.toHaveClass('keyboard-open');
  });

  it('starts again when the phone turns, so landscape is not mistaken for a keyboard', () => {
    const root = document.createElement('html');
    const { viewport, resize } = fakeViewport(400, 800);
    watchKeyboard(root, viewport);
    resize(800, 400);
    expect(root).not.toHaveClass('keyboard-open');
    resize(800, 200);
    expect(root).toHaveClass('keyboard-open');
  });

  it('stops watching when asked', () => {
    const root = document.createElement('html');
    const { viewport, resize } = fakeViewport(400, 800);
    const stop = watchKeyboard(root, viewport);
    stop();
    resize(400, 420);
    expect(root).not.toHaveClass('keyboard-open');
  });

  it('does nothing in a browser without a visual viewport', () => {
    const root = document.createElement('html');
    expect(() => watchKeyboard(root, null)()).not.toThrow();
  });
});
