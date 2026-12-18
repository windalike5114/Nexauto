import fs from 'node:fs';
import ts from 'typescript';
const files=['tests/checkout-service.test.ts','tests/commercial-products-b2.test.ts','tests/fitment-unification-b5.test.ts','tests/storefront-optimization.test.ts'];
for(const file of files){
  let text=fs.readFileSync(file,'utf8');
  if(text.includes("from './helpers/result'"))throw Error('Already migrated '+file);
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
  const targetNames=new Set(['runCheckout',...(file.includes('commercial-products')?['run']:[]),'validateCatalogueSelections']);
  function target(node){return ts.isCallExpression(node)&&targetNames.has(node.expression.getText(source));}
  function visit(node){
    if(ts.isCallExpression(node)&&node.expression.getText(source)==='assert.rejects'){
      let call=node.arguments[0];
      if(ts.isArrowFunction(call))call=call.body;
      if(target(call)){
        const expression='await '+call.getText(source),pattern=node.arguments[1]?.getText(source);
        const replacement=pattern?`assert.match(failure(${expression}).message,${pattern})`:`assert.equal((${expression}).ok,false)`;
        edits.push({start:node.getStart(source),end:node.end,text:replacement});return;
      }
    }
    if(ts.isAwaitExpression(node)&&target(node.expression)){
      edits.push({start:node.getStart(source),end:node.end,text:'success('+node.getText(source)+')'});return;
    }
    ts.forEachChild(node,visit);
  }
  visit(source);
  for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  text="import {success"+(file.includes('checkout-service')?',failure':'')+"} from './helpers/result';\n"+text;
  if(file.includes('fitment-unification')||file.includes('storefront-optimization')){
    // These tests supply the HTTP decoder and authoritative selection reader explicitly.
    const parsed=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),changes=[];
    const walk=node=>{
      if(ts.isCallExpression(node)&&node.expression.getText(parsed)==='validateCatalogueSelections'){
        const resolver=node.arguments[1];changes.push({start:resolver.getStart(parsed),end:resolver.end,text:'{decode:decodeCartSelection,resolve:'+resolver.getText(parsed)+'}'});
      }
      ts.forEachChild(node,walk);
    };walk(parsed);
    for(const edit of changes.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
    text="import {decodeCartSelection} from '../src/interface/commerce-validation';\n"+text;
  }
  fs.writeFileSync(file,text);
}
