import type { FitmentProduct, ProductFitment } from './types';
export function coverageStatus(memberIds: string[], matchedIds: string[]): 'fits' | 'conditional' | 'not-listed' {
  const members = [...new Set(memberIds)], matches = new Set(matchedIds);
  if (!members.length || !members.some(id => matches.has(id))) return 'not-listed';
  return members.every(id => matches.has(id)) ? 'fits' : 'conditional';
}
function positions(value: string) {
  return /\bboth\b/i.test(value) ? ['front', 'rear'] : value.toLowerCase().match(/\b(front|rear)\b/g) ?? [];
}
export function matchesFitmentPosition(category: string, required: string[] | undefined, publishedPosition: string) {
  if (category !== 'brakes') return true;
  const wanted = (required ?? []).flatMap(positions), actual = positions(publishedPosition);
  return wanted.length > 0 && wanted.every(position => actual.includes(position));
}
export function productMatchedMembers(ids: string[], product: FitmentProduct, rows: ProductFitment[]) {
  return [...new Set(ids)].filter(id => {
    const evidence = rows.filter(row => row.applicationId === id && row.variantId === product.variantId);
    return evidence.length > 0 && matchesFitmentPosition(product.category, product.positions, evidence.map(row => row.position).join(' '));
  });
}
