import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NextGameCard } from '../../../components/lobby/NextGameCard';

const multicat = { id: 'multicat', name: 'Multicat', shortName: 'Multicat', family: 'Category Clash', tagline: 't', howToPlay: ['a', 'b', 'c'], icon: '<svg/>', medals: true, minPlayers: 2 };

describe('NextGameCard', () => {
  it("shows the game's family and short name, and its options", () => {
    render(<NextGameCard entry={multicat} name="Category Clash: Multicat" summary="1:30 · Animals" onChange={() => {}} onOptions={() => {}} />);
    expect(screen.getByText('Category Clash')).toBeInTheDocument();
    expect(screen.getByText('Multicat')).toBeInTheDocument();
    expect(screen.getByText('1:30 · Animals')).toBeInTheDocument();
  });

  it("uses the game's full name until the catalogue arrives", () => {
    render(<NextGameCard name="Category Clash: Multicat" summary="" onChange={() => {}} onOptions={() => {}} />);
    expect(screen.getByText('Category Clash: Multicat')).toBeInTheDocument();
  });

  it('opens Change and Options', () => {
    const onChange = vi.fn();
    const onOptions = vi.fn();
    render(<NextGameCard entry={multicat} name="Multicat" summary="1:30" onChange={onChange} onOptions={onOptions} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(onChange).toHaveBeenCalled();
    expect(onOptions).toHaveBeenCalled();
  });

  it('leaves out Options for a game without any', () => {
    render(<NextGameCard entry={multicat} name="Multicat" summary="" onChange={() => {}} onOptions={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Options' })).toBeNull();
  });
});
