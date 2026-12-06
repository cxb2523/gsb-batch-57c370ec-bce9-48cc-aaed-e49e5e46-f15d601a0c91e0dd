import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { coreProgram } from '../src/reference/extract.ts';

export type Schema = { [key: string]: unknown };
/** A type no value has, such as `ErrorBars<never>`: left out of a union, and a prop of it is not taken. */
const NEVER = Symbol('never');
type Form = Schema | typeof NEVER | undefined;

const ENTRY = 'schema-entry.ts';
const entry = `import type { Kinds } from './charts/build.js';
export type Shapes = {
  rows: readonly Record<string, any>[];
  columns: Record<string, readonly any[]>;
  numbers: readonly number[];
  pairs: readonly (readonly [unknown, unknown])[];
};
export type All = { [S in keyof Shapes]: Kinds<Shapes[S]> };
`;

const data: Record<string, Schema> = {
  rows: { type: ['array', 'null'], items: { type: 'object' } },
  columns: { type: ['object', 'null'], additionalProperties: { type: 'array' } },
  numbers: { type: ['array', 'null'], items: { type: ['number', 'null'] } },
  pairs: { type: ['array', 'null'], items: { type: 'array', minItems: 2, maxItems: 2 } },
};

const src = fileURLToPath(new URL('../../packages/core/src/', import.meta.url));
export const out = fileURLToPath(new URL('../../packages/core/schema.json', import.meta.url));
export const allowlist = fileURLToPath(new URL('./schema-props.txt', import.meta.url));

/** Core's src/ files, as coreProgram() takes them. */
export const coreSources = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter(f => f.endsWith('.ts'))
      .map(f => [f.split('\\').join('/'), readFileSync(src + f, 'utf8')]),
  );

/** Each kind and the props it takes, from lines of `prop kind kind…`, where `*` is every kind. */
function allowed(text: string, kinds: readonly string[]): Map<string, Set<string>> {
  const found = new Map(kinds.map(k => [k, new Set<string>()]));
  for (const line of text.split('\n').filter(l => l.trim())) {
    const [prop, ...on] = line.trim().split(/\s+/);
    if (!on.length) fail(`${prop} names no kind`);
    for (const k of on[0] === '*' ? kinds : on) (found.get(k) ?? fail(`${prop}: no kind ${k}`)).add(prop!);
  }
  return found;
}

