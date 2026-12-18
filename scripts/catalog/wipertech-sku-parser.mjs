const POSITION_NAMES = {
  D: 'driver',
  P: 'passenger',
  C: 'center',
  R1: 'rear',
  R2: 'rear2',
};

export function parseWiperTechBladeSku(value) {
  if (typeof value !== 'string') return { ok: false, reason: 'invalid_sku_type' };
  const match = value.match(/^([A-Z][A-Z0-9]*)-(\d{1,2})(L?)_(D|P|C|R1|R2)$/);
  if (!match) return { ok: false, reason: 'unrecognized_blade_sku' };
  const lengthIn = Number(match[2]);
  if (lengthIn < 5 || lengthIn > 40) return { ok: false, reason: 'invalid_source_length' };
  return {
    ok: true,
    value: {
      rawSku: value,
      adapter: match[1],
      lengthIn,
      suffix: match[3],
      position: POSITION_NAMES[match[4]],
    },
  };
}

export function parseWiperTechKitSku(value) {
  if (typeof value !== 'string' || !value) return { ok: false, reason: 'invalid_kit_sku' };
  const blades = [];
  const positions = new Set();
  for (const sku of value.split('__')) {
    const result = parseWiperTechBladeSku(sku);
    if (!result.ok) return { ...result, rawKitSku: value, rawBladeSku: sku };
    if (positions.has(result.value.position)) return { ok: false, reason: 'duplicate_blade_position' };
    blades.push(result.value);
    positions.add(result.value.position);
  }
  if (positions.has('center') && (positions.has('driver') || positions.has('passenger'))) {
    return { ok: false, reason: 'conflicting_front_structure' };
  }
  return { ok: true, value: { rawSku: value, blades } };
}
