import fs from 'node:fs';
import ts from 'typescript';
const file='lib/queries/admin.ts',text=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
const functions=source.statements.filter(ts.isFunctionDeclaration);
const types=source.statements.filter(node=>ts.isTypeAliasDeclaration(node)&&node.modifiers?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword)&&node.name.text!=='AdminCheck');
const typeNames=types.map(node=>node.name.text);
const domain=`import type {CommercialOffer} from '../commerce';
type CommercialState=Pick<CommercialOffer,'purchasable'|'reason'|'maxQuantity'|'inventoryQuantity'>;
${types.map(node=>node.getText(source)).join('\n')}
export interface AdminDashboardRepository {
  orders():Promise<AdminOrder[]>;variants():Promise<AdminVariant[]>;catalogue():Promise<AdminProductsData>;
  content():Promise<AdminProduct[]>;emails():Promise<AdminEmailEvent[]>;customers():Promise<AdminCustomer[]>;enquiries():Promise<AdminEnquiry[]>;
}
export type AdminDashboardError={code:'ADMIN_READ_FORBIDDEN'|'ADMIN_READ_UNAVAILABLE'};
`;
const databaseTypes=source.statements.filter(node=>ts.isTypeAliasDeclaration(node)&&!node.modifiers?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword));
const checkType=source.statements.find(node=>ts.isTypeAliasDeclaration(node)&&node.name.text==='AdminCheck');
const schemas=source.statements.filter(node=>ts.isVariableStatement(node)&&node.getStart()<checkType.getStart());
const databaseFunctions=functions.filter(node=>node.getStart()>=text.indexOf('async function loadAdminOrdersDataInternal')&&!['getAdminOrThrow','getAdminErrorLogDetails'].includes(node.name.text));
let databaseText=[...schemas,...databaseTypes,...databaseFunctions].map(node=>node.getText(source)).join('\n\n');
databaseText=databaseText.replace('commercialPresentation(offer).commercial',`{purchasable:offer.purchasable,reason:offer.reason,maxQuantity:offer.maxQuantity,inventoryQuantity:offer.inventoryQuantity}`)
  .replace('const commercial = await getCommercialOffers((data ?? []).map(row => row.sku).filter(isManagedSku));',`const rows=VariantRowRowsSchema.parse(data??[]);\n  const commercial = await getCommercialOffers(rows.map(row => row.sku).filter(isManagedSku));`)
  .replace('return (VariantRowRowsSchema.parse(data ?? [])).map','return rows.map');
const parsed=ts.createSourceFile('repository.ts',databaseText,ts.ScriptTarget.Latest,true);
const fn=parsed.statements.filter(ts.isFunctionDeclaration),affected=new Set();
for(let changed=true;changed;){
  changed=false;
  for(const node of fn){
    if(affected.has(node.name.text))continue;
    let used=false;
    function visit(child){if(ts.isCallExpression(child)&&ts.isIdentifier(child.expression)&&
      (['getAdminOrThrow','getCommercialOffers'].includes(child.expression.text)||affected.has(child.expression.text)))used=true;ts.forEachChild(child,visit);}
    visit(node);
    if(used){affected.add(node.name.text);changed=true;}
  }
}
const edits=[];
function inject(node){
  if(ts.isFunctionDeclaration(node)&&affected.has(node.name.text))edits.push({start:node.parameters.pos,end:node.parameters.pos,text:`deps:Dependencies${node.parameters.length?', ':''}`});
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)){
    if(node.expression.text==='getAdminOrThrow')edits.push({start:node.getStart(),end:node.end,text:'deps.database()'});
    else if(node.expression.text==='getCommercialOffers')edits.push({start:node.expression.getStart(),end:node.expression.end,text:'deps.offers'});
    else if(affected.has(node.expression.text))edits.push({start:node.arguments.pos,end:node.arguments.pos,text:`deps${node.arguments.length?', ':''}`});
  }
  ts.forEachChild(node,inject);
}
inject(parsed);
for(const edit of edits.sort((a,b)=>b.start-a.start))databaseText=databaseText.slice(0,edit.start)+edit.text+databaseText.slice(edit.end);
databaseText=databaseText.replace(/const databaseRowSchema1:[\s\S]+?(?=const databaseRowSchema2:)/,'');
const repository=`import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {${typeNames.join(',')},AdminDashboardRepository} from '../../domain/admin-dashboard';
import {isManagedSku,type CommercialOffer} from '../../domain/commerce';
import {getOrderNumberFromSnapshot} from '@/lib/order-number';
type Dependencies={database:()=>SupabaseClient;offers:(skus:string[])=>Promise<CommercialOffer[]>};
${databaseText}
export function makeAdminDashboardRepository(deps:Dependencies):AdminDashboardRepository{
  return {orders:()=>loadAdminOrdersDataInternal(deps),variants:()=>listAdminVariants(deps),catalogue:()=>loadAdminProductsDataInternal(deps),
    content:()=>listAdminProducts(deps),emails:()=>listAdminEmailEvents(deps),customers:()=>listAdminCustomers(deps),enquiries:()=>listAdminEnquiries(deps)};
}
`;
const canonical=functions.filter(node=>['loadAdminOrderListData','loadAdminOrderDetailData','loadAdminCustomerDetailData'].includes(node.name.text))
  .map(node=>node.getText(source).replace('export async function','async function').replace('(searchParams:', '(deps:Dependencies,searchParams:').replace('(orderId:', '(deps:Dependencies,orderId:').replace('(customerProfileId:', '(deps:Dependencies,customerProfileId:')
    .replaceAll('requireCentralAdminAccess()','deps.require()').replaceAll('const { context } = await requireAdminAccess();','const context=await deps.require();')
    .replaceAll('adminOrderRepository','deps.orders').replaceAll('adminOrderDetailRepository','deps.orderDetail').replaceAll('adminCustomerDetailRepository','deps.customerDetail')).join('\n\n');
