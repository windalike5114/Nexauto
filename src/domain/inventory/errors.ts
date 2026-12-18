export type InventoryError = {
    code: 'INVENTORY_FORBIDDEN' | 'INVENTORY_STALE' | 'INVENTORY_BELOW_RESERVED' | 'INVENTORY_UNAVAILABLE' | 'INVENTORY_CONFLICT' | 'INVENTORY_INVALID' | 'INVENTORY_STORAGE_UNAVAILABLE';
};
export function inventoryError(error: unknown): InventoryError {
    const code = error instanceof Error ? error.message : '';
    switch (code) {
        case 'INVENTORY_STALE':
        case 'INVENTORY_BELOW_RESERVED':
        case 'INVENTORY_UNAVAILABLE':
        case 'INVENTORY_CONFLICT':
            return { code };
        default:
            return { code: code.startsWith('INVENTORY_') ? 'INVENTORY_INVALID' : 'INVENTORY_STORAGE_UNAVAILABLE' };
    }
}
