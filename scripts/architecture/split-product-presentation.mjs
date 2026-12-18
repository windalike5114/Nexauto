import fs from 'node:fs';
import ts from 'typescript';
const file='lib/product-content.ts',text=fs.readFileSync(file,'utf8');
const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
const declaration=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name.text==='productDetailContent');
const functions=[],builders=[];
let fallback='';
for(const statement of declaration.body.statements){
  if(ts.isIfStatement(statement)){
    const category=statement.expression.right.text;
    const name=category.replaceAll('-','_')+'ProductDetails';
    builders.push(`'${category}':${name}`);
    const body=statement.thenStatement.statements.map(node=>node.getText(source)).join('\n');
    functions.push(`function ${name}(product:Product):ProductDetails{\nconst databaseSections=product.detailSections;\n${body}\n}`);
  }else if(ts.isReturnStatement(statement))fallback=statement.getText(source);
}
functions.push(`function genericProductDetails(product:Product):ProductDetails{\nconst databaseSections=product.detailSections;\n${fallback}\n}`);
const replacement=`type ProductDetails={kicker:string;intro:string;highlights:string[];sections:Product['detailSections']};
const detailBuilders:Record<string,(product:Product)=>ProductDetails>={${builders.join(',')}};
export function productDetailContent(product:Product):ProductDetails{
return (detailBuilders[product.category]??genericProductDetails)(product);
}
${functions.join('\n\n')}`;
const result=text.slice(0,declaration.getStart())+replacement+text.slice(declaration.end);
const printer=ts.createPrinter({newLine:ts.NewLineKind.LineFeed});
fs.writeFileSync('outputs/architecture-strict-20261028/product-presentation-plan.json',JSON.stringify({text:printer.printFile(ts.createSourceFile('file.ts',result,ts.ScriptTarget.Latest,true))}));
