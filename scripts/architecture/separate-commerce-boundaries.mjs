import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';

const normalize=value=>value.replaceAll('\\','/');
const configuration=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
const options=ts.parseJsonConfigFileContent(configuration.config,ts.sys,process.cwd()).options;
const files=[...productionFiles(process.cwd()),...fs.readdirSync('tests').filter(file=>/\.(?:ts|mjs)$/.test(file)).map(file=>'tests/'+file),...fs.readdirSync('tests/helpers').filter(file=>file.endsWith('.ts')).map(file=>'tests/helpers/'+file)];
const program=ts.createProgram(files,options),checker=program.getTypeChecker();
const boundary='src/interface/commerce-validation';
const moves=new Map([
  ['lib/domain/cart/cart.schema.ts',boundary+'/cart.ts'],['lib/domain/cart/cart.adapters.ts',boundary+'/legacy-cart.ts'],
  ['lib/domain/pricing/pricing.schema.ts',boundary+'/pricing.ts'],['lib/domain/orders/order.schema.ts',boundary+'/orders.ts'],
  ['lib/domain/rewards/reward.schema.ts',boundary+'/rewards.ts'],['lib/domain/checkout/shipping-address.ts',boundary+'/shipping.ts'],
  ['lib/application/pricing/pricing-input.ts',boundary+'/pricing-input.ts'],['lib/application/checkout/checkout-request.schema.ts',boundary+'/checkout-request.ts'],
  ['lib/application/checkout/checkout.adapters.ts',boundary+'/checkout-request-parser.ts'],['lib/types.ts','src/domain/storefront/index.ts'],
]);
const pureTypes=new Map([
  ['lib/domain/cart/cart.types.ts','lib/domain/cart/cart.types.ts'],['lib/domain/pricing/pricing.types.ts','lib/domain/pricing/pricing.types.ts'],
  ['lib/domain/orders/order.types.ts','lib/domain/orders/order.types.ts'],['lib/domain/rewards/reward.types.ts','lib/domain/rewards/reward.types.ts'],
  ['lib/domain/checkout/shipping-address.ts','lib/domain/checkout/shipping-address.ts'],['lib/application/pricing/pricing-input.ts','lib/domain/pricing/input.ts'],
]);
const inferred=new Map(),writes=new Map(),printer=ts.createPrinter({newLine:ts.NewLineKind.LineFeed});
for(const [file,target] of pureTypes){
  const source=program.getSourceFile(file),definitions=[];
  for(const statement of source.statements){
    if(!ts.isTypeAliasDeclaration(statement))continue;
    inferred.set(file+':'+statement.name.text,target);
    const definition=checker.typeToString(checker.getTypeAtLocation(statement.name),statement,ts.TypeFormatFlags.InTypeAlias|ts.TypeFormatFlags.NoTruncation);
    if(/\bz\./.test(definition))throw Error('Unresolved validation type '+statement.name.text);
    definitions.push('export type '+statement.name.text+' = '+definition+';');
  }
  writes.set(target,definitions.join('\n')+'\n');
}
function destination(symbol){
  if(!symbol)return null;
  const actual=symbol.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(symbol):symbol;
  const declaration=actual.declarations?.[0];if(!declaration)return null;
  const file=normalize(path.relative(process.cwd(),declaration.getSourceFile().fileName));
  return inferred.get(file+':'+actual.name)??moves.get(file)??null;
}
function specifier(target,current){
  if(path.posix.dirname(target)===path.posix.dirname(current))return './'+path.posix.basename(target).replace(/\.tsx?$/,'');
  if(/^(?:src|lib)\/(?:domain|application|infrastructure|interface)\//.test(target))return '@/'+target.split('/').slice(0,3).join('/');
  return '@/'+target.replace(/\.tsx?$/,'');
}
for(const file of files){
  if(pureTypes.get(file)===file&&!moves.has(file))continue;
  const source=program.getSourceFile(file);if(!source)continue;
  const target=moves.get(file)??file,edits=[];
  for(const statement of source.statements){
    if(moves.has(file)&&ts.isTypeAliasDeclaration(statement)&&inferred.has(file+':'+statement.name.text)){
      const pure=inferred.get(file+':'+statement.name.text);
      edits.push({start:statement.getStart(source),end:statement.end,text:`import type {${statement.name.text}} from '${specifier(pure,target)}';`});continue;
    }
    if(!(ts.isImportDeclaration(statement)||ts.isExportDeclaration(statement))||!statement.moduleSpecifier)continue;
    const bindings=ts.isImportDeclaration(statement)?statement.importClause?.namedBindings:statement.exportClause;
    if(!bindings||(!ts.isNamedImports(bindings)&&!ts.isNamedExports(bindings)))continue;
    const groups=new Map();let changed=false;
    for(const binding of bindings.elements){
      const move=destination(checker.getSymbolAtLocation(binding.name));
      const sourcePath=move?specifier(move,target):statement.moduleSpecifier.text;
      if(move)changed=true;
      const entries=groups.get(sourcePath)??[];entries.push(binding.getText(source));groups.set(sourcePath,entries);
    }
    if(!changed)continue;
    const typeOnly=ts.isImportDeclaration(statement)?statement.importClause.isTypeOnly:statement.isTypeOnly;
    const operation=ts.isImportDeclaration(statement)?'import':'export';
    const text=[...groups].map(([sourcePath,entries])=>`${operation} ${typeOnly?'type ':''}{${entries.join(', ')}} from '${sourcePath}';`).join('\n');
    edits.push({start:statement.getStart(source),end:statement.end,text});
  }
  let text=source.text;
  for(const edit of edits.sort((left,right)=>right.start-left.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  if(target!==file||edits.length)writes.set(target,text);
}
const money='lib/domain/shared/money.ts';
writes.set(money,'export type CurrencyCode = "nzd";\nexport type MinorUnitAmount = number;\nexport function toMinorUnits(value:number){return Math.round(value*100);}\nexport function fromMinorUnits(value:number){return value/100;}\n');
writes.set(boundary+'/money.ts','import {z} from "zod";\nexport const CurrencyCodeSchema=z.literal("nzd");\nexport const MinorUnitAmountSchema=z.number().int().nonnegative();\n');
// Money schemas are relocated explicitly because their domain file also contains pure arithmetic.
for(const [file,text]of writes){
  if(file.startsWith(boundary))writes.set(file,text.replace(/import \{CurrencyCodeSchema, MinorUnitAmountSchema\} from '[^']+';/g,"import {CurrencyCodeSchema,MinorUnitAmountSchema} from './money';"));
}
writes.set('lib/domain/cart/index.ts',"export type * from './cart.types';\n");
writes.set('lib/domain/pricing/index.ts',"export {pricingRules} from './pricing.rules';\nexport {PricingError,safePricingErrorMessage} from './pricing.errors';\nexport type * from './pricing.types';\nexport type * from './input';\n");
writes.set('lib/domain/orders/index.ts',"export type * from './order.types';\n");
writes.set('lib/domain/rewards/index.ts',"export type * from './reward.types';\n");
writes.set('lib/domain/checkout/index.ts',"export type {CheckoutShippingAddress} from './shipping-address';\n");
writes.set('lib/domain/shared/index.ts',fs.readFileSync('lib/domain/shared/index.ts','utf8').replace(/^export \{ (?:CurrencyCodeSchema|MinorUnitAmountSchema) \}[^\n]*\n/gm,''));
const exports=[...moves.values()].filter(file=>file.startsWith(boundary)).map(file=>`export * from './${path.posix.basename(file,'.ts')}';`);
writes.set(boundary+'/index.ts',exports.join('\n')+"\nexport {CurrencyCodeSchema,MinorUnitAmountSchema} from './money';\n");
const backup='outputs/architecture-strict-20261028/commerce-boundaries-backup';
for(const file of new Set([...writes.keys(),...moves.keys()]))if(fs.existsSync(file)){
  const saved=path.join(backup,file);fs.mkdirSync(path.dirname(saved),{recursive:true});fs.writeFileSync(saved,fs.readFileSync(file));
}
const plan=[];
for(const [file,text]of writes){
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  plan.push({file,text:printer.printFile(source)});
}
fs.writeFileSync('outputs/architecture-strict-20261028/commerce-boundaries-plan.json',JSON.stringify({writes:plan,remove:[...moves.keys()].filter(file=>!writes.has(file))}));
console.log(JSON.stringify({written:writes.size,moved:moves.size}));
