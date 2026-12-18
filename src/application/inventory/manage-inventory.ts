import { inventoryError, isBladeStockUnit, validWiperStockOffer, type InventoryError, type InventoryAdjustment, type InventoryRepository, type InventoryReturn, type InventoryNewUnit, type InventoryOffer, } from '../../domain/inventory';
import type { Result } from '../../domain/result';
export function makeInventoryManagement(repository: InventoryRepository, authorize: () => Promise<string>) {
    async function execute(operation: (actor: string) => Promise<void>, valid = true): Promise<Result<void, InventoryError>> {
        let actor: string;
        try {
            actor = await authorize();
        }
        catch {
            return { ok: false, error: { code: 'INVENTORY_FORBIDDEN' } };
        }
        if (!valid) return { ok: false, error: { code: 'INVENTORY_INVALID' } };
        try {
            await operation(actor);
            return { ok: true, value: undefined };
        }
        catch (error) {
            return { ok: false, error: inventoryError(error) };
        }
    }
    return {
        adjust: (input: InventoryAdjustment) => execute(actor => repository.adjust(input, actor), !input.unitKey.startsWith('warehouse:') || isBladeStockUnit(input.unitKey)),
        receive: (input: InventoryReturn) => execute(actor => repository.receive(input, actor)),
        fulfil: (orderId: string) => execute(actor => repository.fulfil(orderId, actor)),
        create: (input: InventoryNewUnit) => execute(actor => repository.create(input, actor), isBladeStockUnit(input.unitKey)),
        configure: (input: InventoryOffer) => execute(actor => repository.configure(input, actor), validWiperStockOffer(input)),
    };
}