const controller=`import type {makeReadAdminDashboard} from '../../application/admin-dashboard';
import type {AdminAccessResult,AdminAccessContext,AdminOrderListRepository,AdminOrderDetailRepository,AdminCustomerDetailRepository} from '@/lib/domain/admin';
import {listAdminOrders,getAdminOrderDetail,getAdminCustomerDetail} from '@/lib/application/admin';
import {presentAdminOrderDetail,presentAdminCustomerDetail,presentAdminOrderList,parseAdminOrderListQuery} from '../admin';
import type {AdminOrderListResult,AdminOrderDetail,AdminCustomerDetail} from '../admin';
import {resultValue} from '../result';
${checkType.getText(source)}
type Dependencies={reads:ReturnType<typeof makeReadAdminDashboard>;check:()=>Promise<AdminAccessResult>;require:()=>Promise<AdminAccessContext>;
orders:AdminOrderListRepository;orderDetail:AdminOrderDetailRepository;customerDetail:AdminCustomerDetailRepository};
export function makeAdminDashboardController(deps:Dependencies){
  return {
    async checkAdminAccess():Promise<AdminCheck>{const result=await deps.check();return result.ok?{ok:true,email:result.value.email}:{ok:false,reason:result.error.reason};},
    loadAdminOverviewData:async()=>resultValue(await deps.reads.overview()),loadAdminOrdersData:async()=>resultValue(await deps.reads.orders()),
    loadAdminProductsData:async()=>resultValue(await deps.reads.catalogue()),loadAdminContentData:async()=>resultValue(await deps.reads.content()),
    loadAdminEmailEventsData:async()=>resultValue(await deps.reads.emails()),loadAdminCustomersData:async()=>resultValue(await deps.reads.customers()),
    loadAdminEnquiriesData:async()=>resultValue(await deps.reads.enquiries()),
    loadAdminOrderListData:(params:Record<string,unknown>)=>loadAdminOrderListData(deps,params),
    loadAdminOrderDetailData:(id:string)=>loadAdminOrderDetailData(deps,id),loadAdminCustomerDetailData:(id:string)=>loadAdminCustomerDetailData(deps,id),
  };
}
${canonical}
function getAdminErrorLogDetails(error:unknown){return error instanceof Error?{name:error.name,message:error.message}:{message:'Admin read failed'};}
`;
const outputs=[['src/domain/admin-dashboard/index.ts',domain],['src/infrastructure/admin-dashboard/index.ts',repository],['src/interface/admin-dashboard/index.ts',controller]];
fs.writeFileSync('outputs/architecture-strict-20261028/admin-dashboard-plan.json',JSON.stringify(outputs));
