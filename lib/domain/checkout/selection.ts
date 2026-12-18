import type {VehicleApplication,VehicleContext} from '@/src/domain/vehicle';
import type {CartItem} from '@/src/domain/storefront';
import type {OrderVehicleSnapshot} from '@/src/domain/order-vehicle';
import type {WiperEvidence} from '@/src/domain/fitment';
import type {WiperConnectorSnapshot} from '@/src/domain/checkout';
export type ResolvedCheckoutSelection={vehicle:VehicleContext;applications:VehicleApplication[];entries:Array<{sku:string;status?:string;condition?:string}>;wipers?:WiperEvidence[]};
export type VerifiedCheckoutSelection={attributes:CartItem['attributes'];vehicleSnapshot:OrderVehicleSnapshot|null;wiperSnapshot?:WiperConnectorSnapshot|null};
export interface CheckoutSelectionRepository {
  decode(raw:unknown):VehicleContext|null;
  resolve(context:VehicleContext,items:CartItem[]):Promise<ResolvedCheckoutSelection|null>;
}
