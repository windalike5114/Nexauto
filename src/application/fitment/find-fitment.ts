import { coverageStatus, productMatchedMembers, productFitmentPositions, wiperDecision, type FitmentProduct, type FitmentRepository, type FitmentDecision } from '../../domain/fitment';
import type { Result } from '../../domain/result';
type FitmentAccessError = {
    code: 'FITMENT_SELECTION_TOO_BROAD' | 'FITMENT_UNAVAILABLE';
};
type Decisions = Array<FitmentDecision & {
    sku: string;
}>;
export function makeFitmentAccess(repository: FitmentRepository) {
    return async (ids: string[], products: FitmentProduct[]): Promise<Result<Decisions, FitmentAccessError>> => {
        if (!ids.length)
            return { ok: true, value: products.map(product => ({ sku: product.sku, status: 'not-listed', matchedApplicationIds: [], conditions: [] })) };
        if (ids.length > 500)
            return { ok: false, error: { code: 'FITMENT_SELECTION_TOO_BROAD' } };
        try {
            const [rows, wipers] = await Promise.all([
                products.some(product => product.category !== 'wipers') ? repository.products(ids) : Promise.resolve([]),
                products.some(product => product.category === 'wipers') ? repository.wipers(ids) : Promise.resolve([]),
            ]);
            const decisions = products.map(product => {
                if (product.category === 'wipers')
                    return { sku: product.sku, ...wiperDecision(ids, product, wipers) };
                const matchedApplicationIds = productMatchedMembers(ids, product, rows);
                return { sku: product.sku, status: coverageStatus(ids, matchedApplicationIds), matchedApplicationIds, conditions: [],
                    ...(product.category === 'bulbs' ? { matchedPositions: productFitmentPositions(ids, product, rows) } : {}) };
            });
            return { ok: true, value: decisions };
        }
        catch {
            return { ok: false, error: { code: 'FITMENT_UNAVAILABLE' } };
        }
    };
}
