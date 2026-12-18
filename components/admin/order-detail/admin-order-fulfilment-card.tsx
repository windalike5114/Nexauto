import {FulfilmentEdit} from "../fulfilment-edit";
import type {AdminOrderDetailFulfilment, AdminOrderDetailItem, AdminOrderDetailVehicleSnapshot} from '@/src/interface/admin';

export function AdminOrderFulfilmentCard({
  fulfilments,
  items,
  vehicles,
  action
}: {
  fulfilments: AdminOrderDetailFulfilment[];
  items: AdminOrderDetailItem[];
  vehicles: AdminOrderDetailVehicleSnapshot[];
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-black">Wiper fulfilment</h2>
      <div className="mt-4 grid gap-4">
        {fulfilments.map((fulfilment) => {
          const item = items.find((candidate) => candidate.id === fulfilment.relationship.itemId);
          const vehicle = vehicles.find((candidate) => candidate.vehicleApplicationId && candidate.vehicleApplicationId === fulfilment.vehicleApplicationId);
          return (
            <article key={fulfilment.id} className="rounded border border-black/10 bg-zinc-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="font-black">{item?.sku ?? fulfilment.relationship.label}</h3>
                  <p className="mt-1 text-sm font-bold text-steel">{vehicle?.label ?? fulfilment.relationship.label}</p>
                </div>
                <span className="w-fit rounded bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.12em] text-steel ring-1 ring-black/10">{fulfilment.connectorStatus}</span>
              </div>
              <FulfilmentSpecifications fulfilment={fulfilment} productType={item?.productType}/>
              <FulfilmentEdit id={fulfilment.id} status={fulfilment.connectorStatus} note={fulfilment.adminNote} action={action}/>
            </article>
          );
        })}
        {fulfilments.length === 0 ? <p className="text-sm font-bold text-steel">No wiper fulfilment details yet.</p> : null}
      </div>
    </section>
  );
}

function FulfilmentSpecifications({fulfilment,productType}:{fulfilment:AdminOrderDetailFulfilment;productType?:AdminOrderDetailItem['productType']}) {
  const rearOnly=productType==='rear_wiper',single=productType==='front_wiper_single';
  return <dl className="mt-4 grid gap-3 text-sm font-bold text-steel sm:grid-cols-3">
    {!rearOnly?<><Meta label={single?'Front':'Driver'} value={formatLength(fulfilment.driverLengthIn)}/>
      <Meta label={single?'Front connector':'Driver connector'} value={formatConnector(fulfilment.driverConnector)}/></>:null}
    {!rearOnly&&!single?<><Meta label="Passenger" value={formatLength(fulfilment.passengerLengthIn)}/>
      <Meta label="Passenger connector" value={formatConnector(fulfilment.passengerConnector)}/></>:null}
    {rearOnly||fulfilment.rearLengthIn!==null?<><Meta label="Rear" value={formatLength(fulfilment.rearLengthIn)}/>
      <Meta label="Rear connector" value={formatConnector(fulfilment.rearConnector)}/></>:null}
  </dl>;
}

function formatConnector(value:string|null){return value?.trim()?`#${value}`:'Needs review';}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-black uppercase tracking-[0.12em]">{label}</dt>
      <dd className="mt-1 break-all text-ink">{value}</dd>
    </div>
  );
}

function formatLength(value: number | null) {
  return value === null ? "Not stored" : `${value}" / ${Math.round(value * 25.4)} mm`;
}
