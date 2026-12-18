import fs from 'node:fs';
import ts from 'typescript';
const file='tests/stripe-webhook.test.ts';let text=fs.readFileSync(file,'utf8');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
function visit(node){
 if(ts.isAwaitExpression(node)&&ts.isCallExpression(node.expression)&&node.expression.expression.getText(source)==='processStripeEvent'){
  edits.push({start:node.getStart(source),end:node.end,text:'success('+node.getText(source)+')'});return;
 }
 ts.forEachChild(node,visit);
}visit(source);
for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
fs.writeFileSync(file,"import {success} from './helpers/result';\n"+text);
