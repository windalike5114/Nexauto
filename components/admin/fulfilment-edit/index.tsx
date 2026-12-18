'use client';

import {useActionState, useState} from 'react';
import {AdminSubmitButton} from '@/components/admin/interaction';

type FulfilmentEditProps = {
  id: string;
  status: string;
  note: string | null;
  action: (form: FormData) => Promise<void>;
};
const statuses = [
  {value:'pending',label:'Awaiting preparation'},
  {value:'selected',label:'Preparing'},
  {value:'packed',label:'Packed'},
  {value:'fulfilled',label:'Completed'},
  {value:'issue',label:'Issue'},
];

export function FulfilmentEdit({id,status,note,action}: FulfilmentEditProps) {
  const [message, save, pending] = useActionState(async (_previous: 'saved' | 'error' | null, data: FormData) => {
    try {
      await action(data);
      return 'saved';
    } catch {
      return 'error';
    }
  }, null);
  const [draftStatus, setDraftStatus] = useState(status);
  const [draftNote, setDraftNote] = useState(note ?? '');
  const hasChanges = draftStatus !== status || draftNote.trim() !== (note ?? '').trim();

  return <form action={save} aria-busy={pending} className="mt-5">
    <fieldset disabled={pending} className="grid min-w-0 gap-3">
    <input type="hidden" name="fulfillmentId" value={id}/>
    <label className="block">
      <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">Status</span>
      <select name="status" value={draftStatus} onChange={event => setDraftStatus(event.currentTarget.value)} className="mt-2 h-11 w-full rounded border border-black/10 bg-white px-3 text-sm font-bold">
        {statuses.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    <label className="block">
      <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">Admin note</span>
      <textarea name="adminNote" value={draftNote} onChange={event => setDraftNote(event.currentTarget.value)} className="mt-2 min-h-20 w-full rounded border border-black/10 p-3 text-sm font-bold"/>
    </label>
    <AdminSubmitButton disabled={!hasChanges} className="justify-self-start text-sm">Save fulfilment</AdminSubmitButton>
    </fieldset>
    {!pending && message === 'saved' && !hasChanges && <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">Fulfilment saved.</p>}
    {!pending && message === 'error' && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">Could not save fulfilment. Review the fields and try again.</p>}
  </form>;
}
