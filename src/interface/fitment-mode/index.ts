// Next.js embeds this public build setting in both the browser and server bundles.
export function usesCloudflareFitmentProtection() {
  return process.env.NEXT_PUBLIC_FITMENT_PROTECTION === 'cloudflare';
}
