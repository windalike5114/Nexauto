export function CatalogueAvailabilityLabel({outOfStock,reserveSpace}:{outOfStock:boolean;reserveSpace:boolean}){
  if(!outOfStock&&!reserveSpace)return null;
  return <div className="mb-1.5 h-4" aria-hidden={!outOfStock?true:undefined}>
    {outOfStock?<p className="text-xs font-black leading-4 text-steel">Out of stock</p>:null}
  </div>;
}
