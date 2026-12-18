import Link from 'next/link';
import {BarChart3, CarFront, ClipboardList, FileText, Inbox, Mail, Package, Settings, ShoppingCart, Users, Wrench} from 'lucide-react';
import {appRoute} from '@/src/interface/navigation';
import {LinkFeedback} from '@/components/admin/interaction';

const primary = [
  {id:'overview', label:'Overview', href:'/admin', icon:ClipboardList},
  {id:'orders', label:'Orders', href:'/admin?tab=orders', icon:ShoppingCart},
  {id:'analytics', label:'Visits & checkout', href:'/admin/analytics', icon:BarChart3},
  {id:'inventory', label:'Warehouse', href:'/admin/inventory', icon:Package},
];
const secondary = [
  {id:'fulfillment', label:'Wiper fulfilment', href:'/admin?tab=fulfillment', icon:Wrench},
  {id:'products', label:'Products', href:'/admin?tab=products', icon:Package},
  {id:'fitment', label:'Vehicle fitment', href:'/admin?tab=fitment', icon:CarFront},
  {id:'customers', label:'Customers', href:'/admin?tab=customers', icon:Users},
  {id:'enquiries', label:'Enquiries', href:'/admin?tab=enquiries', icon:Inbox},
  {id:'emails', label:'Emails', href:'/admin?tab=emails', icon:Mail},
  {id:'content', label:'Content', href:'/admin?tab=content', icon:FileText},
  {id:'settings', label:'Settings', href:'/admin?tab=settings', icon:Settings},
];
type Item = typeof primary[number] | typeof secondary[number];

export function adminSectionTitle(id: string) {
  return [...primary, ...secondary].find(item => item.id === id)?.label ?? 'Overview';
}

function SectionLink({item, active}: {item: Item; active: string}) {
  const Icon = item.icon;
  return <Link href={appRoute(item.href)}
    aria-current={item.id === active ? 'page' : undefined}
    className="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-semibold text-steel hover:bg-zinc-100 hover:text-ink active:bg-zinc-200 aria-[current=page]:bg-red-50 aria-[current=page]:text-signal focus-visible:outline-2 focus-visible:outline-signal">
    <Icon aria-hidden className="h-4 w-4 shrink-0"/><span>{item.label}</span><LinkFeedback/>
  </Link>;
}

export function AdminNavigation({active}: {active:string}) {
  return <aside className="min-w-0 border-b border-black/10 bg-white px-3 py-3 lg:border-b-0 lg:border-r lg:px-4 lg:py-6">
    <nav aria-label="Admin navigation" className="lg:sticky lg:top-4">
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1">
        {primary.map(item => <SectionLink key={item.id} item={item} active={active} />)}
      </div>
      <div className="mt-4 hidden gap-1 border-t border-black/10 pt-4 lg:grid">
        {secondary.map(item => <SectionLink key={item.id} item={item} active={active} />)}
      </div>
      <details className="mt-2 border-t border-black/10 pt-1 lg:hidden">
        <summary className="min-h-11 cursor-pointer rounded px-2 py-3 text-sm font-semibold text-steel hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-signal">
          {secondary.some(item => item.id === active) ? adminSectionTitle(active) : 'More admin sections'}
        </summary>
        <div className="grid grid-cols-2 gap-1 pb-1 sm:grid-cols-4">
          {secondary.map(item => <SectionLink key={item.id} item={item} active={active} />)}
        </div>
      </details>
    </nav>
  </aside>;
}
