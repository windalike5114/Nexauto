import fs from 'node:fs';
import ts from 'typescript';

const variants=[{file:'account-address.repository.ts',output:'addresses.ts',old:'createSupabaseAccountAddressRepository',name:'makeAccountAddressRepository',row:'AddressRow',mapper:'mapAddress',repo:'CustomerAddressRepository',
  helpers:{list:['listAddresses','context:CustomerAddressMutationContext'],create:['createAddress','context:CustomerAddressMutationContext,input:CustomerAddressInput'],
    update:['updateAddress','context:CustomerAddressMutationContext,addressId:string,input:CustomerAddressPatch'],delete:['deleteAddress','context:CustomerAddressMutationContext,addressId:string'],
    setDefault:['setDefaultAddress','context:CustomerAddressMutationContext,addressId:string'],importLegacy:['importAddresses','context:CustomerAddressMutationContext,inputs:CustomerAddressInput[]']}},
  {file:'account-vehicle.repository.ts',output:'vehicles.ts',old:'createSupabaseAccountVehicleRepository',name:'makeAccountVehicleRepository',row:'VehicleRow',mapper:'mapVehicle',repo:'CustomerVehicleRepository',
    helpers:{save:['saveVehicle','context:CustomerVehicleMutationContext,input:CustomerVehicleInput'],update:['updateVehicle','context:CustomerVehicleMutationContext,vehicleId:string,input:CustomerVehiclePatch'],
      delete:['deleteVehicle','context:CustomerVehicleMutationContext,vehicleId:string'],setDefault:['setDefaultVehicle','context:CustomerVehicleMutationContext,vehicleId:string']}}];
for(const variant of variants){
  const file='lib/infrastructure/supabase/'+variant.file,text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
  const factory=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===variant.old);
  const returned=factory.body.statements.find(ts.isReturnStatement)?.expression;
  if(!returned||!ts.isObjectLiteralExpression(returned))throw Error('Unexpected account repository structure');
  const methods=[],bindings=[];
  for(const method of returned.properties){
    if(!ts.isMethodDeclaration(method))throw Error('Unsupported repository member');
    const key=method.name.getText(source),[helper,parameters]=variant.helpers[key];
    let body=method.body.getText(source).replaceAll('getAdmin()','database()').replaceAll('rpcCreateAddress(','rpcCreateAddress(database, ');
    body=body.replace(/this\.(\w+)\(/g,(_match,name)=>variant.helpers[name][0]+'(database, ');
    body=body.replaceAll('data as '+variant.row,'data');
    body=body.replace('((data ?? []) as AddressRow[]).map(mapAddress)','parseAddressRows(data ?? [])');
    body=body.replace('const row = Array.isArray(data) ? data[0] : data;','const row = '+(variant.row==='AddressRow'?'parseAddressDeletion':'parseVehicleDeletion')+'(data);');
    methods.push(`async function ${helper}(database:()=>SupabaseClient,${parameters}) ${body}`);
    const args=method.parameters.map(parameter=>parameter.name.getText(source));
    bindings.push(`${key}:(${args.join(',')})=>${helper}(database,${args.join(',')})`);
  }
  const retained=source.statements.filter(node=>node!==factory&&!(ts.isTypeAliasDeclaration(node)&&node.name.text===variant.row)
    &&!(ts.isFunctionDeclaration(node)&&[variant.mapper,'getAdmin'].includes(node.name?.text))
    &&!(ts.isImportDeclaration(node)&&node.moduleSpecifier.text==='@/lib/supabase'));
  let rest=retained.map(node=>node.getText(source)).join('\n');
  rest=rest.replaceAll('getAdmin()','database()').replaceAll('data as '+variant.row,'data')
    .replace('async function rpcCreateAddress(','async function rpcCreateAddress(database:()=>SupabaseClient,')
    .replace('"@/lib/domain/shared"',"'../../domain/identity'");
  const codecs=variant.row==='AddressRow'?'mapAddress,parseAddressRows,parseAddressDeletion':'mapVehicle,parseVehicleDeletion';
  const extra=variant.row==='VehicleRow'?"import type {CustomerVehicleMutationContext,CustomerVehicleInput,CustomerVehiclePatch} from '../../domain/account';\n":'';
  const result="import type {SupabaseClient} from '@supabase/supabase-js';\nimport {"+codecs+"} from './"+(variant.row==='AddressRow'?'address-rows':'vehicle-rows')+"';\n"+extra+rest+'\n'
    +`export function ${variant.name}(database:()=>SupabaseClient):${variant.repo}{return {${bindings.join(',\n')}};}\n`+methods.join('\n')+'\n';
  fs.writeFileSync('src/infrastructure/account/'+variant.output,result);
}
const claim='lib/infrastructure/supabase/account-order.repository.ts',text=fs.readFileSync(claim,'utf8');
const source=ts.createSourceFile(claim,text,ts.ScriptTarget.Latest,true);
const error=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='repositoryError').getText(source);
fs.writeFileSync('src/infrastructure/account/claims.ts',`import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {OrderClaimError,normalizeClaimEmail,type CustomerOrderClaimRepository} from '../../domain/account';
const row=z.object({claimed_count:z.coerce.number().int().nonnegative(),already_owned_count:z.coerce.number().int().nonnegative(),conflict_count:z.coerce.number().int().nonnegative(),skipped_count:z.coerce.number().int().nonnegative(),claimed_order_ids:z.array(z.string().uuid()).nullable()});
export function makeAccountOrderClaimRepository(database:()=>SupabaseClient):CustomerOrderClaimRepository{
  return {async claimVerifiedEmailOrders(context){
    const {data,error}=await database().rpc('claim_customer_orders_for_verified_user',{p_auth_user_id:context.authUserId,p_verified_email:normalizeClaimEmail(context.verifiedEmail)});
    if(error)throw repositoryError(error);
    const value=row.parse(Array.isArray(data)?data[0]:data);
    return {claimedCount:value.claimed_count,alreadyOwnedCount:value.already_owned_count,conflictCount:value.conflict_count,skippedCount:value.skipped_count,claimedOrderIds:value.claimed_order_ids??[]};
  }};
}
${error}\n`);
console.log(JSON.stringify({injectedAccountRepositories:3,legacyFilesRetainedUntilVerification:true}));
