import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';
const root=process.cwd(),normalize=value=>value.replaceAll('\\','/');
const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile),options=ts.parseJsonConfigFileContent(config.config,ts.sys,root).options;
const files=[...productionFiles(root),...fs.readdirSync('tests').filter(name=>/\.(?:ts|mjs)$/.test(name)).map(name=>'tests/'+name)];
const program=ts.createProgram(files,options),checker=program.getTypeChecker();
const domain='lib/domain/admin',view='src/interface/admin';
const locations=new Map(),groups=new Map(),writes=new Map();
const source=file=>program.getSourceFile(file)??ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true),key=(file,name)=>file+':'+name;
const nameOf=node=>node.name?.text??(ts.isVariableStatement(node)?node.declarationList.declarations[0]?.name.getText():null);
function assign(file,node,target){const name=nameOf(node);if(!name)return;locations.set(key(file,name),target);const nodes=groups.get(target)??[];nodes.push({file,node});groups.set(target,nodes);}
for(const stem of ['admin-order-detail','admin-customer-detail','admin-order-list']){
  const file='lib/application/admin/'+stem+'.types.ts';
  for(const node of source(file).statements){
    if(ts.isImportDeclaration(node))continue;
    const name=nameOf(node);if(!name)continue;
    let isView=false;
    if(stem==='admin-order-detail')isView=!/(?:Row|Repository|RepositoryResult|SectionError)$/.test(name);
    if(stem==='admin-customer-detail')isView=name==='AdminCustomerDetail';
    if(stem==='admin-order-list')isView=['AdminOrderListItem','AdminOrderListPagination','AdminOrderListResult'].includes(name);
    assign(file,node,(isView?view:domain)+'/'+stem+'-types.ts');
  }
}
const attentionNames=new Set(['aggregateFulfilmentStatus','selectLatestEmail','getAttentionReasons','hasMissingRequiredAdapter','hasText','fulfilmentPriority','failedEmailStatuses']);
for(const stem of ['get-admin-order-detail','get-admin-customer-detail','list-admin-orders']){
  const file='lib/application/admin/'+stem+'.ts';
  for(const node of source(file).statements){
    if(ts.isImportDeclaration(node))continue;
    const name=nameOf(node);if(!name)continue;
    if(ts.isClassDeclaration(node))assign(file,node,domain+'/detail-errors.ts');
    else if(stem==='list-admin-orders'&&attentionNames.has(name))assign(file,node,domain+'/attention.ts');
    else assign(file,node,view+'/'+stem.replace('get-admin-','').replace('list-admin-','')+'.ts');
  }
}
const query='lib/application/admin/admin-order-list-query.schema.ts';
for(const node of source(query).statements)if(!ts.isImportDeclaration(node))assign(query,node,view+'/query.ts');
function actual(symbol){return symbol?.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(symbol):symbol;}
function destination(symbol){const resolved=actual(symbol),declaration=resolved?.declarations?.[0];if(!declaration)return null;
  return locations.get(key(normalize(path.relative(root,declaration.getSourceFile().fileName)),resolved.name))??null;}
