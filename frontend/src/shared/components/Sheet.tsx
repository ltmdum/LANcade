import { useEffect, type ReactNode } from 'react';
import './Sheet.css';

interface SheetProps {
  /** What the sheet is about, for screen readers. */
  label: string;
  /** Called when the scrim is tapped or Escape is pressed. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * A sheet that slides up from the bottom of the screen over a dimmed page.
 * @param props The sheet's label, close handler and content.
 * @returns Sheet element.
 */
export function Sheet({ label, onClose, children }: SheetProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="sheet-scrim" data-testid="sheet-scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <span className="sheet-grab" />
        {children}
      </div>
    </>
  );
}
