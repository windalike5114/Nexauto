import fs from 'node:fs';
import ts from 'typescript';
const edits=[];
for(const root of ['app','components','lib','src','tests']){
  for(const relative of fs.readdirSync(root,{recursive:true}).filter(file=>/\.(?:ts|tsx|mjs)$/.test(file))){
    const file=`${root}/${relative}`.replaceAll('\\','/'),text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),changes=[];
    for(const statement of source.statements){
      if(!ts.isImportDeclaration(statement)||!['@/lib/catalog','../lib/catalog'].includes(statement.moduleSpecifier.text))continue;
      const groups=new Map();
      for(const element of statement.importClause.namedBindings.elements){
        const selection=['getDefaultSelection','findMatchingVariant'].includes(element.propertyName?.text??element.name.text);
        const path=selection?'@/src/domain/storefront':'@/src/interface/format';
        groups.set(path,[...(groups.get(path)??[]),element.getText(source)]);
      }
      changes.push({start:statement.getStart(source),end:statement.end,text:[...groups].map(([path,names])=>`import {${names.join(',')}} from '${path}';`).join('\n')});
    }
    if(changes.length){let next=text;for(const change of changes.reverse())next=next.slice(0,change.start)+change.text+next.slice(change.end);edits.push({file,text:next.replaceAll('\r\n','\n')});}
  }
}
fs.writeFileSync('outputs/architecture-strict-20261028/catalog-helper-imports-plan.json',JSON.stringify(edits));
