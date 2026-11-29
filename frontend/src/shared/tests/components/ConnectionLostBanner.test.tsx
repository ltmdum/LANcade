import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConnectionLostBanner } from '../../components/ConnectionLostBanner';

describe('ConnectionLostBanner', () => {
  it('announces that the connection to the host was lost', () => {
    render(<ConnectionLostBanner />);

    expect(screen.getByRole('alert')).toHaveTextContent('Lost connection to the host. Reconnecting...');
  });
});
