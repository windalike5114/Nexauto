export function hasProjectSessionCookie(header: string | null, projectUrl: string) {
  if (!header) return false;
  let project: string;
  try {
    project = new URL(projectUrl).hostname.split('.')[0] ?? '';
  } catch {
    return false;
  }
  if (!project) return false;
  // Match the installed Supabase SDK's per-project storage key and SSR chunks.
  const name = `sb-${project}-auth-token`;
  return header.split(';').some(field => {
    const key = field.trim().split('=')[0] ?? '';
    return key === name || key.startsWith(name) && /^\.\d+$/.test(key.slice(name.length));
  });
}
