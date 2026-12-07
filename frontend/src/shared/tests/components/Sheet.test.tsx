import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Sheet } from '../../components/Sheet';

describe('Sheet', () => {
  it('shows its content in a labelled dialog', () => {
    render(<Sheet label="Your name" onClose={() => {}}><p>Inside</p></Sheet>);
    expect(screen.getByRole('dialog', { name: 'Your name' })).toHaveTextContent('Inside');
  });

  it('closes when the dimmed page is tapped', () => {
    const onClose = vi.fn();
    render(<Sheet label="x" onClose={onClose}>y</Sheet>);
    fireEvent.click(screen.getByTestId('sheet-scrim'));
    expect(onClose).toHaveBeenCalled();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<Sheet label="x" onClose={onClose}>y</Sheet>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
