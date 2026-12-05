import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoundResult } from '../components/RoundResult';

describe('RoundResult', () => {
  it('says how the round ended', () => {
    render(<RoundResult finishReason="wrong_vote" finalGuess={null} />);

    expect(screen.getByText('The Undercover Agent escaped undetected!')).toBeInTheDocument();
  });

  it('says nobody scores when the round ended because a player was ejected', () => {
    render(<RoundResult finishReason="player_ejected" finalGuess={null} />);

    expect(screen.getByText('Nobody scores this round.')).toBeInTheDocument();
  });
});
