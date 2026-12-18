import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';

const root=process.cwd(),files=productionFiles(root),normalize=value=>value.replaceAll('\\','/');
const layer=file=>/^(?:src|lib)\/(domain|application|infrastructure|interface)\//.test(file),moduleOf=file=>file.split('/').slice(0,3).join('/');
const configuration=ts.readConfigFile('tsconfig.json',ts.sys.readFile),options=ts.parseJsonConfigFileContent(configuration.config,ts.sys,root).options;
const program=ts.createProgram(files.map(file=>path.resolve(file)),options),checker=program.getTypeChecker();
const modules=new Map(),replacements=new Map(),unsupported=[];

function publish(modulePath,name,target,isTypeOnly){
  const entries=modules.get(modulePath)??new Map(),existing=entries.get(name);
  if(existing&&existing.target!==target)throw Error('Conflicting public symbol '+modulePath+': '+name);
  entries.set(name,{target,isTypeOnly:existing?existing.isTypeOnly&&isTypeOnly:isTypeOnly});modules.set(modulePath,entries);
}

for(const file of files){
  if(file.startsWith('src/infrastructure/di/'))continue;
  const source=program.getSourceFile(path.resolve(file));if(!source)throw Error('Missing source '+file);
  for(const statement of source.statements){
    if(!(ts.isImportDeclaration(statement)||ts.isExportDeclaration(statement))||!statement.moduleSpecifier||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    const resolved=ts.resolveModuleName(statement.moduleSpecifier.text,path.resolve(file),options,ts.sys).resolvedModule;
    if(!resolved||resolved.isExternalLibraryImport)continue;
    const target=normalize(path.relative(root,resolved.resolvedFileName)),modulePath=moduleOf(target);
    if(!layer(target)||moduleOf(file)===modulePath||/\/index\.tsx?$/.test(target))continue;
    const bindings=ts.isImportDeclaration(statement)?statement.importClause?.namedBindings:statement.exportClause;
    if(!bindings||(!ts.isNamedImports(bindings)&&!ts.isNamedExports(bindings))||ts.isImportDeclaration(statement)&&statement.importClause?.name){unsupported.push({file,target});continue;}
    for(const binding of bindings.elements){
      const name=binding.propertyName?.text??binding.name.text;
      const symbol=checker.getSymbolAtLocation(binding.propertyName??binding.name);
      const actual=symbol?.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(symbol):symbol;
      const isTypeOnly=ts.isImportDeclaration(statement)?statement.importClause.isTypeOnly||binding.isTypeOnly:statement.isTypeOnly||binding.isTypeOnly;
      publish(modulePath,name,target,isTypeOnly||!actual||!(actual.flags&ts.SymbolFlags.Value));
    }
    const edits=replacements.get(file)??[];
    edits.push({start:statement.moduleSpecifier.getStart(source)+1,end:statement.moduleSpecifier.end-1,text:'@/'+modulePath});replacements.set(file,edits);
  }
}

const barrelWrites=[];
for(const [modulePath,entries]of modules){
  const index=modulePath+'/index.ts',source=program.getSourceFile(path.resolve(index));
  const symbol=source?checker.getSymbolAtLocation(source):null,existing=symbol?new Set(checker.getExportsOfModule(symbol).map(value=>value.name)):new Set();
  const lines=[];
  for(const [name,value]of entries){
    if(existing.has(name))continue;
    let relative=normalize(path.relative(modulePath,value.target)).replace(/\.tsx?$/,'');if(!relative.startsWith('.'))relative='./'+relative;
    lines.push(`export ${value.isTypeOnly?'type ':''}{ ${name} } from '${relative}';`);
  }
  if(lines.length)barrelWrites.push({file:index,text:(fs.existsSync(index)?fs.readFileSync(index,'utf8').trimEnd()+'\n':'')+lines.join('\n')+'\n'});
}
console.log(JSON.stringify({imports:replacements.size,publicModules:barrelWrites.length,unsupported}));
if(!process.argv.includes('--apply'))process.exit(0);
const writes=[...barrelWrites];
for(const [file,edits]of replacements){
  let text=fs.readFileSync(file,'utf8');for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  writes.push({file,text});
}
for(const item of writes){
  const backup=path.join('outputs/architecture-strict-20261028/public-api-backup',item.file);
  if(fs.existsSync(item.file)){fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,fs.readFileSync(item.file));}
  fs.mkdirSync(path.dirname(item.file),{recursive:true});fs.writeFileSync(item.file,item.text);
}
