export type OrderVehicleApplication = {
  id: string;
  seriesId: string | null;
  series: string | null;
  engineId: string;
  engine: string | null;
  variantId: string;
  variant: string | null;
  body: string | null;
  drive: string | null;
  vehicleClass: string | null;
};

export type OrderVehicleSnapshot = {
  version: 1;
  selection: 'exact' | 'range';
  makeId: string;
  modelId: string;
  make: string;
  model: string;
  year: number;
  versionLabel: string | null;
  applicationId: string | null;
  series: string | null;
  engine: string | null;
  variant: string | null;
  applications: OrderVehicleApplication[];
};
