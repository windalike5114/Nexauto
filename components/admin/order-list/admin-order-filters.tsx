import {adminFulfilmentStatuses, adminOrderSorts, type AdminOrderListQuery} from '@/lib/domain/admin';
import {OrderFilterForm} from './order-filter-form';

export function AdminOrderFilters({query}:{query:AdminOrderListQuery}){
  return <OrderFilterForm>
    <input type="hidden" name="tab" value="orders"/>
    <input type="hidden" name="page" value="1"/>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:items-end">
      <label className="min-w-0">
        <span className="text-xs font-bold text-steel">Search</span>
        <input name="search" defaultValue={query.search??''} placeholder="Order, email, customer"
          className="mt-2 h-11 w-full rounded border border-black/15 px-3 text-sm focus-visible:outline-2 focus-visible:outline-signal"/>
      </label>
      <Select label="Order status" name="orderStatus" value={query.orderStatus} options={['paid','refunded']}/>
    </div>
    <AdvancedFilters query={query}/>
  </OrderFilterForm>;
}

function AdvancedFilters({query}:{query:AdminOrderListQuery}) {
  const hasFilters = Boolean(query.fulfilmentStatus || query.dateFrom ||
    query.dateTo || query.needsAttention || query.sort !== 'order_desc' || query.pageSize !== 25);
  return <details key={String(hasFilters)} open={hasFilters} className="border-t border-black/10 pt-3">
    <summary className="w-fit cursor-pointer rounded px-2 py-3 text-sm font-bold text-ink hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-signal">More filters</summary>
    <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Select label="Fulfilment" name="fulfilmentStatus" value={query.fulfilmentStatus} options={adminFulfilmentStatuses}/>
      <DateField label="From" name="dateFrom" value={query.dateFrom}/>
      <DateField label="To" name="dateTo" value={query.dateTo}/>
      <Select label="Sort" name="sort" value={query.sort} options={adminOrderSorts} labels={sortLabels} wide/>
      <Select label="Page size" name="pageSize" value={String(query.pageSize)} options={['25','50','100']}/>
      <label className="flex min-h-11 items-center gap-2 self-end">
        <input name="needsAttention" type="checkbox" value="true" defaultChecked={query.needsAttention} className="h-4 w-4 accent-red-600"/>
        <span className="text-sm font-bold">Needs attention</span>
      </label>
    </div>
  </details>;
}

const sortLabels:Record<string,string>={order_desc:'Order number: newest first',order_asc:'Order number: oldest first',created_desc:'Created date: newest first',created_asc:'Created date: oldest first'};

type SelectProps={label:string;name:string;value?:string;options:readonly string[];labels?:Record<string,string>;wide?:boolean};
function Select({label,name,value,options,labels={},wide=false}:SelectProps){
  return <label className={`min-w-0 ${wide?'sm:col-span-2':''}`}>
    <span className="text-xs font-bold text-steel">{label}</span>
    <select name={name} defaultValue={value??''} className="mt-2 h-11 w-full rounded border border-black/15 bg-white px-3 text-sm">
      <option value="">Any</option>{options.map(option=><option key={option} value={option}>{labels[option]??option.replaceAll('_',' ')}</option>)}
    </select>
  </label>;
}

function DateField({label,name,value}:{label:string;name:string;value?:string}){
  return <label className="min-w-0">
    <span className="text-xs font-bold text-steel">{label}</span>
    <input name={name} type="date" defaultValue={value?.slice(0,10)??''} className="mt-2 h-11 w-full min-w-0 rounded border border-black/15 px-3 text-sm"/>
  </label>;
}
