const key=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const sorted=years=>[...new Set(years)].sort((a,b)=>a-b);
const equalYears=(a,b)=>JSON.stringify(sorted(a))===JSON.stringify(sorted(b));

export function correctedPairedFamily(row) {
  if(row.make==='CITROEN'&&row.model==='C4') {
    if(row.body==='MPV'&&['DA','DE','UA'].includes(key(row.series)))return 'C4 GRAND PICASSO';
    if(row.body==='MPV'&&key(row.series)==='UD')return 'C4 PICASSO';
    if(row.body==='SUV'&&!row.series&&/\b4B11\b/.test(row.engine))return 'C4 AIRCROSS';
  }
  if(row.make==='MERCEDES-BENZ'&&row.model==='SL'&&row.body==='Convertible'
    &&['170435','170445','170447'].includes(key(row.series)))return 'SLK';
  return null;
}

function sameIdentity(source,target) {
  return source.make===target.make&&key(source.series)===key(target.series)&&source.body===target.body
    &&source.variantId===target.variantId&&source.powertrainId===target.powertrainId&&target.status==='active';
}

export function planPairedOwnership(sources,targets) {
  if(new Set(sources.map(row=>row.id)).size!==sources.length)throw new Error('Repeated source application');
  const plan=sources.map(source=>{
    const family=correctedPairedFamily(source);
    if(!family||source.status!=='active'||!source.years.length)throw new Error('Unsupported source identity');
    const peers=targets.filter(target=>target.model===family&&sameIdentity(source,target)
      &&source.years.every(year=>target.years.includes(year)));
    const exact=peers.filter(target=>equalYears(source.years,target.years));
    const eligible=exact.length?exact:peers;
    if(eligible.length!==1)throw new Error('Missing or ambiguous canonical identity');
    return {sourceId:source.id,targetId:eligible[0].id,family,years:sorted(source.years),
      mode:exact.length?'merge':'partition'};
  });
  for(const [targetId,segments] of Object.entries(Object.groupBy(plan.filter(row=>row.mode==='partition'),row=>row.targetId))) {
    const target=targets.find(row=>row.id===targetId);
    const years=segments.flatMap(row=>row.years);
    if(years.length!==new Set(years).size||!equalYears(years,target.years))throw new Error('Partition must preserve exact disjoint year coverage');
  }
  return plan;
}
