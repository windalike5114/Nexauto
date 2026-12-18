const compact = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const parts = value => String(value ?? '').toUpperCase().split(/\s+-\s+|[,;/|]+/)
  .map(part => part.trim().replace(/[^A-Z0-9_]/g, '')).filter(Boolean);
const pattern = value => new RegExp(`^${value.split('_').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[A-Z0-9]*')}$`);

// Shared vehicle identity only; callers still enforce their product-specific rules.
export function strictChassisMatch(code, token) {
  return parts(code).some(left => parts(token).some(right => {
    if (left.replace(/_/g, '').length < 2 || right.replace(/_/g, '').length < 2) return false;
    if (left === right) return true;
    if (left.includes('_') && !right.includes('_')) return pattern(left).test(right);
    if (right.includes('_') && !left.includes('_')) return pattern(right).test(left);
    return false;
  }));
}

export function familyScopedDetailedChassisMatch(code, token) {
  return parts(code).some(rawCode => parts(token).some(rawToken => {
    if (rawCode.includes('_') || rawToken.includes('_')) return false;
    const detailed = compact(rawCode), root = compact(rawToken);
    if (root.length < 2 || detailed.length <= root.length || detailed.length - root.length > 4) return false;
    if (!/[A-Z]/.test(root)) return false;
    return detailed.startsWith(root) || detailed.endsWith(root);
  }));
}

export function sameGenerationChassis(code, token) {
  if (strictChassisMatch(code, token)) return true;
  if (!familyScopedDetailedChassisMatch(code, token)) return false;
  const left = compact(code).match(/\d+/g), right = compact(token).match(/\d+/g);
  // Numeric suffixes can identify another generation, e.g. NCP10 vs NCP100.
  return !left || !right || left.join('|') === right.join('|');
}
