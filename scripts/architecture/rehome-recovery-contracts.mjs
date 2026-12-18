import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';
const root=process.cwd(),normalize=value=>value.replaceAll('\\','/');
const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile),options=ts.parseJsonConfigFileContent(config.config,ts.sys,root).options;
const files=[...productionFiles(root),...fs.readdirSync('tests').filter(name=>/\.(?:ts|mjs)$/.test(name)).map(name=>'tests/'+name)];
const program=ts.createProgram(files,options),checker=program.getTypeChecker();
const whole=new Map([
 ['lib/application/orders/finalise-paid-order.ts','lib/domain/orders/finalisation.ts'],
 ['lib/application/webhooks/stripe-event-command.ts','lib/domain/webhooks/command.ts'],
 ['lib/application/webhooks/stripe-event-result.ts','lib/domain/webhooks/result.ts'],
 ['lib/application/webhooks/webhook.errors.ts','lib/domain/webhooks/errors.ts'],
 ['lib/application/email/email-retry.errors.ts','lib/domain/email/errors.ts'],
 ['lib/application/reconciliation/reconciliation-result.ts','lib/domain/reconciliation/result.ts'],
 ['lib/config/retry-policy.ts','lib/domain/recovery/policy.ts'],
]);
const extractions=new Map([
 ['lib/application/webhooks/process-stripe-event.ts','lib/domain/webhooks/ports.ts'],
 ['lib/application/webhooks/retry-stripe-webhook-event.ts','lib/domain/webhooks/retrieval.ts'],
 ['lib/application/webhooks/list-recoverable-webhook-events.ts','lib/domain/webhooks/recovery.ts'],
 ['lib/application/email/retry-order-confirmation-email.ts','lib/domain/email/ports.ts'],
 ['lib/application/reconciliation/reconcile-order-payment.ts','lib/domain/reconciliation/ports.ts'],
]);
const locations=new Map(),writes=new Map(),groups=new Map();
const source=file=>program.getSourceFile(file)??ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
const actual=symbol=>symbol?.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(symbol):symbol;
for(const [file,target]of whole)for(const node of source(file).statements){
 const name=node.name?.text??(ts.isVariableStatement(node)?node.declarationList.declarations[0]?.name.getText():null);
 if(name)locations.set(file+':'+name,target);
}
for(const [file,target]of extractions){
 const nodes=source(file).statements.filter(node=>ts.isTypeAliasDeclaration(node)||ts.isInterfaceDeclaration(node));
 groups.set(target,{original:file,nodes});for(const node of nodes)locations.set(file+':'+node.name.text,target);
}
function destination(symbol){const value=actual(symbol),declaration=value?.declarations?.[0];if(!declaration)return null;
 return locations.get(normalize(path.relative(root,declaration.getSourceFile().fileName))+':'+value.name)??null;
}
function specifier(target,current){return path.posix.dirname(target)===path.posix.dirname(current)?'./'+path.posix.basename(target,'.ts'):'@/'+target.split('/').slice(0,3).join('/');}
function transform(file,current=whole.get(file)??file){
 const parsed=source(file),edits=[];
 for(const node of parsed.statements){
  if(extractions.has(file)&&(ts.isTypeAliasDeclaration(node)||ts.isInterfaceDeclaration(node))){edits.push({start:node.getStart(parsed),end:node.end,text:''});continue;}
  if(!ts.isImportDeclaration(node)&&!ts.isExportDeclaration(node))continue;
  const bindings=ts.isImportDeclaration(node)?node.importClause?.namedBindings:node.exportClause;
  if(!bindings||(!ts.isNamedImports(bindings)&&!ts.isNamedExports(bindings)))continue;
  const entries=new Map();let changed=false;
  for(const binding of bindings.elements){
   const target=destination(checker.getSymbolAtLocation(binding.name));
   const from=target?specifier(target,current):node.moduleSpecifier.text;
   if(target)changed=true;const values=entries.get(from)??[];values.push(binding.getText(parsed));entries.set(from,values);
  }
  if(changed){const only=ts.isImportDeclaration(node)?node.importClause.isTypeOnly:node.isTypeOnly;
   edits.push({start:node.getStart(parsed),end:node.end,text:[...entries].map(([from,values])=>`${ts.isImportDeclaration(node)?'import':'export'} ${only?'type ':''}{${values.join(', ')}} from '${from}';`).join('\n')});}
 }
 let text=parsed.text;for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
 // Type queries are imports too; keep them on the public domain contract.
 for(const [old,target]of whole)text=text.replaceAll('@/'.concat(old.replace(/\.ts$/,'')),specifier(target,current));
 return text;
}
for(const file of files){const text=transform(file);if(text!==source(file).text||whole.has(file)||extractions.has(file))writes.set(whole.get(file)??file,text);}
for(const [target,{original,nodes}]of groups){
 const body=nodes.map(node=>node.getText(source(original))).join('\n\n'),imports=[];
 const originalSource=source(original);
 for(const node of originalSource.statements){
  if(!ts.isImportDeclaration(node)||!node.importClause?.namedBindings||!ts.isNamedImports(node.importClause.namedBindings))continue;
  const byTarget=new Map();
  for(const binding of node.importClause.namedBindings.elements){
   if(!new RegExp('\\b'+binding.name.text+'\\b').test(body))continue;
   const moved=destination(checker.getSymbolAtLocation(binding.name));
   const resolved=ts.resolveModuleName(node.moduleSpecifier.text,path.resolve(original),options,ts.sys).resolvedModule;
   const file=moved??(resolved?normalize(path.relative(root,resolved.resolvedFileName)):null);
   if(!file)throw Error('Cannot resolve '+binding.name.text);
   const from=specifier(file,target),values=byTarget.get(from)??[];values.push(binding.getText(originalSource));byTarget.set(from,values);
  }
  for(const [from,values]of byTarget)imports.push(`import type {${values.join(', ')}} from '${from}';`);
 }
 writes.set(target,imports.join('\n')+'\n'+body+'\n');
}
const backup='outputs/architecture-strict-20261028/recovery-contracts-backup';
for(const file of new Set([...writes.keys(),...whole.keys()]))if(fs.existsSync(file)){
 const saved=path.join(backup,file);fs.mkdirSync(path.dirname(saved),{recursive:true});fs.writeFileSync(saved,fs.readFileSync(file));
}
fs.writeFileSync('outputs/architecture-strict-20261028/recovery-contracts-plan.json',JSON.stringify({writes:[...writes].map(([file,text])=>({file,text})),remove:[...whole.keys()]}));
console.log(JSON.stringify({files:writes.size}));
