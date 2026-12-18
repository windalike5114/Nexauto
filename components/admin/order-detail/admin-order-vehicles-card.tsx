import type {OrderVehicleView} from '@/src/interface/order-vehicle';
import {OrderVehicleDetails} from '../order-vehicle';

export function AdminOrderVehiclesCard({ vehicles }: { vehicles: OrderVehicleView[] }) {
  return (
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-black">Vehicle snapshots</h2>
      <div className="mt-4 grid gap-3">
        {vehicles.map((vehicle) => (
          <article key={vehicle.key} className="min-w-0 rounded border border-black/10 bg-zinc-50 p-4">
            <h3 className="font-black">{vehicle.label}</h3>
            <OrderVehicleDetails vehicle={vehicle} candidates/>
          </article>
        ))}
        {vehicles.length === 0 ? <p className="text-sm font-bold text-steel">No vehicle snapshot saved.</p> : null}
      </div>
    </section>
  );
}
