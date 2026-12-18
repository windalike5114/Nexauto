export type InventoryUnit = {
    key: string;
    label: string;
    onHand: number;
    reserved: number;
    revision: number;
    enabled: boolean;
};
export type InventoryComponent = {
    sku: string;
    unitKey: string;
    quantity: number;
};
export type InventoryDemand = {
    sku: string;
    quantity: number;
};
export type InventoryAdjustment = {
    unitKey: string;
    onHand: number;
    revision: number;
    reference: string;
};
export type InventoryReturn = {
    orderId: string;
    sku: string;
    quantity: number;
    restockable: boolean;
    reference: string;
};
export type InventoryNewUnit = {
    unitKey: string;
    label: string;
    onHand: number;
};
export type InventoryOffer = {
    sku: string;
    components: Array<{
        unitKey: string;
        quantity: number;
    }>;
};
export type InventoryRefund = {
    refundId: string;
    intentId: string;
    currency: string;
    amountMinor: number;
};
export type InventoryPayment = {
    orderId: string;
    sessionId: string;
    intentId: string | null;
    currency: string | null;
    amountMinor: number | null;
    patch: Record<string, unknown>;
};
