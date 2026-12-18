import type { OrderVehicleView } from '@/src/interface/order-vehicle';

export function OrderVehicleDetails({ vehicle, candidates = false }: { vehicle: OrderVehicleView; candidates?: boolean }) {
  const missing = vehicle.selection === 'range' ? 'Not confirmed' : 'Not recorded';
  return (
    <div className="min-w-0">
      {vehicle.versionLabel ? <p className="mt-1 break-words text-sm text-steel">{vehicle.versionLabel}</p> : null}
      {vehicle.selection === 'range' ? <p className="mt-2 text-sm font-semibold text-amber-800">Multiple configurations</p> : null}
      <VehicleFields series={vehicle.series} engine={vehicle.engine} variant={vehicle.variant} missing={missing} />
      {vehicle.body ? <p className="mt-2 break-words text-sm text-steel">{vehicle.body}</p> : null}
      {vehicle.fitmentRange ? <p className="mt-2 break-words text-sm text-steel">Fitment range: {vehicle.fitmentRange}</p> : null}
      {candidates && vehicle.selection === 'range' ? <CandidateConfigurations vehicle={vehicle} /> : null}
    </div>
  );
}

function VehicleFields({ series, engine, variant, missing }: {
  series: string | null; engine: string | null; variant: string | null; missing: string;
}) {
  return (
    <dl className="mt-3 grid min-w-0 gap-3 sm:grid-cols-3">
      {[["Series", series], ["Engine", engine], ["Variant", variant]].map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-steel">{label}</dt>
          <dd className={`mt-1 break-words text-sm ${value ? 'font-semibold text-ink' : 'text-steel'}`}>{value || missing}</dd>
        </div>
      ))}
    </dl>
  );
}

function CandidateConfigurations({ vehicle }: { vehicle: OrderVehicleView }) {
  return (
    <details className="mt-3 border-t border-black/10 pt-2">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold underline underline-offset-4">
        Possible configurations ({vehicle.applications.length})
      </summary>
      <ol className="grid gap-3 pt-2">
        {vehicle.applications.map(application => (
          <li key={application.id} className="rounded border border-black/10 bg-white p-3">
            <VehicleFields series={application.series} engine={application.engine} variant={application.variant} missing="Not recorded" />
          </li>
        ))}
      </ol>
    </details>
  );
}
