import fs from 'node:fs';
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
const [file,lineText,name]=process.argv.slice(2),line=Number(lineText);
const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,'.');
const program=ts.createProgram(parsed.fileNames,parsed.options),checker=program.getTypeChecker();
const source=program.getSourceFile(file),text=source.text;
const candidates=[];
function find(node){
  if((ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)||ts.isJsxFragment(node))&&
    (Number.isFinite(line)?source.getLineAndCharacterOfPosition(node.getStart()).line+1===line:node.getText(source).startsWith(lineText)))candidates.push(node);
  ts.forEachChild(node,find);
}
find(source);
const selected=candidates.sort((a,b)=>(b.end-b.pos)-(a.end-a.pos))[0];
if(!selected)throw new Error('No JSX node begins at selected line.');
const formatted=ts.createPrinter().printNode(ts.EmitHint.Unspecified,selected,source);
if(Math.max(selected.getText(source).split('\n').length,formatted.split('\n').length)<6)throw new Error('Section too small to extract.');
let owner=selected.parent;while(owner&&!ts.isFunctionLike(owner))owner=owner.parent;
if(!owner?.body)throw new Error('Selected JSX requires a containing function.');
for(let ancestor=owner.parent;ancestor;ancestor=ancestor.parent)if(ts.isFunctionLike(ancestor))owner=ancestor;
const symbols=new Map();
function references(node){
  if(ts.isIdentifier(node)){
    if(ts.isPropertyAccessExpression(node.parent)&&node.parent.name===node)return;
    const symbol=ts.isShorthandPropertyAssignment(node.parent)?checker.getShorthandAssignmentValueSymbol(node.parent):checker.getSymbolAtLocation(node);
    if(symbol?.declarations?.some(declaration=>declaration.getSourceFile()===source&&declaration.getStart()>=owner.getStart()&&declaration.end<=owner.end&&
      !(declaration.getStart()>=selected.getStart()&&declaration.end<=selected.end))&&!symbols.has(node.text))symbols.set(node.text,{symbol,node});
  }
  ts.forEachChild(node,references);
}
references(selected);
const variables=[...symbols].map(([name,{symbol,node}])=>({name,type:checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol,node),node,
  ts.TypeFormatFlags.NoTruncation|ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope)
  .replace(/(?<![\w.])(Dispatch|SetStateAction|FormEvent|ChangeEvent|MouseEvent|MutableRefObject|RefObject|ReactNode)(?=[<;\s|\[]|$)/g,'React.$1')}));
if(variables.some(v=>/\bany\b/.test(v.type)))throw new Error('Refuse to extract an untyped boundary.');
const opening=ts.isJsxElement(selected)?selected.openingElement:ts.isJsxSelfClosingElement(selected)?selected:null;
const key=opening?.attributes.properties.find(prop=>ts.isJsxAttribute(prop)&&prop.name.text==='key');
const replacement=`<${name}${key?' '+key.getText(source):''}${variables.map(v=>` ${v.name}={${v.name}}`).join('')}/>`;
const helper=`\n\n${variables.length?`type ${name}Props={\n${variables.map(v=>`  ${v.name}:${v.type};`).join('\n')}\n};`:''}
function ${name}(${variables.length?`{${variables.map(v=>v.name).join(',')}}:${name}Props`:''}){
  return (${selected.getText(source)});
}\n`;
const result=(text.slice(0,selected.getStart())+replacement+text.slice(selected.end)+helper).replaceAll('\r\n','\n');
const plan={file,name,line,variables,text:result};
fs.writeFileSync('outputs/architecture-strict-20261028/ui-section-plan.json',JSON.stringify(plan));
if(process.argv.includes('--apply'))execFileSync('python',['-c',`import json,pathlib,shutil
p=json.loads(pathlib.Path('outputs/architecture-strict-20261028/ui-section-plan.json').read_text(encoding='utf-8'))
f=pathlib.Path(p['file']); backup=pathlib.Path('outputs/architecture-strict-20261028/pre-ui-sections')/f
if not backup.exists():
 backup.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,backup)
f.write_text(p['text'],encoding='utf-8',newline='\\n')`],{windowsHide:true});
console.log(helper);
