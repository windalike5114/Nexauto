import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';

const root=process.cwd(),oldFile=path.resolve('lib/vehicle-context.ts');
const configuration=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
const options=ts.parseJsonConfigFileContent(configuration.config,ts.sys,root).options;
const domain=new Set(['VehicleContext','VehicleBootstrap','isCompleteVehicleContext','globalVehicleContext','sameVehicleContext','vehicleContextLabel','vehicleContextDetails','isCanonicalVehicleContext']);
const testFiles=fs.readdirSync('tests').filter(file=>/\.(?:ts|mjs)$/.test(file)).map(file=>'tests/'+file);
let changed=0;
for(const file of [...productionFiles(root),...testFiles]){
  if(path.resolve(file)===oldFile)continue;
  const text=fs.readFileSync(file,'utf8'),source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[];
  for(const statement of source.statements){
    if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    const resolved=ts.resolveModuleName(statement.moduleSpecifier.text,path.resolve(file),options,ts.sys).resolvedModule;
    if(!resolved||path.resolve(resolved.resolvedFileName)!==oldFile)continue;
    const clause=statement.importClause;
    if(!clause?.namedBindings||!ts.isNamedImports(clause.namedBindings)||clause.name)throw Error('Unsupported vehicle import in '+file);
    const grouped=new Map();
    for(const binding of clause.namedBindings.elements){
      const name=binding.propertyName?.text??binding.name.text;
      const target=domain.has(name)?'@/src/domain/vehicle':'@/src/interface/vehicle-context';
      const values=grouped.get(target)??[];values.push(binding.getText(source));grouped.set(target,values);
    }
    const replacement=[...grouped].map(([target,values])=>`import ${clause.isTypeOnly?'type ':''}{ ${values.join(', ')} } from '${target}';`).join('\n');
    edits.push({start:statement.getStart(source),end:statement.end,text:replacement});
  }
  if(!edits.length)continue;
  let next=text;for(const edit of edits.reverse())next=next.slice(0,edit.start)+edit.text+next.slice(edit.end);
  const backup=path.join('outputs/architecture-strict-20261028/context-import-backup',file);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,text);
  fs.writeFileSync(file,next);changed++;
}
console.log(JSON.stringify({vehicleContextImportsMigrated:changed}));
