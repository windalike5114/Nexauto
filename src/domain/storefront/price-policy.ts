export const frontWiperReferencePrice = 89;
export function wiperReferencePrice(sku:string) { return /^WPFP00[1-9]\d$/.test(sku)?45:frontWiperReferencePrice; }
