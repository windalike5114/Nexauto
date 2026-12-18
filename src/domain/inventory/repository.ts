import type { InventoryAdjustment, InventoryReturn, InventoryNewUnit, InventoryOffer, InventoryRefund,InventoryPayment } from './entity';
export type InventoryRepository = {
    availability(skus: string[]): Promise<Record<string, number>>;
    adjust(input: InventoryAdjustment, actor: string): Promise<void>;
    receive(input: InventoryReturn, actor: string): Promise<void>;
    fulfil(orderId: string, actor: string): Promise<void>;
    create(input: InventoryNewUnit, actor: string): Promise<void>;
    configure(input: InventoryOffer, actor: string): Promise<void>;
    expire(limit: number): Promise<number>;
    refund(input: InventoryRefund): Promise<void>;
};
export interface InventoryPaymentRepository {
  finalise(input:InventoryPayment):Promise<{order_number:string|null;inventory_state:'committed'|'review'|'legacy'}>;
  close(input:{orderId:string;sessionId:string|null;intentId:string|null;reason:'expired'|'failed'|'cancelled'}):Promise<void>;
}
