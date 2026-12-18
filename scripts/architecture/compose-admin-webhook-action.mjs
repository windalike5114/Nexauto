import fs from 'node:fs';
import ts from 'typescript';
const file='app/admin/actions.ts';let text=fs.readFileSync(file,'utf8');const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
const remove=new Set(['Stripe','retryStripeWebhookEvent','createSupabaseOrderEmailService','createSupabaseOrderFinalisationRepository','createSupabaseStripeWebhookEventRepository','createSupabaseWebhookRecoveryRepository','webhookCustomers','createStripeEventRetrieval','inventoryWebhook','stripeWebhookDecoders']);
for(const node of source.statements){
 if(!ts.isImportDeclaration(node))continue;
 const clause=node.importClause;
 if(clause?.name&&remove.has(clause.name.text)||clause?.namedBindings&&ts.isNamedImports(clause.namedBindings)&&clause.namedBindings.elements.every(binding=>remove.has(binding.name.text)))edits.push({start:node.getStart(source),end:node.end,text:''});
}
const action=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='retryStripeWebhookAction');
for(const statement of action.body.statements){
 if(ts.isIfStatement(statement)&&statement.expression.getText(source).includes('process.env.STRIPE_SECRET_KEY'))edits.push({start:statement.getStart(source),end:statement.end,text:''});
 if(ts.isVariableStatement(statement)&&statement.declarationList.declarations[0]?.name.getText(source)==='stripe')edits.push({start:statement.getStart(source),end:statement.end,text:''});
}
function visit(node){if(ts.isCallExpression(node)&&node.expression.getText(source)==='retryStripeWebhookEvent'){edits.push({start:node.getStart(source),end:node.end,text:'retryWebhook({stripeEventId})'});return;}ts.forEachChild(node,visit);}visit(action.body);
for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
text=text.replace('"use server";','"use server";\nimport {retryWebhook} from "@/src/infrastructure/di/webhooks";');
fs.writeFileSync('outputs/architecture-strict-20261028/admin-webhook-action-plan.json',JSON.stringify({file,text}));
