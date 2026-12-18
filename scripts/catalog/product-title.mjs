export function formatInterchangeTitle(sku, title, references) {
  const original = String(title ?? "").trim();
  let description = original.replace(/\s*\(Interchangeable with [^)]*\)\s*$/i, "").trim();
  const prefixes = [sku, references.join("/"), references.join(" / "), ...references];
  for (const prefix of prefixes) {
    const matches = description.toUpperCase() === prefix.toUpperCase()
      || description.toUpperCase().startsWith(`${prefix.toUpperCase()} `);
    if (!matches) continue;
    description = description.slice(prefix.length).trim();
    break;
  }
  if (!description) throw new Error(`Descriptive product title is required for ${sku}.`);
  return `${sku} ${description} (Interchangeable with ${references.join(" / ")})`;
}
