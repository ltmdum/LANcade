import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NumberField } from '../components/NumberField';

describe('NumberField', () => {
  it("is a numeric search box, so Chrome shows the number pad without its autofill strip", () => {
    render(<NumberField label="Bid" value="56" onChange={() => {}} />);
    const input = screen.getByDisplayValue('56');
    expect(input).toHaveAttribute('type', 'search');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('autocomplete', 'off');
  });

  it('keeps only the digits of what is typed', () => {
    const onChange = vi.fn();
    render(<NumberField label="Bid" value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '6a5' } });
    expect(onChange).toHaveBeenCalledWith('65');
  });
});
