import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, extname } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = resolve(process.cwd(), "src");

function walk(folder) {
    return readdirSync(folder).flatMap(name => {
        const full = join(folder, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
    });
}

const codeFiles = walk(root).filter(file => /\.(ts|tsx)$/.test(file));
const failures = [];

function resolveImport(current, specifier) {
    if (!specifier.startsWith("@/") && !specifier.startsWith(".")) return null;
    const base = specifier.startsWith("@/") ? join(root, specifier.slice(2)) : resolve(dirname(current), specifier);
    for (const possible of [base, `${base}.ts`, `${base}.tsx`, `${base}.css`, join(base, "index.ts"), join(base, "index.tsx")]) {
        if (existsSync(possible) && !statSync(possible).isDirectory()) return possible;
    }
    return false;
}

function symbolsIn(file) {
    const contents = readFileSync(file, "utf8");
    const parsed = ts.createSourceFile(file, contents, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const names = new Set();
    for (const statement of parsed.statements) {
        if (ts.isExportDeclaration(statement)) {
            for (const element of statement.exportClause?.elements || []) names.add(element.name.text);
            continue;
        }
        if (!statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
        if (statement.name?.text) names.add(statement.name.text);
        if (ts.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) if (declaration.name?.text) names.add(declaration.name.text);
        }
        if (ts.isExportDeclaration(statement)) {
            for (const element of statement.exportClause?.elements || []) names.add(element.name.text);
        }
    }
    return names;
}

let imports = 0;
for (const file of codeFiles) {
    const contents = readFileSync(file, "utf8");
    const syntax = ts.createSourceFile(file, contents, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const problem of syntax.parseDiagnostics) failures.push(`${file}: ${ts.flattenDiagnosticMessageText(problem.messageText, " ")}`);
    for (const node of syntax.statements) {
        if (!ts.isImportDeclaration(node)) continue;
        const target = resolveImport(file, node.moduleSpecifier.text);
        if (target === false) {
            failures.push(`${file}: missing ${node.moduleSpecifier.text}`);
            continue;
        }
        if (!target || extname(target) === ".css") continue;
        imports++;
        if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
            const symbols = symbolsIn(target);
            for (const named of node.importClause.namedBindings.elements) {
                const name = named.propertyName?.text || named.name.text;
                if (!symbols.has(name)) failures.push(`${file}: ${name} is not exported by ${target}`);
            }
        }
    }
}
for (const failure of failures) console.error(failure);
if (failures.length) process.exit(1);
console.log(`Parsed ${codeFiles.length} TypeScript files and resolved ${imports} internal imports.`);
