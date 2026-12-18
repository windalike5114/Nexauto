import fs from 'node:fs';
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
const [file,ownerName,property,name]=process.argv.slice(2);
const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile),parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,'.');
const program=ts.createProgram(parsed.fileNames,parsed.options),checker=program.getTypeChecker(),source=program.getSourceFile(file);
const owner=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name.text===ownerName),candidates=[];
function find(node){
  if((ts.isPropertyAssignment(node)||ts.isVariableDeclaration(node))&&node.name.getText(source)===property)candidates.push(node.initializer);
  ts.forEachChild(node,find);
}
find(owner);if(candidates.length!==1)throw new Error('Select exactly one expression.');
const selected=candidates[0],symbols=new Map();
function references(node){
  if(ts.isIdentifier(node)&&!(ts.isPropertyAccessExpression(node.parent)&&node.parent.name===node)){
    const symbol=ts.isShorthandPropertyAssignment(node.parent)?checker.getShorthandAssignmentValueSymbol(node.parent):checker.getSymbolAtLocation(node);
    if(symbol?.declarations?.some(decl=>decl.getSourceFile()===source&&decl.getStart()>=owner.getStart()&&decl.end<=owner.end&&
      !(decl.getStart()>=selected.getStart()&&decl.end<=selected.end))&&!symbols.has(node.text))symbols.set(node.text,{symbol,node});
  }
  ts.forEachChild(node,references);
}
references(selected);
const variables=[...symbols].map(([name,{symbol,node}])=>({name,type:checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol,node),node,ts.TypeFormatFlags.NoTruncation|ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope)}));
if(variables.some(value=>/\bany\b/.test(value.type)))throw new Error('Refuse untyped expression.');
const properties=variables.map(value=>value.name).join(',');
const helper=`\n\ntype ${name}Input={${variables.map(value=>`${value.name}:${value.type};`).join('\n')}};
function ${name}({${properties}}:${name}Input){return ${selected.getText(source)};}\n`;
const text=source.text.slice(0,selected.getStart())+`${name}({${properties}})`+source.text.slice(selected.end)+helper;
fs.writeFileSync('outputs/architecture-strict-20261028/expression-plan.json',JSON.stringify({file,text}));
execFileSync('python',['-c',`import json,pathlib
p=json.loads(pathlib.Path('outputs/architecture-strict-20261028/expression-plan.json').read_text(encoding='utf-8'))
pathlib.Path(p['file']).write_text(p['text'].replace('\\r\\n','\\n'),encoding='utf-8',newline='\\n')`],{windowsHide:true});
console.log({file,ownerName,property,name,variables:variables.map(value=>value.name)});
