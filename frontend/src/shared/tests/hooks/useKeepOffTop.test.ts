import { afterEach, describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useKeepOffTop } from '../../hooks/useKeepOffTop';

/**
 * Pretend the page is scrolled to a given position, and watch for it being moved.
 * @param y How far down the page is scrolled.
 * @returns The scrollTo spy.
 */
function scrolledTo(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  return vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
}

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

describe('useKeepOffTop', () => {
  it("keeps the page a pixel taller than the window and a pixel down, so the sign-in window's pull-to-refresh never starts", () => {
    const scrollTo = scrolledTo(0);
    const { unmount } = renderHook(() => useKeepOffTop(true));
    const root = document.documentElement;
    expect(root).toHaveClass('keep-off-top');
    expect(root.style.getPropertyValue('--window-height')).toBe(`${window.innerHeight}px`);
    expect(scrollTo).toHaveBeenCalledWith(0, 1);

    for (const event of ['scroll', 'touchend', 'resize']) {
      scrollTo.mockClear();
      window.dispatchEvent(new Event(event));
      expect(scrollTo, event).toHaveBeenCalledWith(0, 1);
    }

    unmount();
    expect(root).not.toHaveClass('keep-off-top');
    scrollTo.mockClear();
    window.dispatchEvent(new Event('scroll'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves a page that is already scrolled down alone', () => {
    const scrollTo = scrolledTo(40);
    renderHook(() => useKeepOffTop(true));
    window.dispatchEvent(new Event('scroll'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does nothing outside captive-portal mode', () => {
    const scrollTo = scrolledTo(0);
    renderHook(() => useKeepOffTop(false));
    window.dispatchEvent(new Event('scroll'));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(document.documentElement).not.toHaveClass('keep-off-top');
  });
});
