import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const normalized = value => value.replaceAll('\\', '/');
const layerOf = file => /^(?:src|lib)\/(domain|application|infrastructure|interface)\//.exec(file)?.[1];
const moduleOf = file => file.split('/').slice(0, 3).join('/');
const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed });

function imports(source) {
  const result = [];
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const runtime = ts.isImportDeclaration(node) ? !node.importClause?.isTypeOnly : !node.isTypeOnly;
      result.push({ specifier: node.moduleSpecifier.text, runtime });
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === 'require')) {
      const argument = node.arguments[0];
      result.push({ specifier: argument && ts.isStringLiteral(argument) ? argument.text : null, runtime: true });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}

function sdkConstructors(source) {
  const bindings = new Set();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    const clause = statement.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (/^(stripe|resend|svix)$/.test(specifier) && clause.name) bindings.add(clause.name.text);
    if (!clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) continue;
    for (const binding of clause.namedBindings.elements) {
      const imported = binding.propertyName?.text ?? binding.name.text;
      if (/^(?:createSupabase(?:Admin|Server|Browser)Client|serviceDatabase|createSessionClient)$/.test(imported)) bindings.add(binding.name.text);
      if (/^@supabase\//.test(specifier) && /^create(?:Client|ServerClient|BrowserClient)$/.test(imported)) bindings.add(binding.name.text);
      if (/^(resend|svix)$/.test(specifier) && /^(Resend|Webhook)$/.test(imported)) bindings.add(binding.name.text);
      if (/supabase(?:\/server|\/client)?$/.test(specifier) && /^create(?:Client|Supabase(?:Admin|Server|Browser)Client)$/.test(imported)) bindings.add(binding.name.text);
    }
  }
  return bindings;
}

function statementCount(body) {
  let count = 0;
  function visit(node) {
    if (ts.isStatement(node) && !ts.isBlock(node) && !ts.isEmptyStatement(node)) count++;
    ts.forEachChild(node,visit);
  }
  visit(body);
  return count;
}

