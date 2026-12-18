import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';

const root=process.cwd(),domain='src/domain/account',validation='src/interface/account-validation';
fs.mkdirSync(domain,{recursive:true});fs.mkdirSync(validation,{recursive:true});
const copies=new Map([
  ['customer-address.types.ts','address.ts'],['customer-address.errors.ts','address-errors.ts'],
  ['customer-vehicle.types.ts','vehicle.ts'],['customer-vehicle.errors.ts','vehicle-errors.ts'],
  ['order-claim.types.ts','order-claim.ts'],['order-claim.errors.ts','order-claim-errors.ts'],['order-claim.schema.ts','claim-policy.ts'],
]);
for(const [old,name]of copies)fs.copyFileSync('lib/domain/account/'+old,domain+'/'+name,fs.constants.COPYFILE_EXCL);
const address=fs.readFileSync('lib/domain/account/customer-address.schema.ts','utf8');
const source=ts.createSourceFile('address.ts',address,ts.ScriptTarget.Latest,true);
const fingerprint=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='addressFingerprint');
if(!fingerprint)throw Error('Missing address policy');
fs.writeFileSync(domain+'/address-policy.ts',"import type { CustomerAddressInput } from './inputs';\n"+fingerprint.getText(source)+'\n');
let addressValidation=address.slice(0,fingerprint.getStart(source))+address.slice(fingerprint.end);
addressValidation=addressValidation.replace('.refine((value) => value === "NZ", "Only New Zealand addresses are supported.")','.refine((value) => value === "NZ", "Only New Zealand addresses are supported.").pipe(z.literal("NZ"))');
fs.writeFileSync(validation+'/addresses.ts',addressValidation);
fs.copyFileSync('lib/domain/account/customer-vehicle.schema.ts',validation+'/vehicles.ts',fs.constants.COPYFILE_EXCL);
fs.writeFileSync(validation+'/index.ts',"export { CustomerAddressInputSchema,CustomerAddressPatchSchema,LegacyCustomerAddressSchema,LegacyCustomerAddressImportSchema,normalizeLegacyAddress } from './addresses';\nexport { CustomerVehicleInputSchema,CustomerVehiclePatchSchema,parseCustomerVehicleInput,parseCustomerVehiclePatch } from './vehicles';\n");
fs.writeFileSync(domain+'/inputs.ts',`export type CustomerAddressInput = {label:string;recipientName:string;company:string|null;phone:string|null;line1:string;line2:string|null;suburb:string|null;city:string;region:string|null;postcode:string;country:'NZ';isDefaultShipping:boolean};
export type CustomerAddressPatch = Partial<CustomerAddressInput>;
export type CustomerVehicleInput = {applicationId:string;applicationKind:'legacy'|'canonical';year:number;label:string|null;source:string;isDefault:boolean};
export type CustomerVehiclePatch = {label:string|null};
`);
fs.writeFileSync(domain+'/repositories.ts',`import type {CustomerAddressInput,CustomerAddressPatch,CustomerVehicleInput,CustomerVehiclePatch} from './inputs';
import type {CustomerAddress,CustomerAddressImportResult,CustomerAddressMutationContext} from './address';
import type {CustomerVehicle,CustomerVehicleMutationContext,DeleteCustomerVehicleResult} from './vehicle';
import type {OrderClaimContext,OrderClaimResult} from './order-claim';
export interface CustomerAddressRepository {
  list(context:CustomerAddressMutationContext):Promise<CustomerAddress[]>;
  create(context:CustomerAddressMutationContext,input:CustomerAddressInput):Promise<CustomerAddress>;
  update(context:CustomerAddressMutationContext,id:string,input:CustomerAddressPatch):Promise<CustomerAddress>;
  delete(context:CustomerAddressMutationContext,id:string):Promise<{deletedAddressId:string;replacementDefaultAddressId:string|null}>;
  setDefault(context:CustomerAddressMutationContext,id:string):Promise<CustomerAddress>;
  importLegacy(context:CustomerAddressMutationContext,inputs:CustomerAddressInput[]):Promise<CustomerAddressImportResult>;
}
export interface CustomerVehicleRepository {
  save(context:CustomerVehicleMutationContext,input:CustomerVehicleInput):Promise<CustomerVehicle>;
  update(context:CustomerVehicleMutationContext,id:string,input:CustomerVehiclePatch):Promise<CustomerVehicle>;
  delete(context:CustomerVehicleMutationContext,id:string):Promise<DeleteCustomerVehicleResult>;
  setDefault(context:CustomerVehicleMutationContext,id:string):Promise<CustomerVehicle>;
}
export interface CustomerOrderClaimRepository {claimVerifiedEmailOrders(context:OrderClaimContext):Promise<OrderClaimResult>}
`);
fs.writeFileSync(domain+'/index.ts',`export type {CustomerAddress,CustomerAddressMutationContext,CustomerAddressImportResult} from './address';
export {CustomerAddressError} from './address-errors';
export type {CustomerVehicle,CustomerVehicleMutationContext,DeleteCustomerVehicleResult} from './vehicle';
export {CustomerVehicleError} from './vehicle-errors';
export type {CustomerVehicleErrorCode} from './vehicle-errors';
export type {OrderClaimContext,OrderClaimResult,OrderOwnershipSource} from './order-claim';
export {OrderClaimError,isOrderClaimError} from './order-claim-errors';
export type {OrderClaimErrorCode} from './order-claim-errors';
export {normalizeClaimEmail,isUsableClaimEmail} from './claim-policy';
export {addressFingerprint} from './address-policy';
export type {CustomerAddressInput,CustomerAddressPatch,CustomerVehicleInput,CustomerVehiclePatch} from './inputs';
export type {CustomerAddressRepository,CustomerVehicleRepository,CustomerOrderClaimRepository} from './repositories';
`);

