export function normalizeThread(value) {
  return String(value ?? '').toUpperCase().replace(/[×X"″'′\s-]/g, '')
    .replace(/UNF/g, '').replace(/CLEARANCE/g, '');
}

export function parseSourceDimensions(source) {
  const text = source.source_dimensions;
  const number = key => Number(text.match(new RegExp(`(?:^|\\s)${key}:\\s*([\\d.]+)`, 'i'))?.[1]) || null;
  return { height_mm: number('H'), outside_diameter_mm: number('OD'),
    inside_diameter_top_mm: number('IDT') ?? number('ID'),
    inside_diameter_bottom_mm: number('IDB') ?? number('ID'),
    thread_size: text.match(/\bTH:\s*(.*?)(?=\s+[A-Z]+:|$)/i)?.[1] ?? '',
    construction: /spin[ -]?on/i.test(source.title) ? 'spin_on' : /cartridge/i.test(source.title) ? 'cartridge' : '' };
}

export function productDimensions(product) {
  const attributes = product.attributes ?? {};
  const inside = String(attributes.inside_diameter ?? '').split('/').map(Number);
  return { height_mm: Number(attributes.height_mm) || null,
    outside_diameter_mm: Number(attributes.outside_diameter_mm) || null,
    inside_diameter_top_mm: inside[0] || null, inside_diameter_bottom_mm: inside[1] || inside[0] || null,
    thread_size: attributes.thread_size ?? '',
    construction: /spin[ -]?on/i.test(attributes.filter_type ?? '') ? 'spin_on' : /cartridge/i.test(attributes.filter_type ?? '') ? 'cartridge' : '' };
}

export function dimensionConflicts(source, product) {
  const left = parseSourceDimensions(source);
  const right = productDimensions(product);
  const conflicts = [];
  for (const key of ['height_mm', 'outside_diameter_mm', 'inside_diameter_top_mm', 'inside_diameter_bottom_mm']) {
    if (left[key] && right[key] && left[key] !== right[key]) conflicts.push(`${key}:${left[key]}!=${right[key]}`);
  }
  if (left.thread_size && right.thread_size && normalizeThread(left.thread_size) !== normalizeThread(right.thread_size)) conflicts.push('thread_size_conflict');
  if (left.construction && right.construction && left.construction !== right.construction) conflicts.push('construction_conflict');
  return conflicts;
}
