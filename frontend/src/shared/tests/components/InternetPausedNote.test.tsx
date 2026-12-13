import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InternetPausedNote } from '../../components/InternetPausedNote';

describe('InternetPausedNote', () => {
  it('says the internet is paused until dismissed, and stays dismissed when the page reloads', () => {
    const { unmount } = render(<InternetPausedNote />);
    expect(screen.getByRole('status')).toHaveTextContent("Your phone's internet is paused while you're on the party Wi-Fi.");
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    unmount();
    render(<InternetPausedNote />);
    expect(screen.queryByRole('status')).toBeNull();
    sessionStorage.clear();
  });
});
