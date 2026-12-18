'use client';

import {useFormStatus} from 'react-dom';

export function AdminSubmitButton({children, pendingLabel, className, disabled}: {
  children: string; pendingLabel?: string; className?: string; disabled?: boolean;
}) {
  const {pending} = useFormStatus();

  return <button type="submit" disabled={pending || disabled} aria-busy={pending}
    className={`min-h-11 rounded bg-ink px-4 py-2 font-bold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:opacity-60 aria-busy:cursor-wait ${className ?? ''}`}>
    {pending ? pendingLabel ?? 'Saving…' : children}
  </button>;
}
