import type {VehicleRepository} from '../../domain/vehicle';
import type {FitmentRepository} from '../../domain/fitment';
import {buildWiperFitmentVariantResolution,compareFitments} from './presentation';
import type {WiperFitmentResult,WiperFitmentModelGroup,WiperFitmentApplicationKind} from './presentation';
type Selection={applicationId:string;applicationKind:WiperFitmentApplicationKind};
type Dependencies={vehicles:VehicleRepository;wipers:Pick<FitmentRepository,'wipers'>};
type Loaded={group:WiperFitmentModelGroup|null;results:WiperFitmentResult[]};
export function makeWiperFitmentQueries(deps:Dependencies){
  return {
    listWiperFitmentMakes:()=>deps.vehicles.makes(),
    listWiperFitmentModels:(makeId:string)=>deps.vehicles.models(makeId),
    listWiperFitmentYears:(makeId:string,modelId:string)=>deps.vehicles.years(makeId,modelId),
    listWiperFitmentVariants:async(makeId:string,modelId:string,year:number)=>{
      const loaded=await load(deps,makeId,modelId,year);
      return loaded.group?buildWiperFitmentVariantResolution(loaded.results,loaded.group.name):
        {variants:[],automaticVariant:null,requiresSelection:false};
    },
    findWiperLengthFitments:async(makeId:string,modelId:string,year:number,selection?:Selection)=>
      (await load(deps,makeId,modelId,year,selection)).results,
  };
}
async function load(deps:Dependencies,makeId:string,modelId:string,year:number,selection?:Selection):Promise<Loaded>{
  const [makes,models]=await Promise.all([deps.vehicles.makes(),deps.vehicles.models(makeId)]);
  const make=makes.find(row=>row.id===makeId),model=models.find(row=>row.modelIds.includes(modelId));
  if(!make||!model)return {group:null,results:[]};
  const applications=await deps.vehicles.applications({makeId,modelId,year});
  const fits=await deps.wipers.wipers(applications.map(row=>row.id));
  const results=fits.flatMap((fit):WiperFitmentResult[]=>{
    const application=applications.find(row=>row.id===fit.applicationId);
    if(!application)return [];
    return [{...fit,applicationKind:'canonical',make:make.name,model:model.name,
      generationName:application.seriesName||null,chassisCodes:application.seriesName?[application.seriesName]:[],
      variantName:application.variantName||null,bodyStyle:application.bodyStyle||null,
      startRaw:String(year),endRaw:String(year),startYear:year,endYear:year}];
  }).filter(row=>!selection||row.applicationId===selection.applicationId&&row.applicationKind===selection.applicationKind)
    .sort((left,right)=>compareFitments(left,right,model.name));
  return {group:model,results};
}
