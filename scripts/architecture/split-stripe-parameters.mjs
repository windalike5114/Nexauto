import fs from 'node:fs';
import ts from 'typescript';
const file='lib/infrastructure/stripe/create-checkout-session.ts',text=fs.readFileSync(file,'utf8');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true),edits=[],helpers=[];
function visit(node){
  if(ts.isPropertyAssignment(node)&&['shipping_options','line_items'].includes(node.name.getText(source))){
    const property=node.name.getText(source),name=property==='shipping_options'?'buildStripeShippingOptions':'buildStripeLineItems';
    helpers.push(`function ${name}(input:StripeCheckoutSessionAdapterInput):NonNullable<Stripe.Checkout.SessionCreateParams['${property}']>{\nreturn ${node.initializer.getText(source)};\n}`);
    edits.push({start:node.initializer.getStart(source),end:node.initializer.end,text:`${name}(input)`});
  }
  ts.forEachChild(node,visit);
}
visit(source);
let next=text;for(const edit of edits.sort((a,b)=>b.start-a.start))next=next.slice(0,edit.start)+edit.text+next.slice(edit.end);
fs.writeFileSync('outputs/architecture-strict-20261028/stripe-parameters-plan.json',JSON.stringify({text:next+'\n'+helpers.join('\n\n')+'\n'}));
