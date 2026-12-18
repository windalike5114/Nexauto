import type { InventoryUnit, InventoryComponent, InventoryDemand } from './entity';
export function inventoryAvailability(components: InventoryComponent[], units: InventoryUnit[]) {
    if (!components.length)
        return 0;
    return Math.max(0, Math.min(...components.map(component => {
        const unit = units.find(unit => unit.key === component.unitKey);
        return unit?.enabled && component.quantity > 0 ? Math.floor((unit.onHand - unit.reserved) / component.quantity) : 0;
    })));
}
export function aggregateInventoryDemand(lines: InventoryDemand[], components: InventoryComponent[]) {
    const quantities = new Map<string, number>();
    for (const line of lines) {
        if (!Number.isSafeInteger(line.quantity) || line.quantity < 1)
            throw new Error('INVENTORY_QUANTITY');
        const matches = components.filter(component => component.sku === line.sku);
        if (!matches.length)
            throw new Error('INVENTORY_NOT_CONFIGURED');
        for (const component of matches) {
            const quantity = (quantities.get(component.unitKey) ?? 0) + line.quantity * component.quantity;
            if (!Number.isSafeInteger(quantity) || component.quantity < 1)
                throw new Error('INVENTORY_QUANTITY');
            quantities.set(component.unitKey, quantity);
        }
    }
    return [...quantities].sort(([a], [b]) => a.localeCompare(b)).map(([unitKey, quantity]) => ({ unitKey, quantity }));
}
export { inventoryError } from './errors';
export type { InventoryError } from './errors';
