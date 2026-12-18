import fs from 'node:fs';
import ts from 'typescript';
const files=['tests/admin-orders.test.ts','tests/admin-order-detail.test.ts','tests/admin-customers.test.ts'];
const presenters={listAdminOrders:'presentAdminOrderList',getAdminOrderDetail:'presentAdminOrderDetail',getAdminCustomerDetail:'presentAdminCustomerDetail'};
for(const file of files){
  let text=fs.readFileSync(file,'utf8');
  if(text.includes("from './helpers/result'"))throw Error('Already migrated');
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[],names=new Set();
  const target=node=>ts.isCallExpression(node)&&presenters[node.expression.getText(source)];
  function visit(node){
    if(ts.isCallExpression(node)&&node.expression.getText(source)==='assert.rejects'){
      let call=node.arguments[0];if(ts.isArrowFunction(call))call=call.body;
      if(target(call)){
        const pattern=node.arguments[1]?.getText(source);
        edits.push({start:node.getStart(source),end:node.end,text:pattern?`assert.match(failure(await ${call.getText(source)}).message,${pattern})`:`assert.equal((await ${call.getText(source)}).ok,false)`});return;
      }
    }
    if(ts.isAwaitExpression(node)&&target(node.expression)){
      const presenter=presenters[node.expression.expression.getText(source)];names.add(presenter);
      edits.push({start:node.getStart(source),end:node.end,text:`${presenter}(success(${node.getText(source)}))`});return;
    }
    ts.forEachChild(node,visit);
  }
  visit(source);for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  text="import {success,failure} from './helpers/result';\n"+`import {${[...names].join(',')}} from '../src/interface/admin';\n`+text;
  fs.writeFileSync(file,text);
}
