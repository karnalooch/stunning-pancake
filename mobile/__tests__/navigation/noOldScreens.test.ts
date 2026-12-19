/**
 * The new look never brings an old screen back. Read from the sources, so a screen
 * added later is covered without writing its name here.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../../src');
const parse = (code: string) => ts.createSourceFile('x.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const read = (file: string) => fs.readFileSync(file, 'utf8');
const rel = (file: string) => path.relative(SRC, file).replace(/\\/g, '/');
const resolve = (from: string, target: string) =>
  ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((end) => path.resolve(path.dirname(from), target) + end)
    .find((file) => fs.existsSync(file) && fs.statSync(file).isFile());

/** Every module a file takes in at run time: import, export from, require and import(). */
function modulesOf(code: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    let from: ts.Node | undefined;
    if (ts.isImportDeclaration(node)) from = node.importClause?.isTypeOnly ? undefined : node.moduleSpecifier;
    else if (ts.isExportDeclaration(node)) from = node.isTypeOnly ? undefined : node.moduleSpecifier;
    else if (ts.isCallExpression(node) && /^(require|import)$/.test(node.expression.getText())) from = node.arguments[0];
    if (from && ts.isStringLiteral(from)) found.push(from.text);
    ts.forEachChild(node, visit);
  };
  visit(parse(code));
  return found;
}

const isOld = (file: string) =>
  /^screens\/[^/]+$/.test(file) || /^(navigation\/ProductTabBar|components\/navigation\/StackScreenHeader)\./.test(file);

/** Old screens reached from a file, directly or through other files. */
function oldReachedFrom(start: string, code = read(start), seen = new Set<string>()): string[] {
  return modulesOf(code).flatMap((name) => {
    const file = name.startsWith('.') ? resolve(start, name) : undefined;
    if (!file || seen.has(file) || !/\.tsx?$/.test(file)) return [];
    seen.add(file);
    return isOld(rel(file)) ? [`${rel(start)} -> ${rel(file)}`] : oldReachedFrom(file, read(file), seen);
  });
}

const under = (dir: string): string[] =>
  fs.readdirSync(path.join(SRC, dir), { recursive: true })
    .map((name) => path.join(SRC, dir, String(name)))
    .filter((file) => /\.tsx?$/.test(file));
const NEW_LOOK = [...under('screens/alpine'), ...under('presentation'), path.join(SRC, 'navigation/AlpineTabBar.tsx')];

test('no file of the new look reaches an old screen', () => {
  expect(NEW_LOOK.length).toBeGreaterThan(15);
  expect(NEW_LOOK.flatMap((file) => oldReachedFrom(file))).toEqual([]);
});

test('the check itself sees an old screen, also through another file', () => {
  const file = path.join(SRC, 'screens/alpine/Example.tsx');
  expect(oldReachedFrom(file, "import { SettingsScreen } from '../SettingsScreen';")).toHaveLength(1);
  expect(oldReachedFrom(file, "const S = require('../CityHubScreen');")).toHaveLength(1);
  expect(oldReachedFrom(file, "export * from '../../bootstrap/NavigationShell';").length).toBeGreaterThan(1);
});

/** Ride and summary belong to another change; the gallery is not in production builds. */
const LEFT = ['ActiveRideHUDScreen', 'RideSummaryScreen', 'VisionGalleryScreen'];

/** Old screens the navigation shows without asking for the look first. */
function shownInNewLook(code: string): string[] {
  const source = parse(code);
  const old = new Set<string>();
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
    if (!/^\.\.\/(screens\/[^/]+|navigation\/ProductTabBar)$/.test(node.moduleSpecifier.text)) continue;
    const named = node.importClause?.namedBindings;
    if (named && ts.isNamedImports(named)) named.elements.forEach((e) => old.add(e.name.text));
  }
  const wrong: string[] = [];
  const visit = (node: ts.Node, legacyOnly: boolean) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isIdentifier(node) && old.has(node.text) && !legacyOnly && !LEFT.includes(node.text)) wrong.push(node.text);
    ts.forEachChild(node, (child) =>
      visit(
        child,
        legacyOnly ||
          (ts.isConditionalExpression(node) &&
            node.condition.getText() === "presentation === 'alpine'" &&
            child === node.whenFalse),
      ),
    );
  };
  visit(source, false);
  return [...new Set(wrong)];
}

test('the navigation shows old screens only in the old look', () => {
  const code = read(path.join(SRC, 'bootstrap/NavigationShell.tsx'));
  expect(shownInNewLook(code)).toEqual([]);
  // The same file without the choice of the look must fail.
  expect(shownInNewLook(code.replace(/presentation === 'alpine'/g, 'someFlag')).length).toBeGreaterThan(10);
});
