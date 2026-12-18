import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';
const files=productionFiles(process.cwd()).filter(file=>/^(?:app|components)\//.test(file));
const writes=[],unsupported=[];
for(const file of files){
 const text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];let route=false;
 function visit(node){
  if(ts.isVariableDeclaration(node)&&!node.type&&node.initializer&&ts.isObjectLiteralExpression(node.initializer)){
   const properties=node.initializer.properties;
   if(properties.length&&properties.every(property=>ts.isPropertyAssignment(property)&&ts.isAsExpression(property.initializer)
     &&(property.initializer.expression.kind===ts.SyntaxKind.NullKeyword||ts.isArrayLiteralExpression(property.initializer.expression)&&!property.initializer.expression.elements.length))){
    edits.push({start:node.name.end,end:node.name.end,text:':{'+properties.map(property=>property.name.getText(source)+':'+property.initializer.type.getText(source)).join(';')+'}'});
    for(const property of properties)edits.push({start:property.initializer.getStart(source),end:property.initializer.end,text:property.initializer.expression.getText(source)});
    return;
   }
  }
  if(ts.isAsExpression(node)){
   const type=node.type.getText(source),expression=node.expression.getText(source);
   if(type==='never'){route=true;edits.push({start:node.getStart(source),end:node.end,text:'appRoute('+expression+')'});return;}
   if(type==='const'){edits.push({start:node.getStart(source),end:node.end,text:expression});return;}
   if(ts.isArrayTypeNode(node.type)&&ts.isArrayLiteralExpression(node.expression)&&!node.expression.elements.length&&ts.isArrowFunction(node.parent)&&!node.parent.type){
    edits.push({start:node.getStart(source),end:node.end,text:'[]'});
    edits.push({start:node.parent.equalsGreaterThanToken.getStart(source),end:node.parent.equalsGreaterThanToken.getStart(source),text:':'+type+' '});return;
   }
   unsupported.push({file,type});
  }
  ts.forEachChild(node,visit);
 }
 visit(source);
 if(!edits.length)continue;
 if(route){const imports=source.statements.filter(ts.isImportDeclaration);const at=imports.at(-1)?.end??0;edits.push({start:at,end:at,text:"\nimport {appRoute} from '@/src/interface/navigation';\n"});}
 let result=text;for(const edit of edits.sort((a,b)=>b.start-a.start))result=result.slice(0,edit.start)+edit.text+result.slice(edit.end);
 const backup=path.join('outputs/architecture-strict-20261028/ui-assertions-backup',file);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,text);
 writes.push({file,text:result});
}
fs.writeFileSync('outputs/architecture-strict-20261028/ui-assertions-plan.json',JSON.stringify(writes));
console.log(JSON.stringify({files:writes.length,remaining:unsupported.length}));
