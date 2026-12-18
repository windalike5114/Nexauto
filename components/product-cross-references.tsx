export function ProductCrossReferences({values}:{values:readonly string[]}){
  if(!values.length)return null;
  return <p className="break-words text-sm font-bold text-steel">
    <span className="font-black">Cross-ref:</span> {values.join(' · ')}
  </p>;
}
