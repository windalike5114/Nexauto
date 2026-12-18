export function fitmentMessage(status: string, selected: boolean, current: boolean) {
  if (!selected) return 'Check vehicle fitment';
  if (!current) return 'Checking compatibility…';
  if (status === 'fits') return 'Fits your selected vehicle';
  if (status === 'conditional') return 'Check configuration before purchase';
  if (status === 'unavailable') return 'Compatibility could not be checked. Please try again.';
  return 'No confirmed fitment listed for this vehicle';
}
