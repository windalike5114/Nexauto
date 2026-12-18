import fs from 'node:fs';
import ts from 'typescript';
const file='tests/operational-recovery.test.ts';let text=fs.readFileSync(file,'utf8');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
const targets=new Set(['retryOrderConfirmationEmail','retryStripeWebhookEvent','reconcileOrderPayment']);
const target=node=>ts.isCallExpression(node)&&targets.has(node.expression.getText(source));
function visit(node){
 if(ts.isCallExpression(node)&&node.expression.getText(source)==='assert.rejects'&&target(node.arguments[0])){
  const expression='await '+node.arguments[0].getText(source),predicate=node.arguments[1]?.getText(source);
  edits.push({start:node.getStart(source),end:node.end,text:predicate?`assert.equal((${predicate})(failure(${expression})),true)`:`assert.equal((${expression}).ok,false)`});return;
 }
 if(ts.isAwaitExpression(node)&&target(node.expression)){
  edits.push({start:node.getStart(source),end:node.end,text:'success('+node.getText(source)+')'});return;
 }
 ts.forEachChild(node,visit);
}visit(source);
for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
text="import {success,failure} from './helpers/result';\n"+text;
fs.writeFileSync(file,text);
