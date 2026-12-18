import Image from 'next/image';
import {Facebook,Instagram} from 'lucide-react';

const paymentMethods=[
  {name:'Visa',icon:'visa'},
  {name:'Mastercard',icon:'mastercard'},
  {name:'Apple Pay',icon:'apple-pay'},
  {name:'Google Pay',icon:'google-pay'},
  {name:'Afterpay',icon:'afterpay'},
];

export function FooterMarks(){
  return <div className="flex flex-wrap items-center gap-4 sm:gap-6">
    <PaymentMarks/>
    <SocialMarks/>
  </div>;
}

function PaymentMarks(){
  return <ul aria-label="Accepted payment methods" className="flex flex-wrap items-center gap-2">
    {paymentMethods.map(method=><li key={method.icon} className="shrink-0">
      <Image src={`/payment-icons/${method.icon}.svg`} alt={method.name} width={60} height={40}
        unoptimized className="h-8 w-12 rounded-md bg-white object-contain sm:h-10 sm:w-[60px]"/>
    </li>)}
  </ul>;
}

function SocialMarks(){
  const linkClass='grid h-11 w-11 place-items-center rounded-full border border-white/20 text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white';
  return <nav aria-label="Follow NexAutoParts" className="flex items-center gap-2">
    <a href="https://www.facebook.com/profile.php?id=61591840591936" target="_blank" rel="noopener noreferrer"
      aria-label="NexAutoParts on Facebook (opens in a new tab)" className={linkClass}>
      <Facebook aria-hidden className="h-5 w-5" fill="currentColor" strokeWidth={0}/>
    </a>
    <a href="https://www.instagram.com/nexautoparts_nz/" target="_blank" rel="noopener noreferrer"
      aria-label="NexAutoParts on Instagram (opens in a new tab)" className={linkClass}>
      <Instagram aria-hidden className="h-5 w-5" strokeWidth={1.75}/>
    </a>
  </nav>;
}
