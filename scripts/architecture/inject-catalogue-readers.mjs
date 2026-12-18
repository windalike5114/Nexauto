import fs from 'node:fs';
import ts from 'typescript';

const changes = [];
const add = (path, text) => changes.push({path,text});
const read = path => fs.readFileSync(path,'utf8').replaceAll('\r\n','\n');
const domain = 'src/domain/storefront-read';
add(`${domain}/index.ts`, `import type {Category,Product,ProductAttributes,ProductVariant,WiperSet,WiperRearAddon} from '../storefront';
import type {BulbDetail} from '../bulbs';
export type CheckoutVariantRow = {
  id:string; product_id:string; sku:string; price:string|number; stock:number;
  attributes:Record<string,string|number>; active:boolean; product_name:string; category_slug:string;
};
export interface ProductReader {
  listCategories():Promise<Category[]>;
  listProducts(categorySlug?:string):Promise<Product[]>;
  getProductBySlug(slug:string):Promise<Product|null>;
  getProductAttributes(productId:string):Promise<ProductAttributes>;
  listProductVariants(productId:string):Promise<ProductVariant[]>;
  getVariantsByIds(variantIds:string[]):Promise<CheckoutVariantRow[]>;
}
export interface BulbReader {
  getBulbBySku(sku:string):Promise<BulbDetail|null>;
  listBulbCatalogProducts():Promise<Product[]>;
  listBulbCatalogSkus():Promise<string[]>;
  getBulbCheckoutVariantsBySkus(skus:string[]):Promise<CheckoutVariantRow[]>;
}
export interface WiperReader {
  getWiperSetByLengths(driverLengthIn:number,passengerLengthIn:number):Promise<WiperSet|null>;
  getWiperSetBySku(sku:string):Promise<WiperSet|null>;
  getWiperSetsByIds(ids:string[]):Promise<WiperSet[]>;
  getWiperRearAddonByLength(length:number|null):Promise<WiperRearAddon|null>;
  getWiperRearAddonById(id:string|null|undefined):Promise<WiperRearAddon|null>;
  getWiperRearAddonsByIds(ids:string[]):Promise<WiperRearAddon[]>;
  listWiperSets():Promise<WiperSet[]>;
}
`);
add('src/domain/bulbs/index.ts', read('lib/bulbs.ts'));
const functions = text => ts.createSourceFile('file.ts',text,ts.ScriptTarget.Latest,true).statements.filter(ts.isFunctionDeclaration);
let wiper = read('lib/queries/wiper-commerce.ts');
const pureNames = ['buildWiperFrontPairSku','isApprovedFrontPair','isApprovedWiperSet','parseWiperFrontPairSku','formatSkuLength'];
const pure = functions(wiper).filter(node=>pureNames.includes(node.name.text));
const constants = wiper.match(/const APPROVED_FRONT_WIPER_LENGTHS[^\n]+\nconst APPROVED_REAR_WIPER_LENGTHS[^\n]+/)[0];
add('src/domain/storefront-read/wiper-rules.ts', `import type {WiperSet} from '../storefront';\n${constants.replaceAll('const APPROVED','export const APPROVED')}\n`+pure.map(node=>node.getText().replace(/^(?:export )?function/,'export function')).join('\n\n')+'\n');
changes[0].text += "export {buildWiperFrontPairSku,isApprovedFrontPair,isApprovedWiperSet,parseWiperFrontPairSku,APPROVED_REAR_WIPER_LENGTHS} from './wiper-rules';\n";
for(const node of [...pure].reverse())wiper=wiper.slice(0,node.getStart())+wiper.slice(node.end);
wiper=wiper.replace(constants,'').replace(/  const \{inventoryRepository\}=await import\('@\/src\/infrastructure\/di\/inventory'\);/g,'  const inventoryRepository = deps.inventory;');
const specifications = [
  {name:'products',old:'lib/queries/catalog.ts',port:'ProductReader',factory:'makeProductReader',client:'getSupabaseOrThrow',
    dependencies:`database:()=>SupabaseClient; offers:(skus:string[])=>Promise<CommercialOffer[]>`,
    pre(text){
      const nodes=functions(text).filter(node=>node.name.text==='listAdminStock');
      for(const node of nodes.reverse())text=text.slice(0,node.getStart())+text.slice(node.end);
      text=text.replace(/const AdminStockRowRowsSchema[\s\S]*?(?=const CheckoutVariantRowRowsSchema)/,'');
      text=text.replace(/export type ProductRelation[^\n]+\nexport type AdminStockRow[^\n]+\nexport type CheckoutVariantRow[^\n]+\n/,'');
      text=text.replace(/  const \[\{getCommercialOffers\},\{commercialPresentation\}\] = await Promise\.all\(\[[\s\S]*?  \]\);/,'');
      text=text.replace('await getCommercialOffers(skus)','await deps.offers(skus)');
      text=text.replace('...commercialPresentation(offer).product',`price:offer.price,active:offer.productActive,visibilityStatus:offer.visibilityStatus,
      contentStatus:offer.contentStatus,commerceStatus:offer.commerceStatus,checkoutEnabled:offer.checkoutEnabled,purchasable:offer.purchasable`);
      return text.replace('ReturnType<typeof getSupabaseOrThrow>','SupabaseClient');
    },seed:['listCategories','listProducts','getProductBySlug','getProductAttributes','listProductVariants','getVariantsByIds','alignCommercialProducts']},
  {name:'bulbs',old:'lib/queries/bulb-catalog.ts',port:'BulbReader',factory:'makeBulbReader',client:'client',dependencies:'database:()=>SupabaseClient',
    pre:text=>text.replace(/import type \{ CheckoutVariantRow \} from [^\n]+\n/,'').replace('(data ?? []).map((row) => row.sku)',`z.array(z.object({sku:z.string()})).parse(data ?? []).map((row) => row.sku)`),
    seed:['visibleBulbs','getBulbBySku','listBulbCatalogProducts','listBulbCatalogSkus','getBulbCheckoutVariantsBySkus']},
  {name:'wipers',old:'lib/queries/wiper-commerce.ts',port:'WiperReader',factory:'makeWiperReader',client:'getSupabaseOrThrow',dependencies:'database:()=>SupabaseClient; inventory:Pick<InventoryRepository,"availability">',
    pre:()=>wiper,seed:['withSetInventory','withRearInventory','getWiperSetByLengths','getWiperSetBySku','getWiperSetsByIds','getWiperRearAddonByLength','getWiperRearAddonById','getWiperRearAddonsByIds','listWiperSets']},
];
for(const spec of specifications){
  let text=spec.pre(read(spec.old)).replace(/^import \{ createSupabaseServerClient \}[^\n]+\n/m,'');
  const clientNode=functions(text).find(node=>node.name.text===spec.client);
  text=text.slice(0,clientNode.getStart())+text.slice(clientNode.end);
  const nodes=functions(text),affected=new Set(spec.seed),exports=nodes.filter(node=>node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword));
  const edits=[];
  const source=ts.createSourceFile('file.ts',text,ts.ScriptTarget.Latest,true);
  function visit(node){
    if(ts.isFunctionDeclaration(node)&&affected.has(node.name?.text)){
      edits.push({start:node.parameters.pos,end:node.parameters.pos,text:`deps:Dependencies${node.parameters.length?', ':''}`});
      for(const mod of node.modifiers??[])if(mod.kind===ts.SyntaxKind.ExportKeyword)edits.push({start:mod.getStart(source),end:mod.end,text:''});
    }
    if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)){
      const name=node.expression.text;
      if(name===spec.client)edits.push({start:node.getStart(source),end:node.end,text:'deps.database()'});
      else if(affected.has(name))edits.push({start:node.arguments.pos,end:node.arguments.pos,text:`deps${node.arguments.length?', ':''}`});
    }
    ts.forEachChild(node,visit);
  }
  visit(source);
  for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  const wrappers=exports.map(node=>{
    const args=node.parameters.map(p=>p.name.getText()).join(', ');
    return `${node.name.text}:(${args})=>${node.name.text}(deps${args?', '+args:''})`;
  });
  const extras=spec.name==='products'?`import type {CommercialOffer} from '../../domain/commerce';\n`:spec.name==='wipers'?`import type {InventoryRepository} from '../../domain/inventory';
import {buildWiperFrontPairSku,isApprovedFrontPair,isApprovedWiperSet,parseWiperFrontPairSku,APPROVED_REAR_WIPER_LENGTHS} from '../../domain/storefront-read';\n`:'';
  add(`src/infrastructure/storefront-read/${spec.name}.ts`,`import type {SupabaseClient} from '@supabase/supabase-js';
import type {${spec.port},CheckoutVariantRow} from '../../domain/storefront-read';
${extras}type Dependencies={${spec.dependencies}};
${text}
export function ${spec.factory}(deps:Dependencies):${spec.port}{
  return {${wrappers.join(',\n')}};
}
`);
}
add('src/infrastructure/storefront-read/index.ts',"export {makeProductReader} from './products';\nexport {makeBulbReader} from './bulbs';\nexport {makeWiperReader} from './wipers';\n");
add('src/infrastructure/di/storefront-read/index.ts',`import {createSupabaseServerClient} from '../database';
import {inventoryRepository} from '../inventory';
import {commercialAccess} from '../commerce';
import {makeProductReader,makeBulbReader,makeWiperReader} from '../../storefront-read';
function database(){
  const client=createSupabaseServerClient();
  if(!client)throw new Error('Catalogue unavailable.');
  return client;
}
export const productReader=makeProductReader({database,offers:async skus=>{
  const result=await commercialAccess.offers(skus);
  if(!result.ok)throw new Error('Commercial catalogue unavailable.');
  return result.value;
}});
export const bulbReader=makeBulbReader({database});
export const wiperReader=makeWiperReader({database,inventory:inventoryRepository});
export const {listCategories,listProducts,getProductBySlug,getProductAttributes,listProductVariants,getVariantsByIds}=productReader;
export const {getBulbBySku,listBulbCatalogProducts,listBulbCatalogSkus,getBulbCheckoutVariantsBySkus}=bulbReader;
export const {getWiperSetByLengths,getWiperSetBySku,getWiperSetsByIds,getWiperRearAddonByLength,getWiperRearAddonById,getWiperRearAddonsByIds,listWiperSets}=wiperReader;
`);
const paths=fs.readdirSync('.',{recursive:true}).filter(path=>/^(app|components|lib|src|tests)[\\/].*\.(?:ts|tsx|mjs)$/.test(path));
const removed=new Set([...specifications.map(s=>s.old),'lib/bulbs.ts']);
for(const file of paths){
  const path=file.replaceAll('\\','/');if(removed.has(path))continue;
  const original=read(path);
  let text=original.replaceAll('@/lib/bulbs','@/src/domain/bulbs').replaceAll('../lib/bulbs','../src/domain/bulbs');
  text=text.replaceAll('../lib/queries/wiper-commerce','../src/domain/storefront-read');
  for(const name of ['catalog','bulb-catalog','wiper-commerce'])text=text.replaceAll(`@/lib/queries/${name}`,'@/src/infrastructure/di/storefront-read');
  if(path==='tests/catalog-publication-safety.test.mjs')text=text.replaceAll('lib/queries/catalog.ts','src/infrastructure/storefront-read/products.ts').replaceAll('lib/queries/wiper-commerce.ts','src/infrastructure/storefront-read/wipers.ts');
  if(text!==original)add(path,text);
}
// New files need the same domain import update.
for(const change of changes)change.text=change.text.replaceAll('@/lib/bulbs','@/src/domain/bulbs');
fs.writeFileSync('outputs/architecture-strict-20261028/catalogue-reader-plan.json',JSON.stringify({changes,removed:[...removed]}));
console.log({files:changes.length,retired:removed.size});
