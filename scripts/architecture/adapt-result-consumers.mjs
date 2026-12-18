import fs from 'node:fs';
import ts from 'typescript';
const files=process.argv.slice(2),targets=new Set(['retryStripeWebhookEvent','retryOrderConfirmationEmail','reconcileOrderPayment']);
for(const file of files){
 let text=fs.readFileSync(file,'utf8');const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
 function visit(node){
  if(ts.isVariableStatement(node)&&node.declarationList.declarations.length===1){
   const declaration=node.declarationList.declarations[0],init=declaration.initializer;
   if(declaration.name.getText(source)==='result'&&init&&ts.isAwaitExpression(init)&&ts.isCallExpression(init.expression)&&targets.has(init.expression.expression.getText(source))){
    edits.push({start:declaration.name.getStart(source),end:declaration.name.end,text:'outcome'});
    edits.push({start:node.end,end:node.end,text:'\nif(!outcome.ok)throw outcome.error;\nconst result=outcome.value;'});return;
   }
  }
  ts.forEachChild(node,visit);
 }visit(source);
 for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
 fs.writeFileSync(file,text);
}
