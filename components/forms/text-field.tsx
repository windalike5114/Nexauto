type Props = { id: string; label: string; value: string; onChange: (value: string) => void; type?: string;
  required?: boolean; disabled?: boolean; minLength?: number; placeholder?: string; autoComplete?: string };

export function TextField({id,label,value,onChange,type='text',required=false,disabled=false,minLength,placeholder,autoComplete}: Props) {
  return <div>
    <label className="text-sm font-black" htmlFor={id}>{label}</label>
    <input id={id} type={type} required={required} disabled={disabled} minLength={minLength} value={value} placeholder={placeholder}
      autoComplete={autoComplete} onChange={event => onChange(event.target.value)}
      className="mt-2 h-12 w-full rounded border border-black/10 px-3 outline-none focus:border-ink disabled:bg-zinc-100 disabled:text-steel"/>
  </div>;
}
