import fs from 'node:fs';
import ts from 'typescript';
const variants=[
 ['admin-order.repository.ts','createAdminOrderRepository'],['admin-order-detail.repository.ts','createAdminOrderDetailRepository'],
 ['admin-customer-detail.repository.ts','createAdminCustomerDetailRepository'],['stripe-webhook-event.repository.ts','createSupabaseStripeWebhookEventRepository'],
 ['webhook-recovery.repository.ts','createSupabaseWebhookRecoveryRepository'],['order-email-retry.repository.ts','createSupabaseOrderEmailRetryRepository'],
 ['payment-reconciliation.repository.ts','createPaymentReconciliationRepository'],['order-finalisation.repository.ts','createSupabaseOrderFinalisationRepository'],
 ['order-email.repository.ts','createSupabaseOrderEmailService'],
];
const plans=[];
const parse=(file,text)=>ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
for(const [name,factoryName]of variants){
 const file='lib/infrastructure/supabase/'+name;
 let text=fs.readFileSync(file,'utf8');
 const original=text,source=parse(file,text),edits=[];
 const factory=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===factoryName);
 const returned=factory.body.statements.find(ts.isReturnStatement)?.expression;
 if(factory.body.statements.length!==1||!returned||!ts.isObjectLiteralExpression(returned))throw Error('Unexpected constructor '+factoryName);
 const repository=factory.type.getText(source),helpers=[],bindings=[],methodNames=new Map();
 for(const method of returned.properties){
  const key=method.name.getText(source);
  if(ts.isShorthandPropertyAssignment(method)){bindings.push(`${key}:(...args)=>${key}(deps,...args)`);continue;}
  if(!ts.isMethodDeclaration(method))throw Error('Unsupported member '+key);
  const helper='repository'+key[0].toUpperCase()+key.slice(1);methodNames.set(key,helper);
  const parameters=method.parameters.map((parameter,index)=>`${parameter.name.getText(source)}:Parameters<(${repository})['${key}']>[${index}]`);
  let body=method.body.getText(source);
  if(name==='order-email.repository.ts'){
   const local=parse('method.ts','async function method()'+body),changes=[];
   function visit(node){
    if(ts.isCallExpression(node)&&['sendOrderConfirmationEmail','sendNewOrderAlertEmail'].includes(node.expression.getText(local))){
     const start=node.getStart(local)-'async function method()'.length,end=node.end-'async function method()'.length;
     changes.push({start,end,text:`deps.delivery.${node.expression.getText(local)==='sendOrderConfirmationEmail'?'confirmation':'alert'}(order,claim.emailEventId)`});return;
    }ts.forEachChild(node,visit);
   }visit(local);
   for(const change of changes.sort((a,b)=>b.start-a.start))body=body.slice(0,change.start)+change.text+body.slice(change.end);
  }
  helpers.push(`async function ${helper}(deps:RepositoryDependencies,${parameters.join(',')}):ReturnType<(${repository})['${key}']>${body}`);
  bindings.push(`${key}:(${method.parameters.map(parameter=>parameter.name.getText(source)).join(',')})=>${helper}(deps,${method.parameters.map(parameter=>parameter.name.getText(source)).join(',')})`);
 }
 let extra='',imports="import type {SupabaseClient} from '@supabase/supabase-js';\n";
 if(name==='payment-reconciliation.repository.ts')extra+=';stripe:Stripe';
 if(name==='order-finalisation.repository.ts'){
  extra+=';inventory:InventoryPaymentRepository';imports+="import type {InventoryPaymentRepository} from '@/src/domain/inventory';\n";
 }
 if(name==='order-email.repository.ts'){
  extra+=';delivery:OrderEmailDelivery;alertRecipient:string';imports+="import type {OrderEmailDelivery} from '@/lib/domain/email';\n";
 }
 const dependencyType=`type RepositoryDependencies={database:()=>SupabaseClient${extra}};\n`;
 edits.push({start:factory.getStart(source),end:factory.end,text:`export function ${factoryName}(deps:RepositoryDependencies):${repository}{return {${bindings.join(',\n')}};}\n${helpers.join('\n\n')}`});
 for(const node of source.statements){
  if(ts.isFunctionDeclaration(node)&&['getAdmin','getAdminOrThrow'].includes(node.name?.text))edits.push({start:node.getStart(source),end:node.end,text:''});
  if(ts.isTypeAliasDeclaration(node)&&node.name.text==='SupabaseClient')edits.push({start:node.getStart(source),end:node.end,text:''});
  if(ts.isImportDeclaration(node)&&['@/lib/supabase','@/src/infrastructure/di/inventory','@/lib/email/config','@/lib/email/templates/new-order-alert','@/lib/email/templates/order-confirmation'].includes(node.moduleSpecifier.text))edits.push({start:node.getStart(source),end:node.end,text:''});
 }
 for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
 text=text.replaceAll('NonNullable<ReturnType<typeof createSupabaseAdminClient>>','SupabaseClient');
 text=imports+dependencyType+text;
 const next=parse(file,text),functions=new Map(next.statements.filter(ts.isFunctionDeclaration).map(node=>[node.name.text,node]));
 const needed=new Set();
 for(const [functionName,node]of functions){
  if(/\bgetAdmin(?:OrThrow)?\(|\binventoryPayments\.|\bstripe\.|\bemailAddresses\.orders/.test(node.body.getText(next)))needed.add(functionName);
 }
 const calls=new Map();
 for(const [functionName,node]of functions){
  const members=[];const visit=value=>{if(ts.isCallExpression(value)&&ts.isIdentifier(value.expression)&&functions.has(value.expression.text))members.push(value.expression.text);ts.forEachChild(value,visit);};visit(node.body);calls.set(functionName,members);
 }
 for(let changed=true;changed;){changed=false;for(const [functionName,members]of calls)if(!needed.has(functionName)&&members.some(member=>needed.has(member))){needed.add(functionName);changed=true;}}
 const changes=[];
 for(const [functionName,node]of functions){
  if(needed.has(functionName)&&node.parameters[0]?.name.getText(next)!=='deps'){
   changes.push({start:node.parameters.pos,end:node.parameters.pos,text:'deps:RepositoryDependencies'+(node.parameters.length?',':'')});
  }
  function visit(value){
   if(ts.isCallExpression(value)){
    if(ts.isIdentifier(value.expression)&&['getAdmin','getAdminOrThrow'].includes(value.expression.text)){
     changes.push({start:value.getStart(next),end:value.end,text:'deps.database()'});return;
    }
    if(ts.isIdentifier(value.expression)&&needed.has(value.expression.text)&&value.arguments[0]?.getText(next)!=='deps')changes.push({start:value.arguments.pos,end:value.arguments.pos,text:'deps'+(value.arguments.length?',':'')});
    if(ts.isPropertyAccessExpression(value.expression)&&value.expression.expression.kind===ts.SyntaxKind.ThisKeyword){
     const helper=methodNames.get(value.expression.name.text);if(!helper)throw Error('Unknown self method');
     changes.push({start:value.expression.getStart(next),end:value.expression.end,text:helper});
     changes.push({start:value.arguments.pos,end:value.arguments.pos,text:'deps'+(value.arguments.length?',':'')});
    }
   }
   if(ts.isPropertyAccessExpression(value)&&ts.isIdentifier(value.expression)){
    const name=value.expression.text;
    if(name==='inventoryPayments'||name==='stripe')changes.push({start:value.expression.getStart(next),end:value.expression.end,text:'deps.'+(name==='stripe'?'stripe':'inventory')});
    if(name==='emailAddresses'&&value.name.text==='orders')changes.push({start:value.getStart(next),end:value.end,text:'deps.alertRecipient'});
   }
   ts.forEachChild(value,visit);
  }visit(node.body);
 }
 for(const change of changes.sort((a,b)=>b.start-a.start))text=text.slice(0,change.start)+change.text+text.slice(change.end);
 if(name==='order-email.repository.ts'){
  const parsed=parse(file,text),unused=parsed.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='optionalString');
  if(unused)text=text.slice(0,unused.getStart(parsed))+text.slice(unused.end);
 }
 const backup='outputs/architecture-strict-20261028/injected-repositories-backup/'+name;
 fs.mkdirSync('outputs/architecture-strict-20261028/injected-repositories-backup',{recursive:true});fs.writeFileSync(backup,original);
 plans.push({file,text});
}
fs.writeFileSync('outputs/architecture-strict-20261028/injected-repositories-plan.json',JSON.stringify(plans));
console.log(JSON.stringify({repositories:plans.length}));
