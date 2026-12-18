import { blobMediaAssets } from "@/src/interface/media";
import type { WiperSet } from '@/src/domain/storefront';

const mainWiperProductImage = blobMediaAssets.images.find((asset) => asset.name === "nexautowiper1")?.url ?? "";

export function getWiperSetPreviewImage(wiperSet: Pick<WiperSet, "setType">): string {
  return wiperSet.setType === "front_single" ? "/products/wiper-blade.png" : mainWiperProductImage;
}
