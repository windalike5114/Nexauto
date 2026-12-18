import type { ProductAttributes, ProductVariant, SelectedAttributes } from './index';

export function getDefaultSelection(attributes: ProductAttributes): SelectedAttributes {
  return Object.fromEntries(Object.entries(attributes).flatMap(([key, values]) => values[0] === undefined ? [] : [[key, values[0]]]));
}

export function findMatchingVariant(variants: ProductVariant[], selected: SelectedAttributes) {
  return variants.find((variant) =>
    Object.entries(selected).every(([key, value]) => String(variant.attributes[key]) === String(value))
  );
}

