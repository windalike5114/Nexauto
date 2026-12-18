import fs from 'node:fs';
import ts from 'typescript';
const file='src/interface/admin/order-detail.ts';
let text=fs.readFileSync(file,'utf8');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
const functions=new Map(source.statements.filter(ts.isFunctionDeclaration).map(node=>[node.name.text,node]));
const edits=[],added=[];
function replace(node,value){edits.push({start:node.getStart(source),end:node.end,text:value});}
const present=functions.get('presentAdminOrderDetail'),returned=present.body.statements.find(ts.isReturnStatement);
const lineStart=present.body.statements[1].getStart(source),pricingStart=present.body.statements.find(node=>node.getText(source).startsWith('const pricing =')).getStart(source);
added.push(`function presentOrderLines(data:LoadedAdminOrderDetail):Pick<AdminOrderDetail,'items'|'vehicleSnapshots'|'fulfilments'>{\n${text.slice(lineStart,pricingStart)}\nreturn {items,vehicleSnapshots,fulfilments};\n}`);
edits.push({start:lineStart,end:pricingStart,text:'const {items,vehicleSnapshots,fulfilments}=presentOrderLines(data);\n  '});
for(const property of returned.expression.properties){
  if(!['identity','customer','payment'].includes(property.name.getText(source)))continue;
  const name=property.name.getText(source),helper='presentOrder'+name[0].toUpperCase()+name.slice(1);
  added.push(`function ${helper}(order:AdminOrderDetailOrderRow):AdminOrderDetail['${name}']{return ${property.initializer.getText(source)};}`);
  replace(property,`${name}:${helper}(order)`);
}
const warnings=functions.get('buildWarnings');
const warningInput=warnings.parameters[0].type.getText(source);
added.push('type WarningInput='+warningInput+';');
replace(warnings.parameters[0].type,'WarningInput');
const fulfilmentLoop=warnings.body.statements.find(node=>ts.isForOfStatement(node)&&node.initializer.getText(source).includes('fulfilment'));
replace(fulfilmentLoop,'warnings.push(...fulfilmentWarnings(input));');
added.push(`function fulfilmentWarnings(input:WarningInput):AdminOrderDetailWarning[]{
 const warnings:AdminOrderDetailWarning[]=[];
 for(const fulfilment of input.fulfilments){
  const item=input.items.find(candidate=>candidate.id===fulfilment.relationship.itemId);
  const productType=item?.productType??classifyFulfilment(fulfilment);
  if(productType==='non_wiper')continue;
  if(fulfilment.connectorStatus==='issue')warnings.push(warning('fulfilment_issue','critical','Fulfilment issue','This fulfilment row is marked as issue.',true,item?.id,fulfilment.id));
  warnings.push(...bladeWarnings(fulfilment,productType,item?.id),...connectorWarnings(fulfilment,productType,item?.id));
 }
 return warnings;
}`);
const conditionals=fulfilmentLoop.statement.statements.filter(ts.isIfStatement);
for(const [helper,match] of [['bladeWarnings',name=>name.includes('length')],['connectorWarnings',name=>name.includes('connector')]]){
  const checks=conditionals.filter(node=>match(node.thenStatement.getText(source)));
  let body=checks.map(node=>node.getText(source)).join('\n').replaceAll('item?.id','itemId');
  added.push(`function ${helper}(fulfilment:AdminOrderDetailFulfilment,productType:AdminOrderDetailItem['productType'],itemId:string|undefined):AdminOrderDetailWarning[]{\nconst warnings:AdminOrderDetailWarning[]=[];\n${body}\nreturn warnings;\n}`);
}
const timeline=functions.get('buildTimeline'),timelineInput=timeline.parameters[0].type.getText(source);
added.push('type TimelineInput='+timelineInput+';');replace(timeline.parameters[0].type,'TimelineInput');
const timelineArray=timeline.body.statements[0].declarationList.declarations[0].initializer;
for(const element of timelineArray.elements){
  if(!ts.isSpreadElement(element)||!ts.isCallExpression(element.expression))continue;
  const call=element.expression,member=call.expression.expression.name.text;
  const callback=call.arguments[0];
  const helper='timeline'+member[0].toUpperCase()+member.slice(1);
  const expression=callback.body.expression;
  const value=expression.getText(source).replace(/ as const/g,'');
  added.push(`function ${helper}(event:TimelineInput['${member}'][number]):AdminOrderDetailTimelineEvent{return ${value};}`);
  replace(callback,helper);
}
for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
fs.writeFileSync('outputs/architecture-strict-20261028/admin-presenters-plan.json',JSON.stringify({file,text:text+'\n'+added.join('\n\n')+'\n'}));
