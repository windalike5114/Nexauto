import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root=process.cwd(),directory=path.resolve('src/infrastructure/di');
const files=fs.readdirSync(directory).filter(name=>name.endsWith('.ts')).map(name=>path.join(directory,name));
const destinations=new Map(files.map(file=>[file,path.join(directory,path.basename(file,'.ts'),'index.ts')]));
const configuration=ts.readConfigFile('tsconfig.json',ts.sys.readFile),options=ts.parseJsonConfigFileContent(configuration.config,ts.sys,root).options;
const prepared=[];
for(const file of files){
  const text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[],destination=destinations.get(file);
  function visit(node){
    const value=(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))?node.moduleSpecifier
      :ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword?node.arguments[0]:null;
    if(value&&ts.isStringLiteral(value)&&value.text.startsWith('.')){
      const target=ts.resolveModuleName(value.text,file,options,ts.sys).resolvedModule;
      if(!target)throw Error('Unresolved DI import '+file+': '+value.text);
      const absolute=path.resolve(target.resolvedFileName),next=destinations.get(absolute)??absolute;
      let relative=path.relative(path.dirname(destination),next).replaceAll('\\','/').replace(/(?:\/index)?\.tsx?$/,'');
      if(!relative.startsWith('.'))relative='./'+relative;
      edits.push({start:value.getStart(source)+1,end:value.end-1,text:relative});
    }
    ts.forEachChild(node,visit);
  }
  visit(source);let next=text;
  for(const edit of edits.sort((a,b)=>b.start-a.start))next=next.slice(0,edit.start)+edit.text+next.slice(edit.end);
  if(!destination.startsWith(directory+path.sep)||fs.existsSync(destination))throw Error('Unsafe or existing DI destination');
  prepared.push({file,destination,text,next});
}
for(const item of prepared){
  const backup=path.join('outputs/architecture-strict-20261028/di-entry-backup',path.basename(item.file));
  fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,item.text);
  fs.mkdirSync(path.dirname(item.destination));fs.writeFileSync(item.destination,item.next);fs.unlinkSync(item.file);
}
console.log(JSON.stringify({publicDiModules:prepared.length}));