export function generate(files: Readonly<Record<string, string>>, list: string): Schema {
  const program = coreProgram({ ...files, [ENTRY]: entry }, [ENTRY]);
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(`/core/${ENTRY}`)!;
  const problems = ts.getPreEmitDiagnostics(program, file);
  if (problems.length)
    fail(problems.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
  const exported = (name: string) =>
    checker.getDeclaredTypeOfSymbol(
      checker.getExportsOfModule(checker.getSymbolAtLocation(file)!).find(s => s.name === name)!,
    );
  const member = (t: ts.Type, name: string) => checker.getTypeOfSymbol(checker.getPropertyOfType(t, name)!);
  const shapeType = exported('Shapes');
  const shapes = checker.getPropertiesOfType(shapeType).map(s => s.name);
  const all = exported('All');
  const byShape = (shape: string) => member(all, shape);
  const kinds = checker.getPropertiesOfType(byShape(shapes[0]!)).map(s => s.name);
  const lists = allowed(list, kinds);

  // A property redeclared over an intersection has a comment per declaration; the last, the most specific, is kept.
  const describe = (s: ts.Symbol) => {
    const own = (s.declarations ?? [])
      .map(d =>
        ts.displayPartsToString(
          checker.getSymbolAtLocation(ts.getNameOfDeclaration(d)!)?.getDocumentationComment(checker),
        ),
      )
      .filter(Boolean);
    const text = (own.at(-1) ?? ts.displayPartsToString(s.getDocumentationComment(checker))).split(
      'ponytail:',
    )[0]!;
    const flat = text.replace(/\s+/g, ' ').trim();
    return flat ? { description: flat } : {};
  };

  const TYPED = /^(Big)?(Int|Uint|Float)\d+(Clamped)?Array$/;
  const convert = (kind: string, defs: Record<string, Schema>) => {
    const open = new Map<ts.Type, string>();
    const recursive = new Set<ts.Type>();
    const json = (t: ts.Type, where: string): Form => {
      const f = t.flags;
      if (f & ts.TypeFlags.Any) fail(`${where} is any`);
      if (f & ts.TypeFlags.Unknown) return {};
      if (f & (ts.TypeFlags.Never | ts.TypeFlags.Undefined | ts.TypeFlags.Void)) return NEVER;
      if (f & ts.TypeFlags.Null) return { type: 'null' };
      if (f & ts.TypeFlags.String) return { type: 'string' };
      if (f & ts.TypeFlags.Number) return { type: 'number' };
      if (f & ts.TypeFlags.Boolean) return { type: 'boolean' };
      if (t.isStringLiteral() || t.isNumberLiteral()) return { const: t.value };
      if (f & ts.TypeFlags.BooleanLiteral) return { const: t === checker.getTrueType() };
      if (t.isUnion()) return union(t.types.map(m => json(m, where)));
      // `false & YAxisProps`, from intersecting two `false | …` props, has no value of its own.
      if (t.isIntersection() && t.types.some(m => m.flags & ts.TypeFlags.BooleanLiteral)) return NEVER;
      if (!(f & ts.TypeFlags.Object) && !t.isIntersection()) fail(`${where} is ${checker.typeToString(t)}`);
      if (t.getCallSignatures().length) return undefined;
      const symbol = t.getSymbol()?.name ?? '';
      const name = t.aliasSymbol?.name ?? symbol;
      if (symbol === 'Date' || TYPED.test(symbol)) return undefined;
      if (checker.isTupleType(t)) {
        const items = checker
          .getTypeArguments(t as ts.TypeReference)
          .map((m, i) => json(m, `${where}[${i}]`));
        if (items.includes(NEVER)) return NEVER;
        if (items.some(i => !i)) return undefined;
        const min = ((t as ts.TypeReference).target as ts.TupleType).minLength;
        return { type: 'array', prefixItems: items, minItems: min, items: false };
      }
      if (checker.isArrayType(t) || symbol === 'ArrayLike') {
        const of = checker.getIndexTypeOfType(t, ts.IndexKind.Number)!;
        const items = json(of, `${where}[]`);
        return items && items !== NEVER ? { type: 'array', items } : items;
      }
      const ref = (n: string) => ({ $ref: `#/$defs/${kind}/$defs/${n}` });
      if (open.has(t)) {
        recursive.add(t);
        return ref(open.get(t)!);
      }
      open.set(t, name);
      const properties: Record<string, Schema> = {};
      const required: string[] = [];
      for (const p of checker.getPropertiesOfType(t)) {
        const s = json(checker.getTypeOfSymbol(p), `${where}.${p.name}`);
        const optional = !!(p.flags & ts.SymbolFlags.Optional);
        if (s === NEVER) {
          if (optional) continue;
          open.delete(t);
          return NEVER;
        }
        if (!s) {
          if (optional) continue;
          fail(`${where}.${p.name} is required and has no JSON form`);
        }
        properties[p.name] = { ...describe(p), ...s };
        if (!optional) required.push(p.name);
      }
      const index = checker.getIndexTypeOfType(t, ts.IndexKind.String);
      const rest = index ? json(index, `${where}[key]`) : undefined;
      open.delete(t);
      const object = {
        type: 'object',
        properties,
        ...(required.length && { required }),
        additionalProperties: rest ?? false,
      };
      if (!recursive.has(t)) return object;
      defs[name] = object;
      return ref(name);
    };
    return json;
  };

  const union = (members: Form[]): Form => {
    const some = members.filter((m): m is Schema => !!m && m !== NEVER);
    if (!some.length) return members.every(m => m === NEVER) ? NEVER : undefined;
    const consts = some.filter(m => 'const' in m && Object.keys(m).length === 1).map(m => m.const);
    let rest = some.filter(m => !('const' in m && Object.keys(m).length === 1));
    const both = consts.includes(true) && consts.includes(false);
    const values = consts.filter(c => !both || typeof c !== 'boolean');
    if (both) rest = [{ type: 'boolean' }, ...rest];
    const parts = [...(values.length > 1 ? [{ enum: values }] : values.map(c => ({ const: c }))), ...rest];
    const unique = [...new Map(parts.map(p => [JSON.stringify(p), p])).values()];
    return unique.length > 1 ? { anyOf: unique } : unique[0];
  };

  const kindSchema = (kind: string): Schema => {
    const listed = lists.get(kind)!;
    const defs: Record<string, Schema> = {};
    const json = convert(kind, defs);
    const types = shapes.map(s => ({ shape: s, type: member(byShape(s), kind) }));
    const shaped = types.some(t => t.type !== types[0]!.type);
    const branches = (shaped ? types : types.slice(0, 1)).flatMap(({ shape, type }) => {
      const props = checker.getPropertiesOfType(type);
      const declared = props.find(p => p.name === 'data');
      if (
        shaped &&
        !(declared && checker.isTypeAssignableTo(member(shapeType, shape), checker.getTypeOfSymbol(declared)))
      )
        return [];
      const properties: Record<string, Schema> = {};
      for (const p of props) {
        const where = `${kind}.${p.name}`;
        const optional = !!(p.flags & ts.SymbolFlags.Optional);
        if (!listed.has(p.name)) {
          if (!optional) fail(`${where} is required and not in the allowlist`);
          continue;
        }
        const s = shaped && p.name === 'data' ? data[shape]! : json(checker.getTypeOfSymbol(p), where);
        if (s === NEVER) continue;
        if (!s) fail(`${where} has no JSON form`);
        properties[p.name] = { ...describe(p), ...s };
      }
      return [properties];
    });
    const missing = [...listed].filter(p => !branches.some(b => p in b));
    if (missing.length) fail(`${kind} has no ${missing.join(', ')}`);
    const key = (s: Schema) => JSON.stringify(s);
    const common = Object.fromEntries(
      Object.entries(branches[0]!).filter(([name, s]) =>
        branches.every(b => b[name] && key(b[name]) === key(s)),
      ),
    );
    const own = branches.map(b =>
      Object.fromEntries(Object.entries(b).filter(([name]) => !(name in common))),
    );
    return {
      ...(Object.keys(defs).length && { $defs: defs }),
      type: 'object',
      properties: common,
      ...(own.some(b => Object.keys(b).length)
        ? { anyOf: own.map(properties => ({ type: 'object', properties })), unevaluatedProperties: false }
        : { additionalProperties: false }),
    };
  };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'swiftplot easy chart',
    description:
      'An easy chart from swiftplot/charts as JSON: its kind, such as `line` for lineChart(), and the props it takes. #/$defs/<kind> holds the props of one kind.',
    type: 'object',
    oneOf: kinds.map(k => ({
      type: 'object',
      properties: { chart: { const: k }, props: { $ref: `#/$defs/${k}` } },
      required: ['chart', 'props'],
      additionalProperties: false,
    })),
    $defs: Object.fromEntries(kinds.map(k => [k, kindSchema(k)])),
  };
}

function fail(message: string): never {
  throw new Error(`schema: ${message}`);
}

if (import.meta.main)
  writeFileSync(
    out,
    `${JSON.stringify(generate(coreSources(), readFileSync(allowlist, 'utf8')), null, 2)}\n`,
  );
