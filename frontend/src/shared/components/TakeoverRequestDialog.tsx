import { useEffect, useState } from 'react';
import type { AdminTakeoverState } from '@lancade/shared';
import { answerTakeover } from '../utils/api';
import { ConfirmDialog } from './ConfirmDialog';

interface TakeoverRequestDialogProps {
  request: NonNullable<AdminTakeoverState['request']>;
  /** Client clock minus server clock, in milliseconds. */
  clockSkew: number;
  accessKey: string;
}

/**
 * Asks the admin whether a player may take over, counting down to the
 * moment the role is handed over anyway.
 * @param props The request, the clock skew and the admin key.
 * @returns Dialog element.
 */
export function TakeoverRequestDialog({ request, clockSkew, accessKey }: TakeoverRequestDialogProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((request.endsAt - (now - clockSkew)) / 1000));

  return (
    <ConfirmDialog
      isOpen
      title={`${request.name} wants to take over as admin.`}
      confirmLabel="Accept"
      cancelLabel={`Decline (${secondsLeft})`}
      onConfirm={() => answerTakeover(true, accessKey)}
      onCancel={() => answerTakeover(false, accessKey)}
    />
  );
}
