import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {productionFiles} from '../check-architecture.mjs';
const root=process.cwd(),files=productionFiles(root),config=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
const options=ts.parseJsonConfigFileContent(config.config,ts.sys,root).options,program=ts.createProgram(files,options),checker=program.getTypeChecker();
const normalize=value=>value.replaceAll('\\','/'),writes=[],unsupported=[];
function schema(type,context,depth=0){
 if(depth>15)throw Error('Recursive row');
 if(type.flags&ts.TypeFlags.Any)throw Error('Unspecified any boundary');
 if(type.flags&ts.TypeFlags.TypeParameter)throw Error('Runtime parser required for generic type');
 if(type.flags&ts.TypeFlags.Unknown)return 'z.unknown()';
 if(type.flags&ts.TypeFlags.Undefined)return 'z.undefined()';
 if(type.flags&ts.TypeFlags.Null)return 'z.null()';
 if(type.flags&ts.TypeFlags.StringLiteral)return `z.literal(${JSON.stringify(type.value)})`;
 if(type.flags&ts.TypeFlags.NumberLiteral)return `z.literal(${type.value})`;
 if(type.flags&ts.TypeFlags.BooleanLiteral)return `z.literal(${type.intrinsicName})`;
 if(type.flags&ts.TypeFlags.String)return 'z.string()';
 if(type.flags&ts.TypeFlags.Number)return 'z.number()';
 if(type.flags&ts.TypeFlags.Boolean)return 'z.boolean()';
 if(type.isUnion()){
  const members=type.types;
  if(members.length===2&&members.every(member=>member.flags&ts.TypeFlags.BooleanLiteral))return 'z.boolean()';
  return `z.union([${members.map(member=>schema(member,context,depth+1)).join(',')}])`;
 }
 if(checker.isTupleType(type))return `z.tuple([${checker.getTypeArguments(type).map(member=>schema(member,context,depth+1)).join(',')}])`;
 if(checker.isArrayType(type))return `z.array(${schema(checker.getTypeArguments(type)[0],context,depth+1)})`;
 if(type.getCallSignatures().length)throw Error('Callable value is not database data');
 const index=type.getStringIndexType();
 const properties=type.getProperties();
 if(properties.length){
  const fields=properties.map(property=>{
   const value=checker.getTypeOfSymbolAtLocation(property,context),optional=Boolean(property.flags&ts.SymbolFlags.Optional);
   const typeValue=optional?checker.getNonOptionalType(value):value;
   const valueSchema=schema(typeValue,context,depth+1);
   return `${JSON.stringify(property.name)}:${valueSchema}${optional?'.optional()':''}`;
  });
  return `z.object({\n${fields.join(',\n')}\n})${index?'.catchall('+schema(index,context,depth+1)+')':''}`;
 }
 if(index)return `z.record(z.string(),${schema(index,context,depth+1)})`;
 throw Error('Unsupported row type '+checker.typeToString(type));
}
if(process.argv.includes('--refresh-codecs')){
 const prior=JSON.parse(fs.readFileSync('outputs/architecture-strict-20261028/database-row-validation-plan.json','utf8'));
 for(const {file}of prior.writes){
  const source=program.getSourceFile(file),edits=[];
  for(const statement of source.statements){
   if(!ts.isVariableStatement(statement))continue;
   for(const declaration of statement.declarationList.declarations){
    if(!declaration.type||!ts.isTypeReferenceNode(declaration.type)||declaration.type.typeName.getText(source)!=='z.ZodType'||!declaration.initializer)continue;
    const type=declaration.type.typeArguments[0];
    edits.push({start:declaration.initializer.getStart(source),end:declaration.initializer.end,text:schema(checker.getTypeAtLocation(type),type)});
   }
  }
  let text=source.text;for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
  writes.push({file,text});
 }
 fs.writeFileSync('outputs/architecture-strict-20261028/refreshed-database-codecs-plan.json',JSON.stringify(writes));
 console.log(JSON.stringify({refreshed:writes.length}));
 process.exit(0);
}
for(const file of files.filter(file=>/^(?:lib\/queries\/|lib\/infrastructure\/supabase\/)/.test(file))){
 const source=program.getSourceFile(file),edits=[],schemas=new Map(),names=new Set(source.text.match(/\b[A-Za-z_$][\w$]*\b/g));
 function visit(node){
  if(ts.isAsExpression(node)&&!ts.isAsExpression(node.parent)){
   const typeText=node.type.getText(source);
   if(['const','unknown','never'].includes(typeText)){ts.forEachChild(node,visit);return;}
   try{
    const type=checker.getTypeAtLocation(node.type),expression=node.expression;
    const code=schema(type,node.type);
    let entry=schemas.get(typeText);
    if(!entry){
     let name=(/^[\w]+(?:\[\])?$/.test(typeText)?typeText.replace('[]','Rows'):'databaseRow')+'Schema',index=1;
     while(names.has(name))name='databaseRowSchema'+index++;
     names.add(name);entry={name,code,typeText};schemas.set(typeText,entry);
    }
    let input=expression;
    while(ts.isAsExpression(input)||ts.isParenthesizedExpression(input))input=input.expression;
    edits.push({start:node.getStart(source),end:node.end,text:`${entry.name}.parse(${input.getText(source)})`});return;
   }catch(error){unsupported.push({file,line:source.getLineAndCharacterOfPosition(node.getStart(source)).line+1,type:typeText,reason:error.message});}
  }
  ts.forEachChild(node,visit);
 }
 visit(source);
 if(!edits.length)continue;
 const lastImport=source.statements.filter(ts.isImportDeclaration).at(-1);
 const declarations=[...schemas.values()].map(value=>`const ${value.name}:z.ZodType<${value.typeText}>=${value.code};`).join('\n');
 edits.push({start:lastImport?.end??0,end:lastImport?.end??0,text:`\n${source.text.match(/import\s*\{\s*z\s*\}\s*from\s*['"]zod['"]/) ? '' : "import {z} from 'zod';\n"}${declarations}\n`});
 let text=source.text;for(const edit of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,edit.start)+edit.text+text.slice(edit.end);
 const backup=path.join('outputs/architecture-strict-20261028/database-row-validation-backup',file);
 fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,fs.readFileSync(file));writes.push({file:normalize(file),text});
}
fs.writeFileSync('outputs/architecture-strict-20261028/database-row-validation-plan.json',JSON.stringify({writes,unsupported}));
console.log(JSON.stringify({files:writes.length,unsupported}));
