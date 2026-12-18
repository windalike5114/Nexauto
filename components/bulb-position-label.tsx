export function BulbPositionLabel({ positions, className = '' }: { positions: string[]; className?: string }) {
  if (!positions.length) return null;
  return <p className={`inline-flex w-fit max-w-full self-start rounded border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-semibold leading-4 text-sky-800 ${className}`}>
    {positions.join(' · ')}
  </p>;
}
