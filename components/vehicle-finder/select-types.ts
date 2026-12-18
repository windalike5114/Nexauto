import type { VehicleOption } from '@/src/domain/vehicle';
import type { FinderPopularOrder } from '@/src/domain/vehicle-finder';

export type FinderSelectProps = {
  label: string; value: string; options: VehicleOption[]; disabled: boolean; onChange: (value: string) => void;
  className?: string; popularNames?: readonly string[]; sortAlphabetically?: boolean; popularOrder?: FinderPopularOrder;
  inputMode?: 'text' | 'numeric';
};