function quality(source, file, errors) {
  const constructors = sdkConstructors(source);
  const report=(node,message)=>errors.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line+1}: ${message}`);
  function visit(node) {
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node) || node.kind === ts.SyntaxKind.AnyKeyword) {
      report(node,'unsafe assertion/any');
    }
    if (ts.isFunctionLike(node) && node.body) {
      const start = source.getLineAndCharacterOfPosition(node.getStart(source)).line;
      const end = source.getLineAndCharacterOfPosition(node.end).line;
      const formattedLines = printer.printNode(ts.EmitHint.Unspecified,node,source).split('\n').length;
      if (Math.max(end - start + 1,formattedLines,statementCount(node.body)) > 50) report(node,'function exceeds 50 lines');
    }
    if (['domain', 'application'].includes(layerOf(file)) && ts.isIdentifier(node) && ['fetch', 'process', 'Request', 'Response', 'NextResponse'].includes(node.text)) {
      errors.push(`${file}: framework/runtime global ${node.text}`);
    }
    if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && !file.startsWith('src/infrastructure/di/')) {
      const name = node.expression.getText(source);
      if (constructors.has(name) || ts.isNewExpression(node) && /(?:Repository|Service|Client|Adapter|Store)$/.test(name)) report(node,'concrete service constructed outside DI');
    }
    if(layerOf(file)==='application'&&ts.isThrowStatement(node))report(node,'application must return Result instead of throwing');
    if(layerOf(file)==='domain'&&(ts.isTypeAliasDeclaration(node)||ts.isInterfaceDeclaration(node))&&/(?:Dto|DTO|Response$|Public[A-Z])/.test(node.name.text))report(node,'transport DTO belongs in interface');
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function isResultContract(checker,type,depth=0){
  if(depth>3)return false;
  const awaited=checker.getAwaitedType(type)??type;
  const variants=awaited.isUnion()?awaited.types:[awaited];
  if(variants.every(value=>{
    const ok=checker.getPropertyOfType(value,'ok');
    if(!ok)return false;
    const marker=checker.typeToString(checker.getTypeOfSymbol(ok));
    return marker==='true'?Boolean(checker.getPropertyOfType(value,'value')):marker==='false'&&Boolean(checker.getPropertyOfType(value,'error'));
  }))return true;
  const calls=awaited.getCallSignatures();
  if(calls.length)return calls.every(signature=>isResultContract(checker,signature.getReturnType(),depth+1));
  const methods=awaited.getProperties().flatMap(property=>checker.getTypeOfSymbol(property).getCallSignatures());
  return methods.length>0&&methods.every(signature=>isResultContract(checker,signature.getReturnType(),depth+1));
}

function applicationContracts(checker,source,file,errors){
  if(layerOf(file)!=='application')return;
  for(const statement of source.statements){
    if(!statement.modifiers?.some(modifier=>modifier.kind===ts.SyntaxKind.ExportKeyword))continue;
    const declarations=ts.isVariableStatement(statement)?statement.declarationList.declarations:[statement];
    for(const declaration of declarations){
      if(!declaration.name||(!ts.isFunctionDeclaration(declaration)&&!ts.isVariableDeclaration(declaration)))continue;
      const type=checker.getTypeAtLocation(declaration.name);
      if(type.getCallSignatures().length&&!isResultContract(checker,type))errors.push(`${file}:${source.getLineAndCharacterOfPosition(declaration.getStart(source)).line+1}: application contract must return Result`);
    }
  }
}

function dependencyRule(file, target, specifier, errors) {
  const layer = layerOf(file), targetLayer = layerOf(target);
  if (/^(?:src\/)?components\//.test(file) && (targetLayer === 'infrastructure' || /^(?:@supabase\/supabase-js|stripe)$/.test(specifier)||/^(?:lib\/queries\/|lib\/server\/|utils\/supabase\/)/.test(target))) {
    errors.push(`${file}: component imports database infrastructure ${specifier}`);
  }
  if (!layer) return;
  if (layer === 'domain' && targetLayer !== 'domain') errors.push(`${file}: domain dependency ${specifier}`);
  if (layer === 'application' && !['application', 'domain'].includes(targetLayer)) errors.push(`${file}: application dependency ${specifier}`);
  if (layer === 'infrastructure' && !file.startsWith('src/infrastructure/di/') && ['application', 'interface'].includes(targetLayer)) errors.push(`${file}: infrastructure dependency ${specifier}`);
  if (layer === 'interface' && targetLayer === 'infrastructure') errors.push(`${file}: concrete dependency outside DI ${specifier}`);
  if (['interface', 'application', 'domain'].includes(layer) && !targetLayer && /(?:^@\/lib\/|(?:supabase|stripe|database))/.test(specifier)) errors.push(`${file}: legacy infrastructure escape ${specifier}`);
  if (targetLayer && moduleOf(file) !== moduleOf(target) && !file.startsWith('src/infrastructure/di/') && !/\/index\.tsx?$/.test(target)) {
    errors.push(`${file}: cross-module internal import ${specifier}`);
  }
}

function graphRules(graph, sources, errors) {
  const active = new Set(), done = new Set();
  function cycle(file) {
    if (active.has(file)) { errors.push(`${file}: dependency cycle`); return; }
    if (done.has(file)) return;
    active.add(file);
    for (const target of graph.get(file) ?? []) if (layerOf(target)) cycle(target);
    active.delete(file); done.add(file);
  }
  for (const file of sources.keys()) if (layerOf(file)) cycle(file);
  function client(file, seen) {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.startsWith('src/infrastructure/') || /import\s+['"]server-only['"]/.test(sources.get(file) ?? '')) errors.push(`${file}: server dependency reachable from client`);
    for (const target of graph.get(file) ?? []) client(target, seen);
  }
  for (const [file, source] of sources) if (/^\s*['"]use client['"]/.test(source)) client(file, new Set());
}

export function checkArchitecture(root, files) {
  const configFile = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
  if (configFile.error) throw new Error('Cannot read tsconfig');
  const options = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root).options;
  const program=ts.createProgram(files.map(file=>path.join(root,file)),options),checker=program.getTypeChecker();
  const errors = [], graph = new Map(), sources = new Map();
  for (const file of files) {
    const absolute = path.join(root, file), text = fs.readFileSync(absolute, 'utf8');
    const source = program.getSourceFile(absolute)??ts.createSourceFile(absolute, text, ts.ScriptTarget.Latest, true);
    sources.set(file, text);
    quality(source, file, errors);
    applicationContracts(checker,source,file,errors);
    const targets = [];
    for (const entry of imports(source)) {
      if (!entry.specifier) { if (layerOf(file)) errors.push(`${file}: nonliteral dynamic import`); continue; }
      const resolved = ts.resolveModuleName(entry.specifier, absolute, options, ts.sys).resolvedModule;
      const target = resolved ? normalized(path.relative(root, resolved.resolvedFileName)) : '';
      dependencyRule(file, target, entry.specifier, errors);
      if (layerOf(file) && !resolved && (entry.specifier.startsWith('.') || entry.specifier.startsWith('@/'))) errors.push(`${file}: unresolved import ${entry.specifier}`);
      if (entry.runtime && resolved && !resolved.isExternalLibraryImport) targets.push(target);
    }
    graph.set(file, targets);
  }
  graphRules(graph, sources, errors);
  return [...new Set(errors)];
}

function sourceFiles(root, directory) {
  if (!fs.existsSync(path.join(root, directory))) return [];
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const file = normalized(path.join(directory, entry.name));
    return entry.isDirectory() ? sourceFiles(root, file) : /\.[cm]?[jt]sx?$/.test(file) ? [file] : [];
  });
}

export function productionFiles(root) {
  const files = ['src', 'app', 'lib', 'components', 'utils'].flatMap(directory => sourceFiles(root, directory));
  if (fs.existsSync(path.join(root, 'middleware.ts'))) files.push('middleware.ts');
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const files = productionFiles(root);
  const errors = checkArchitecture(root, files);
  for (const error of errors) console.error(error);
  console.log(JSON.stringify({ files: files.length, errors: errors.length }));
  process.exitCode = errors.length ? 1 : 0;
}