const configuration=ts.readConfigFile('tsconfig.json',ts.sys.readFile),options=ts.parseJsonConfigFileContent(configuration.config,ts.sys,root).options;
const files=[...productionFiles(root),...fs.readdirSync('tests').filter(file=>/\.(ts|mjs)$/.test(file)).map(file=>'tests/'+file)];
const ports=new Set(['CustomerAddressRepository','CustomerVehicleRepository','CustomerOrderClaimRepository']);
const validators=new Set(['CustomerAddressInputSchema','CustomerAddressPatchSchema','LegacyCustomerAddressSchema','LegacyCustomerAddressImportSchema','normalizeLegacyAddress','CustomerVehicleInputSchema','CustomerVehiclePatchSchema','parseCustomerVehicleInput','parseCustomerVehiclePatch']);
let changed=0;
for(const file of files){
  if(file.startsWith('lib/domain/account/'))continue;
  const text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
  for(const statement of source.statements){
    if(!(ts.isImportDeclaration(statement)||ts.isExportDeclaration(statement))||!statement.moduleSpecifier||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    const resolved=ts.resolveModuleName(statement.moduleSpecifier.text,path.resolve(file),options,ts.sys).resolvedModule;
    if(!resolved)continue;
    const target=path.relative(root,resolved.resolvedFileName).replaceAll('\\','/');
    const isDomain=target.startsWith('lib/domain/account/'),isAccount=target.startsWith('lib/application/account/');
    if(!isDomain&&!isAccount)continue;
    const bindings=ts.isImportDeclaration(statement)?statement.importClause?.namedBindings:statement.exportClause;
    if(!bindings||(!ts.isNamedImports(bindings)&&!ts.isNamedExports(bindings)))throw Error('Unsupported account import '+file);
    const groups=new Map();let affected=false;
    for(const binding of bindings.elements){
      const name=binding.propertyName?.text??binding.name.text;
      let to=statement.moduleSpecifier.text;
      if(isDomain||ports.has(name)){to=validators.has(name)?'@/src/interface/account-validation':'@/src/domain/account';affected=true;}
      if(ts.isExportDeclaration(statement)&&file==='lib/application/account/index.ts'&&ports.has(name))continue;
      const values=groups.get(to)??[];values.push(binding.getText(source));groups.set(to,values);
    }
    if(!affected)continue;
    const isImport=ts.isImportDeclaration(statement),typeOnly=isImport?statement.importClause.isTypeOnly:statement.isTypeOnly;
    const replacement=[...groups].map(([to,values])=>`${isImport?'import':'export'} ${typeOnly?'type ':''}{ ${values.join(', ')} } from '${to}';`).join('\n');
    edits.push({start:statement.getStart(source),end:statement.end,text:replacement});
  }
  if(!edits.length)continue;
  let next=text;for(const edit of edits.reverse())next=next.slice(0,edit.start)+edit.text+next.slice(edit.end);
  const backup=path.join('outputs/architecture-strict-20261028/account-contract-backup',file);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,text);fs.writeFileSync(file,next);changed++;
}
console.log(JSON.stringify({accountContractConsumers:changed,legacyFilesRetainedUntilVerification:true}));
