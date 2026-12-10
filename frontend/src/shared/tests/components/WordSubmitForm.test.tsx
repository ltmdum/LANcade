import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WordSubmitForm } from '../../components/WordSubmitForm';

/**
 * Show the form with a word typed in.
 * @param onSubmit Called on submit.
 */
function renderForm(onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())) {
  render(<WordSubmitForm value="Tiger" onChange={() => {}} onSubmit={onSubmit} letter="T" />);
  return { input: screen.getByPlaceholderText('Word starting with T'), button: screen.getByRole('button', { name: 'Submit' }), onSubmit };
}

describe('WordSubmitForm', () => {
  it("doesn't let a tap on Submit take focus from the box, so the keyboard stays up", () => {
    const { button } = renderForm();
    expect(fireEvent.mouseDown(button)).toBe(false);
  });

  it("is a search box with autocomplete off, so Chrome shows no autofill strip, and the keyboard's Enter key says Go", () => {
    const { input } = renderForm();
    expect(input).toHaveAttribute('type', 'search');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveAttribute('enterkeyhint', 'go');
  });

  it('puts focus back in the box after submitting, ready for the next word', () => {
    const { input, button, onSubmit } = renderForm();
    button.focus();
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
  });
});
