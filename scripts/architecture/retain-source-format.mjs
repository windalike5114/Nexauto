import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const root='outputs/architecture-strict-20261028/commerce-boundaries-backup';
const printer=ts.createPrinter({newLine:ts.NewLineKind.LineFeed});
const inventory=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?inventory(path.join(directory,entry.name)):[path.join(directory,entry.name)]);
const writes=[];
for(const backup of inventory(root)){
  const file=path.relative(root,backup);if(!fs.existsSync(file))continue;
  const previous=fs.readFileSync(backup,'utf8'),current=fs.readFileSync(file,'utf8');
  const parse=text=>ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const original=parse(previous),next=parse(current);
  const body=source=>source.statements.filter(node=>!ts.isImportDeclaration(node)).map(node=>printer.printNode(ts.EmitHint.Unspecified,node,source)).join('\n');
  if(body(original)!==body(next))continue;
  const imports=original.statements.filter(ts.isImportDeclaration),replacements=next.statements.filter(ts.isImportDeclaration);
  if(!imports.length)continue;
  const first=imports[0].getStart(original),last=imports.at(-1).end;
  if(original.statements.some(node=>!ts.isImportDeclaration(node)&&node.getStart(original)>=first&&node.end<=last))continue;
  const text=previous.slice(0,first)+replacements.map(node=>node.getText(next)).join('\n')+previous.slice(last);
  if(text!==current)writes.push({file,text});
}
fs.writeFileSync('outputs/architecture-strict-20261028/retain-format-plan.json',JSON.stringify(writes));
console.log(JSON.stringify({preserved:writes.length}));
