import {findWiperLengthFitments,readWiperProductMatches} from '@/src/infrastructure/di/wiper-fitment';
import {fitmentJson, hasOnlySearchParams, parseFitmentId, parseVehicleYear} from '@/src/interface/fitment';
import {guardFitmentApiRequest} from '@/src/infrastructure/di/quota';
import {
  toPublicWiperFitmentResult
} from "@/src/interface/wiper-fitment";

export async function GET(request: Request) {
  const guard = await guardFitmentApiRequest(request);
  if (guard.response) return guard.response;

  const parsed=parseQuery(new URL(request.url).searchParams);
  if('error' in parsed)return fitmentJson({error:parsed.error},guard,{status:400});
  const {makeId,modelId,year,selection}=parsed;
  try {
    const allFitments=await findWiperLengthFitments(makeId,modelId,year,selection);
    const enrichedFitments=await enrichFitments(allFitments);

    return fitmentJson({ fitments: enrichedFitments }, guard);
  } catch {
    return fitmentJson({ error: "Could not load wiper fitment." }, guard, { status: 500 });
  }
}

function parseQuery(searchParams:URLSearchParams){

  const makeId = parseFitmentId(searchParams.get("makeId"));
  const modelId = parseFitmentId(searchParams.get("modelId"));
  const year = parseVehicleYear(searchParams.get("year"));
  const rawApplicationId = searchParams.get("applicationId");
  const applicationId = rawApplicationId ? parseFitmentId(rawApplicationId) : null;
  const applicationKind = searchParams.get("applicationKind");

  if (
    !makeId ||
    !modelId ||
    !year ||
    !hasOnlySearchParams(searchParams, ["makeId", "modelId", "year", "applicationId", "applicationKind"])
  ) {
    return {error:"Valid makeId, modelId, and year values are required."};
  }

  const hasSelection = rawApplicationId !== null || applicationKind !== null;
  const hasValidSelection = applicationId && applicationKind === "canonical";
  if (hasSelection && !hasValidSelection) {
    return {error:"A canonical applicationId and applicationKind are required."};
  }
    const selection:Parameters<typeof findWiperLengthFitments>[3] = hasValidSelection
      ? { applicationId, applicationKind: 'canonical' }
      : undefined;
  return {makeId,modelId,year,selection};
}

async function enrichFitments(allFitments:Awaited<ReturnType<typeof findWiperLengthFitments>>){
  const evidence=allFitments.map(row=>({...row,configurationId:row.configurationId??'',frontConnector:row.frontConnector??null,rearConnector:row.rearConnector??null}));
  const matches=await readWiperProductMatches(evidence);
  if(!matches.ok)throw new Error(matches.error.code);
  return matches.value.map((match,index)=>{
    const fitment=allFitments[index];
    if(!fitment)throw new Error('Wiper result identity missing');
    return {...toPublicWiperFitmentResult(fitment),status:match.decision.status,condition:match.decision.conditions.join(' '),
      frontPair:match.front?.setType==='front_single'?null:match.front,
      frontSingle:match.front?.setType==='front_single'?match.front:null,rearAddon:match.rear};
  });
}
