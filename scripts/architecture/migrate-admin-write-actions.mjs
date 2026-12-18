import fs from 'node:fs';
import ts from 'typescript';
const file='app/admin/actions.ts';let text=fs.readFileSync(file,'utf8').replaceAll('\r\n','\n');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
const bodies={
  updateFulfillmentAction:`const receipt=await writeAdminForm('fulfilment',formData);
revalidatePath('/admin');if(receipt.orderId)revalidatePath('/admin/orders/'+receipt.orderId);`,
  updateVariantAction:`const receipt=await writeAdminForm('variant',formData);
revalidateCatalogViews(receipt.productSlug);redirect(appRoute(buildAdminSuccessUrl('products','variant')));`,
  updateWiperSetAction:`const receipt=await writeAdminForm('wiper',formData);
revalidateCatalogViews();if(receipt.sku)revalidatePath('/wipers/'+receipt.sku);
redirect(appRoute(buildAdminSuccessUrl('products','wiper-set')));`,
  updateRearAddonAction:`await writeAdminForm('rear',formData);revalidateCatalogViews();redirect(appRoute(buildAdminSuccessUrl('products','rear-addon')));`,
  updateProductContentAction:`const receipt=await writeAdminForm('product',formData);
revalidateCatalogViews(receipt.productSlug);redirect(appRoute(buildAdminSuccessUrl('content','product-content')));`,
};
const edits=[];
for(const node of source.statements){
  if(ts.isFunctionDeclaration(node)&&bodies[node.name.text])edits.push({start:node.body.getStart(source),end:node.body.end,text:`{\n${bodies[node.name.text]}\n}`});
  if(ts.isFunctionDeclaration(node)&&['getAdminOrThrow','parseDetailSections'].includes(node.name.text))edits.push({start:node.getStart(source),end:node.end,text:''});
  if(ts.isVariableStatement(node)&&node.declarationList.declarations.some(decl=>decl.name.getText(source)==='fulfilmentStatuses'))edits.push({start:node.getStart(source),end:node.end,text:''});
}
for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
text=text.replace(/^import \{ createSupabaseAdminClient \}[^\n]+\n/m,'').replace(/^import \{ parseCommercialAdminForm \}[^\n]+\n/m,'')
  .replace('@/lib/queries/admin','@/src/infrastructure/di/admin-access')
  .replace('import {retryWebhook}',"import {writeAdminForm} from '@/src/infrastructure/di/admin-write';\nimport {retryWebhook}")
  .replace('  revalidatePath("/promotion");','  revalidatePath("/promotion");\n  revalidatePath("/specials");');
const printer=ts.createPrinter({newLine:ts.NewLineKind.LineFeed});
fs.writeFileSync('outputs/architecture-strict-20261028/admin-write-actions-plan.json',JSON.stringify({text:printer.printFile(ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true))}));
