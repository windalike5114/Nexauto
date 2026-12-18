type Props={id:string;label:string;value:string;change:(value:string)=>void;autoComplete:string;maxLength:number;type?:string;required?:boolean};

export function CheckoutField({id,label,value,change,autoComplete,maxLength,type='text',required=false}:Props){
  return <label htmlFor={`checkout-${id}`} className="block text-sm font-semibold text-ink">
    {label}
    <input id={`checkout-${id}`} name={id} value={value} onChange={event=>change(event.target.value)} type={type} autoComplete={autoComplete} required={required} maxLength={maxLength}
      className="mt-2 h-12 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base font-normal text-ink outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10"/>
  </label>;
}