function specifier(target,current){
  if(path.posix.dirname(target)===path.posix.dirname(current))return './'+path.posix.basename(target,'.ts');
  return '@/'+target.split('/').slice(0,3).join('/');
}
function rewriteImports(file){
  const parsed=source(file),edits=[];
  for(const node of parsed.statements){
    if(!ts.isImportDeclaration(node)&&!ts.isExportDeclaration(node))continue;
    const bindings=ts.isImportDeclaration(node)?node.importClause?.namedBindings:node.exportClause;
    if(!bindings||(!ts.isNamedImports(bindings)&&!ts.isNamedExports(bindings)))continue;
    const entries=new Map();let changed=false;
    for(const binding of bindings.elements){
      const target=destination(checker.getSymbolAtLocation(binding.name));
      const targetPath=target?specifier(target,file):node.moduleSpecifier.text;
      if(target)changed=true;
      const values=entries.get(targetPath)??[];values.push(binding.getText(parsed));entries.set(targetPath,values);
    }
    if(changed){
      const typeOnly=ts.isImportDeclaration(node)?node.importClause.isTypeOnly:node.isTypeOnly;
      edits.push({start:node.getStart(parsed),end:node.end,text:[...entries].map(([target,values])=>`${ts.isImportDeclaration(node)?'import':'export'} ${typeOnly?'type ':''}{${values.join(', ')}} from '${target}';`).join('\n')});
    }
  }
  let text=parsed.text;for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  return edits.length?text:null;
}
for(const file of files){const text=rewriteImports(file);if(text)writes.set(file,text);}
for(const [target,nodes] of groups){
  const text=nodes.map(({file,node})=>node.getText(source(file))).join('\n\n'),local=new Set(nodes.map(({node})=>nameOf(node))),imports=new Map();
  function add(name,exported,destinationFile,isType){
    if(destinationFile===target||local.has(name))return;
    const from=specifier(destinationFile,target),entries=imports.get(from)??new Map();entries.set(name,{exported,isType});imports.set(from,entries);
  }
  for(const original of new Set(nodes.map(value=>value.file))){
    for(const node of source(original).statements){
      if(!ts.isImportDeclaration(node)||!node.importClause?.namedBindings||!ts.isNamedImports(node.importClause.namedBindings))continue;
      for(const binding of node.importClause.namedBindings.elements){
        const name=binding.name.text;if(!new RegExp('\\b'+name+'\\b').test(text))continue;
        const symbol=actual(checker.getSymbolAtLocation(binding.name));
        const moved=destination(checker.getSymbolAtLocation(binding.name));
        const resolved=ts.resolveModuleName(node.moduleSpecifier.text,path.resolve(original),options,ts.sys).resolvedModule;
        const resolvedFile=resolved?normalize(path.relative(root,resolved.resolvedFileName)):null;
        if(moved||resolvedFile?.startsWith('lib/')||resolvedFile?.startsWith('src/'))add(name,binding.propertyName?.text??name,moved??resolvedFile,!symbol||(symbol.flags&ts.SymbolFlags.Value)===0);
        else if(node.moduleSpecifier.text==='zod')imports.set('zod',new Map([['z',{exported:'z',isType:false}]]));
      }
    }
    for(const node of source(original).statements){
      const name=nameOf(node);if(!name||local.has(name)||!new RegExp('\\b'+name+'\\b').test(text))continue;
      const location=locations.get(key(original,name));if(location)add(name,name,location,ts.isTypeAliasDeclaration(node)||ts.isInterfaceDeclaration(node));
    }
  }
  const header=[...imports].map(([from,entries])=>`import {${[...entries].map(([name,value])=>`${value.isType?'type ':''}${value.exported}${name!==value.exported?' as '+name:''}`).join(', ')}} from '${from}';`).join('\n');
  writes.set(target,header+'\n\n'+text+'\n');
}
// Preserve literal unions with typed immutable tuples, without assertions.
const listTypes=domain+'/admin-order-list-types.ts';
writes.set(listTypes,writes.get(listTypes).replace(/export const (\w+) = (\[[^\n]+\]) as const;/g,(_match,name,array)=>`export const ${name}:readonly ${array} = ${array};`));
const backup='outputs/architecture-strict-20261028/admin-read-models-backup';
for(const file of new Set([...writes.keys(),...locations.keys()].map(value=>value.split(':')[0]))){
  if(fs.existsSync(file)){const saved=path.join(backup,file);fs.mkdirSync(path.dirname(saved),{recursive:true});fs.writeFileSync(saved,fs.readFileSync(file));}
}
fs.writeFileSync('outputs/architecture-strict-20261028/admin-read-models-plan.json',JSON.stringify([...writes].map(([file,text])=>({file,text}))));
console.log(JSON.stringify({files:writes.size}));
