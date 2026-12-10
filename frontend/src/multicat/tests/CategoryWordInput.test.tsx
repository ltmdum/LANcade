import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CategoryWordInput } from '../components/CategoryWordInput';

describe('CategoryWordInput', () => {
  const props = {
    category: 'Animals', currentInput: 'Tiger', acceptedWord: undefined, letter: 'T', timeUp: false,
    onInputChange: () => {}, onSubmit: vi.fn((_category: string, e: React.FormEvent) => e.preventDefault()),
  };

  it("doesn't let a tap on Submit take focus from the box, so the keyboard stays up", () => {
    render(<CategoryWordInput {...props} />);
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Submit' }))).toBe(false);
  });

  it('puts focus back in the box after submitting', () => {
    render(<CategoryWordInput {...props} />);
    const button = screen.getByRole('button', { name: 'Submit' });
    button.focus();
    fireEvent.click(button);
    expect(props.onSubmit).toHaveBeenCalledWith('Animals', expect.anything());
    expect(document.activeElement).toBe(screen.getByPlaceholderText('Word starting with T'));
  });
});
