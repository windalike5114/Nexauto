import fs from 'node:fs';
import ts from 'typescript';
const outputs=[];
function configure(text){
  return text.replaceAll('emailAddresses.support','config.support').replaceAll('emailAddresses.orders','config.orders')
    .replaceAll('emailSenders.orders','config.orderSender').replaceAll('emailSenders.website','config.websiteSender')
    .replaceAll('emailSenders.noreply','config.noReplySender').replaceAll('getSiteUrl()','config.siteUrl');
}
function layoutArguments(text){
  const source=ts.createSourceFile('message.ts',text,ts.ScriptTarget.Latest,true),edits=[];
  function visit(node){if(ts.isCallExpression(node)&&node.expression.getText(source)==='renderEmailLayout')edits.push(node.end-1);ts.forEachChild(node,visit);}
  visit(source);for(const position of edits.sort((a,b)=>b-a))text=text.slice(0,position)+',config'+text.slice(position);
  return text;
}
const imports=`import type {SendEmailInput} from '../../domain/mail';
import {escapeHtml,renderEmailLayout,renderRows,type EmailPresentation} from './layout';
`;
for(const [old,next,builder,type] of [
  ['order-confirmation','order-message','orderConfirmationMessage','OrderConfirmationEmailInput'],
  ['new-order-alert','new-order-message','newOrderAlertMessage','NewOrderAlertInput'],
]){
  const path=`lib/email/templates/${old}.ts`,text=fs.readFileSync(path,'utf8').replaceAll('\r\n','\n');
  const source=ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true);
  const parts=source.statements.filter(node=>!ts.isImportDeclaration(node)).map(node=>{
    if(ts.isFunctionDeclaration(node)&&node.modifiers?.some(mod=>mod.kind===ts.SyntaxKind.AsyncKeyword)){
      const statements=[...node.body.statements],call=statements.pop().expression.expression;
      return `export function ${builder}(input:${type},config:EmailPresentation):SendEmailInput{\n`+
        statements.map(statement=>statement.getText(source)).join('\n')+`\nreturn ${call.arguments[0].getText(source)};\n}`;
    }
    return node.getText(source);
  });
  outputs.push([`src/interface/email/${next}.ts`,layoutArguments(configure(`import {formatMoney} from '@/lib/catalog';\n${imports}${parts.join('\n\n')}`))]);
}
{
  const path='lib/email/templates/contact.ts',text=fs.readFileSync(path,'utf8').replaceAll('\r\n','\n');
  const source=ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true),type=source.statements.find(ts.isTypeAliasDeclaration);
  const fn=source.statements.find(ts.isFunctionDeclaration),statements=[...fn.body.statements],calls=[];
  for(let i=0;i<statements.length;i++)if(ts.isExpressionStatement(statements[i])&&ts.isAwaitExpression(statements[i].expression))calls.push(i);
  const first=statements[calls[0]].expression.expression.arguments[0].getText(source),second=statements[calls[1]].expression.expression.arguments[0].getText(source);
  const start=statements.slice(0,calls[0]).map(node=>node.getText(source)).join('\n').replace('new Date()','now');
  const between=statements.slice(calls[0]+1,calls[1]).map(node=>node.getText(source)).join('\n');
  const message=`${imports}${type.getText(source)}
export function contactEmailMessages(input:ContactEmailInput,config:EmailPresentation,now:Date):SendEmailInput[]{
  return [contactInternalMessage(input,config,now),contactConfirmationMessage(input,config)];
}
function contactInternalMessage(input:ContactEmailInput,config:EmailPresentation,now:Date):SendEmailInput{
${start}
return ${first};
}
function contactConfirmationMessage(input:ContactEmailInput,config:EmailPresentation):SendEmailInput{
const partOrSku=input.partOrSku?.trim();
${between}
return ${second};
}
`;
  outputs.push(['src/interface/email/contact-message.ts',layoutArguments(configure(message))]);
}
fs.writeFileSync('outputs/architecture-strict-20261028/email-messages-plan.json',JSON.stringify(outputs));
