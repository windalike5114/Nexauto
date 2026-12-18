import fs from 'node:fs';
import ts from 'typescript';
const functionMap=new Map([
  ['createCustomerAddress','CustomerAddressInputSchema.parse'],['updateCustomerAddress','CustomerAddressPatchSchema.parse'],
  ['importLocalAddresses','parseAddressImport'],['saveCustomerVehicleForAccount','parseCustomerVehicleInput'],['updateCustomerVehicleForAccount','parseCustomerVehiclePatch'],
  ['deleteCustomerAddress',null],['setDefaultCustomerAddress',null],['deleteCustomerVehicleForAccount',null],['setDefaultCustomerVehicleForAccount',null],
]);
for(const file of ['tests/customer-addresses.test.ts','tests/customer-vehicles.test.ts']){
  const text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[],needed=new Set();
  if(text.includes("import {success} from './helpers/result'"))continue;
  for(const statement of source.statements){
    if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    if(!statement.moduleSpecifier.text.includes('/lib/application/account/'))continue;
    edits.push({start:statement.moduleSpecifier.getStart(source)+1,end:statement.moduleSpecifier.end-1,text:'../src/application/account'});
    if(statement.getText(source).includes('importLocalAddresses')){
      const binding=statement.importClause.namedBindings.elements.find(value=>value.name.text==='importLocalAddresses');
      edits.push({start:binding.getStart(source),end:binding.end,text:'importCustomerAddresses'});
    }
  }
  function visit(node){
    if(ts.isAwaitExpression(node)&&ts.isCallExpression(node.expression)&&ts.isIdentifier(node.expression.expression)&&functionMap.has(node.expression.expression.text)){
      const call=node.expression,name=call.expression.text,start=node.getStart(source),inner=[],parser=functionMap.get(name);
      if(parser){const argument=call.arguments[name.startsWith('update')?2:1];inner.push({start:argument.getStart(source)-start,end:argument.end-start,text:parser+'('+argument.getText(source)+')'});needed.add(parser.split('.')[0]);}
      if(name==='importLocalAddresses')inner.push({start:call.expression.getStart(source)-start,end:call.expression.end-start,text:'importCustomerAddresses'});
      let replacement=node.getText(source);for(const edit of inner.sort((a,b)=>b.start-a.start))replacement=replacement.slice(0,edit.start)+edit.text+replacement.slice(edit.end);
      edits.push({start,end:node.end,text:'success('+replacement+')'});return;
    }
    ts.forEachChild(node,visit);
  }
  visit(source);let next=text;
  for(const edit of edits.sort((a,b)=>b.start-a.start))next=next.slice(0,edit.start)+edit.text+next.slice(edit.end);
  const imported=new Set(source.statements.filter(ts.isImportDeclaration).flatMap(value=>value.importClause?.namedBindings&&ts.isNamedImports(value.importClause.namedBindings)?value.importClause.namedBindings.elements.map(binding=>binding.name.text):[]));
  const missing=[...needed].filter(name=>!imported.has(name));
  next="import {success} from './helpers/result';\n"+(missing.length?"import {"+missing.join(',')+"} from '../src/interface/account-validation';\n":'')+next;
  fs.writeFileSync(file,next);
}
