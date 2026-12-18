import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { WiperReader } from '../../domain/storefront-read';
import { buildWiperFrontPairSku, buildWiperFrontSingleSku, isApprovedFrontPair, isApprovedWiperSet, parseWiperFrontPairSku, parseWiperFrontSingleSku, APPROVED_REAR_WIPER_LENGTHS } from '../../domain/storefront-read';
import type { InventoryRepository } from '../../domain/inventory';
import type { WiperRearAddon, WiperSet } from '../../domain/storefront';
import { campaignPrice, campaignState } from '../../domain/campaign';
import { wiperPairPricing } from '@/lib/domain/pricing';
type Dependencies = {
    database: () => SupabaseClient;
    inventory: Pick<InventoryRepository, 'availability'>;
};
const numeric = z.union([z.string(), z.number()]);
const setRow = z.object({ id: z.string(), sku: z.string(), slug: z.string(), name: z.string(),
    set_type: z.enum(['front_pair', 'front_rear_set', 'front_single']), driver_length_in: numeric,
    passenger_length_in: numeric.nullable(), rear_length_in: numeric.nullable(), price: numeric, compare_at_price: numeric.nullable(),
    active: z.boolean(), visibility_status: z.enum(['internal', 'public', 'archived']),
    content_status: z.enum(['review', 'generated', 'approved', 'rejected']),
    commerce_status: z.enum(['catalog_only', 'enquiry', 'active', 'unavailable', 'discontinued']), checkout_enabled: z.boolean() });
const rearRow = z.object({ id: z.string(), slug: z.string(), name: z.string(), rear_length_in: numeric, price: numeric, active: z.boolean() });
const setColumns = 'id,sku,slug,name,set_type,driver_length_in,passenger_length_in,rear_length_in,price,compare_at_price,active,visibility_status,content_status,commerce_status,checkout_enabled';
function setQuery(deps: Dependencies) {
    return deps.database().from('wiper_sets').select(setColumns).eq('active', true).eq('visibility_status', 'public');
}
function rearQuery(deps: Dependencies) {
    return deps.database().from('wiper_rear_addons').select('id,slug,name,rear_length_in,price,active')
        .eq('active', true).eq('visibility_status', 'public').eq('content_status', 'approved').eq('commerce_status', 'active').eq('checkout_enabled', true);
}
function mapSet(row: z.infer<typeof setRow>): WiperSet {
    const driverLengthIn = Number(row.driver_length_in);
    const passengerLengthIn = row.passenger_length_in === null ? null : Number(row.passenger_length_in);
    const sku = row.set_type === 'front_single' ? row.sku
        : passengerLengthIn === null ? '' : buildWiperFrontPairSku(driverLengthIn, passengerLengthIn);
    return { id: row.id, sku, slug: row.slug, name: row.name, setType: row.set_type, driverLengthIn, passengerLengthIn,
        rearLengthIn: row.rear_length_in === null ? null : Number(row.rear_length_in), price: Number(row.price),
        compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price), active: row.active,
        commerceStatus: row.commerce_status, checkoutEnabled: row.checkout_enabled,
        purchasable: row.active && row.visibility_status === 'public' && row.content_status === 'approved' && row.commerce_status === 'active' && row.checkout_enabled };
}
async function setInventory(deps: Dependencies, sets: WiperSet[]) {
    if (!sets.length)
        return sets;
    const available = await deps.inventory.availability(sets.map(set => set.sku));
    return sets.map(set => ({ ...set, ...(campaignState().active ? campaignPrice({ ...set, frontPair: set.setType === 'front_pair',
            compareAtPrice: set.compareAtPrice ?? (set.setType === 'front_single' ? 45 : wiperPairPricing.compareAtPrice) }) : {}),
        inventoryQuantity: available[set.sku] ?? 0, purchasable: set.purchasable && (available[set.sku] ?? 0) > 0 }));
}
async function readSets(deps: Dependencies, query: ReturnType<typeof setQuery>) {
    const { data, error } = await query;
    if (error)
        throw error;
    return setInventory(deps, setRow.array().parse(data).map(mapSet).filter(isApprovedWiperSet));
}
async function oneSet(deps: Dependencies, query: ReturnType<typeof setQuery>) {
    const { data, error } = await query.maybeSingle();
    if (error)
        throw error;
    if (data === null)
        return null;
    const set = mapSet(setRow.parse(data));
    if (!isApprovedWiperSet(set))
        return null;
    return (await setInventory(deps, [set]))[0] ?? null;
}
async function byLengths(deps: Dependencies, driver: number, passenger: number) {
    if (!isApprovedFrontPair(driver, passenger))
        return null;
    return oneSet(deps, setQuery(deps).eq('set_type', 'front_pair')
        .eq('driver_length_in', Math.max(driver, passenger)).eq('passenger_length_in', Math.min(driver, passenger)));
}
async function bySku(deps: Dependencies, sku: string) {
    const single = parseWiperFrontSingleSku(sku);
    if (single !== null)
        return oneSet(deps, setQuery(deps).eq('set_type', 'front_single').eq('sku', buildWiperFrontSingleSku(single)));
    const pair = parseWiperFrontPairSku(sku);
    return pair ? byLengths(deps, pair.longLength, pair.shortLength) : null;
}
async function readRears(deps: Dependencies, query: ReturnType<typeof rearQuery>): Promise<WiperRearAddon[]> {
    const { data, error } = await query;
    if (error)
        throw error;
    const rows = rearRow.array().parse(data).filter(row => APPROVED_REAR_WIPER_LENGTHS.has(Number(row.rear_length_in)));
    if (!rows.length)
        return [];
    const available = await deps.inventory.availability(rows.map(row => 'WPR' + Number(row.rear_length_in)));
    return rows.map(row => ({ id: row.id, slug: row.slug, name: row.name, rearLengthIn: Number(row.rear_length_in), active: row.active,
        ...campaignPrice({ price: Number(row.price), sku: 'WPR' + Number(row.rear_length_in) }), inventoryQuantity: available['WPR' + Number(row.rear_length_in)] ?? 0 }));
}
async function rearByLength(deps: Dependencies, length: number | null) {
    if (length === null || !APPROVED_REAR_WIPER_LENGTHS.has(length))
        return null;
    return (await readRears(deps, rearQuery(deps).eq('rear_length_in', length).limit(1)))[0] ?? null;
}
async function rearById(deps: Dependencies, id: string | null | undefined) {
    return id ? (await readRears(deps, rearQuery(deps).eq('id', id).limit(1)))[0] ?? null : null;
}
export function makeWiperReader(deps: Dependencies): WiperReader {
    return { getWiperSetByLengths: (driver, passenger) => byLengths(deps, driver, passenger), getWiperSetBySku: sku => bySku(deps, sku),
        getWiperSetsByIds: ids => ids.length ? readSets(deps, setQuery(deps).in('id', ids).eq("content_status", "approved").eq("commerce_status", "active").eq("checkout_enabled", true)) : Promise.resolve([]),
        getWiperRearAddonByLength: length => rearByLength(deps, length), getWiperRearAddonById: id => rearById(deps, id),
        getWiperRearAddonsByIds: ids => ids.length ? readRears(deps, rearQuery(deps).in('id', ids)) : Promise.resolve([]),
        listWiperSets: () => readSets(deps, setQuery(deps).order('driver_length_in').order('passenger_length_in')) };
}
