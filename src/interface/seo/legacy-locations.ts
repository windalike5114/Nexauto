export type LocationQuery=Record<string,string|string[]|undefined>;

function queryString(params:LocationQuery){
  const query=new URLSearchParams();
  for(const [key,value] of Object.entries(params)){
    if(key==='show')continue;
    if(Array.isArray(value))value.forEach(entry=>query.append(key,entry));
    else if(typeof value==='string'&&value)query.set(key,value);
  }
  return query.size?`?${query}`:'';
}

export function legacyCatalogueLocation(params:LocationQuery){
  return `/shop${queryString(params)}`;
}

export function obsoleteCatalogueLocation(params:LocationQuery){
  return params.show===undefined?null:legacyCatalogueLocation(params);
}

export function alternateProductLocation(requested:string,canonical:string,params:LocationQuery){
  return requested===canonical?null:`/wipers/${encodeURIComponent(canonical)}${queryString(params)}`;
}
