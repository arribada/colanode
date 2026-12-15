// Board variables and the small formula language behind {{…}} tokens: a
// whiteboard keeps a table of named values, and any label can show a value
// computed from them, so a figure typed once updates everywhere it appears.
//
// Shared by the canvas and the server's MCP tools so both compute the same
// result. Pure and synchronous: no DOM, no I/O.

export type FormulaValue = number | string | boolean;

export type FormulaResult =
  | { ok: true; value: FormulaValue }
  | { ok: false; error: 'ERR' | 'CYCLE'; reason: string };

export interface BoardVariableInput {
  name: string;
  value?: number | string;
  expression?: string;
  unit?: string;
  note?: string;
}

// Letters, digits and underscore, not starting with a digit. Compared without
// regard to case, so `Cost` and `cost` are the same variable.
export const BOARD_VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const isValidBoardVariableName = (name: string): boolean =>
  BOARD_VARIABLE_NAME.test(name);

export const boardVariableKey = (name: string): string =>
  name.trim().toLowerCase();

// ---------------------------------------------------------------------------
// Tokeniser
// ---------------------------------------------------------------------------

type Token =
  | { t: 'num'; v: number; at: number }
  | { t: 'str'; v: string; at: number }
  | { t: 'id'; v: string; at: number }
  | { t: 'op'; v: string; at: number };

export class FormulaSyntaxError extends Error {}

const tokenise = (src: string): Token[] => {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) {
        throw new FormulaSyntaxError(`unexpected "${c}" at ${i + 1}`);
      }
      tokens.push({ t: 'num', v: Number(m[0]), at: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      tokens.push({ t: 'id', v: m[0], at: i });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1);
      if (end < 0) {
        throw new FormulaSyntaxError(`unclosed text starting at ${i + 1}`);
      }
      tokens.push({ t: 'str', v: src.slice(i + 1, end), at: i });
      i = end + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['<=', '>=', '!=', '<>', '=='].includes(two)) {
      tokens.push({
        t: 'op',
        v: two === '<>' ? '!=' : two === '==' ? '=' : two,
        at: i,
      });
      i += 2;
      continue;
    }
    if ('+-*/(),%<>='.includes(c)) {
      tokens.push({ t: 'op', v: c, at: i });
      i++;
      continue;
    }
    throw new FormulaSyntaxError(`unexpected "${c}" at ${i + 1}`);
  }
  return tokens;
};

// ---------------------------------------------------------------------------
// Parser (precedence climbing) → AST
// ---------------------------------------------------------------------------

export type FormulaNode =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'var'; name: string }
  | { k: 'neg'; e: FormulaNode }
  | { k: 'pct'; e: FormulaNode }
  | { k: 'bin'; op: string; a: FormulaNode; b: FormulaNode }
  | { k: 'call'; fn: string; args: FormulaNode[] };

const FUNCTIONS = ['round', 'min', 'max', 'sum', 'if', 'abs', 'floor', 'ceil'];

const parseTokens = (tokens: Token[], src: string): FormulaNode => {
  let pos = 0;
  const peek = () => tokens[pos];
  const where = () => {
    const tok = tokens[pos];
    return tok ? `at ${tok.at + 1}` : 'at the end';
  };
  const isOp = (v: string) => {
    const tok = peek();
    return tok?.t === 'op' && tok.v === v;
  };
  const expect = (v: string) => {
    if (!isOp(v)) {
      throw new FormulaSyntaxError(`expected "${v}" ${where()}`);
    }
    pos++;
  };

  const comparison = (): FormulaNode => {
    const a = additive();
    const tok = peek();
    if (tok?.t === 'op' && ['<', '<=', '>', '>=', '=', '!='].includes(tok.v)) {
      pos++;
      return { k: 'bin', op: tok.v, a, b: additive() };
    }
    return a;
  };
  const additive = (): FormulaNode => {
    let a = multiplicative();
    for (;;) {
      const tok = peek();
      if (tok?.t === 'op' && (tok.v === '+' || tok.v === '-')) {
        pos++;
        a = { k: 'bin', op: tok.v, a, b: multiplicative() };
      } else {
        return a;
      }
    }
  };
  const multiplicative = (): FormulaNode => {
    let a = unary();
    for (;;) {
      const tok = peek();
      if (tok?.t === 'op' && (tok.v === '*' || tok.v === '/')) {
        pos++;
        a = { k: 'bin', op: tok.v, a, b: unary() };
      } else {
        return a;
      }
    }
  };
  const unary = (): FormulaNode => {
    if (isOp('-')) {
      pos++;
      return { k: 'neg', e: unary() };
    }
    if (isOp('+')) {
      pos++;
      return unary();
    }
    let e = primary();
    while (isOp('%')) {
      pos++;
      e = { k: 'pct', e };
    }
    return e;
  };
  const primary = (): FormulaNode => {
    const tok = peek();
    if (!tok) {
      throw new FormulaSyntaxError(
        src.trim() ? 'the formula ends too early' : 'the formula is empty'
      );
    }
    pos++;
    if (tok.t === 'num') {
      return { k: 'num', v: tok.v };
    }
    if (tok.t === 'str') {
      return { k: 'str', v: tok.v };
    }
    if (tok.t === 'id') {
      if (isOp('(')) {
        const fn = tok.v.toLowerCase();
        if (!FUNCTIONS.includes(fn)) {
          throw new FormulaSyntaxError(`unknown function "${tok.v}"`);
        }
        pos++;
        const args: FormulaNode[] = [];
        if (!isOp(')')) {
          args.push(comparison());
          while (isOp(',')) {
            pos++;
            args.push(comparison());
          }
        }
        expect(')');
        return { k: 'call', fn, args };
      }
      return { k: 'var', name: tok.v };
    }
    if (tok.v === '(') {
      const e = comparison();
      expect(')');
      return e;
    }
    throw new FormulaSyntaxError(`unexpected "${tok.v}" at ${tok.at + 1}`);
  };

  const node = comparison();
  if (pos < tokens.length) {
    throw new FormulaSyntaxError(
      `unexpected "${String(tokens[pos]!.v)}" ${where()}`
    );
  }
  return node;
};

const parseCache = new Map<string, FormulaNode | FormulaSyntaxError>();

/** Parses a formula, throwing FormulaSyntaxError with a readable reason. */
export const parseFormula = (src: string): FormulaNode => {
  let hit = parseCache.get(src);
  if (hit === undefined) {
    try {
      hit = parseTokens(tokenise(src), src);
    } catch (e) {
      if (!(e instanceof FormulaSyntaxError)) {
        throw e;
      }
      hit = e;
    }
    if (parseCache.size > 2000) {
      parseCache.clear();
    }
    parseCache.set(src, hit);
  }
  if (hit instanceof FormulaSyntaxError) {
    throw hit;
  }
  return hit;
};

/** The syntax error of a formula, or null when it parses. */
export const formulaSyntaxError = (src: string): string | null => {
  try {
    parseFormula(src);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

/** Variable names a formula reads, as written, without duplicates. */
export const formulaVariables = (src: string): string[] => {
  let node: FormulaNode;
  try {
    node = parseFormula(src);
  } catch {
    return [];
  }
  const seen = new Map<string, string>();
  const walk = (n: FormulaNode) => {
    switch (n.k) {
      case 'var':
        if (!seen.has(boardVariableKey(n.name))) {
          seen.set(boardVariableKey(n.name), n.name);
        }
        break;
      case 'neg':
      case 'pct':
        walk(n.e);
        break;
      case 'bin':
        walk(n.a);
        walk(n.b);
        break;
      case 'call':
        n.args.forEach(walk);
        break;
    }
  };
  walk(node);
  return [...seen.values()];
};

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

class EvalError extends Error {
  constructor(
    message: string,
    readonly kind: 'ERR' | 'CYCLE' = 'ERR'
  ) {
    super(message);
  }
}

const num = (v: FormulaValue, what: string): number => {
  if (typeof v === 'number') {
    return v;
  }
  if (typeof v === 'boolean') {
    return v ? 1 : 0;
  }
  throw new EvalError(`${what} is text, not a number`);
};

const truthy = (v: FormulaValue): boolean =>
  typeof v === 'string' ? v.length > 0 : typeof v === 'number' ? v !== 0 : v;

const describe = (n: FormulaNode): string =>
  n.k === 'var' ? `"${n.name}"` : n.k === 'str' ? `"${n.v}"` : 'a value';

type Lookup = (name: string) => FormulaResult;

const evalNode = (n: FormulaNode, lookup: Lookup): FormulaValue => {
  switch (n.k) {
    case 'num':
      return n.v;
    case 'str':
      return n.v;
    case 'var': {
      const r = lookup(n.name);
      if (!r.ok) {
        throw new EvalError(r.reason, r.error);
      }
      return r.value;
    }
    case 'neg':
      return -num(evalNode(n.e, lookup), describe(n.e));
    case 'pct':
      return num(evalNode(n.e, lookup), describe(n.e)) / 100;
    case 'bin': {
      const a = evalNode(n.a, lookup);
      const b = evalNode(n.b, lookup);
      switch (n.op) {
        case '+':
          return num(a, describe(n.a)) + num(b, describe(n.b));
        case '-':
          return num(a, describe(n.a)) - num(b, describe(n.b));
        case '*':
          return num(a, describe(n.a)) * num(b, describe(n.b));
        case '/': {
          const d = num(b, describe(n.b));
          if (d === 0) {
            throw new EvalError('division by zero');
          }
          return num(a, describe(n.a)) / d;
        }
        case '=':
          return typeof a === 'string' || typeof b === 'string'
            ? String(a).toLowerCase() === String(b).toLowerCase()
            : num(a, '') === num(b, '');
        case '!=':
          return typeof a === 'string' || typeof b === 'string'
            ? String(a).toLowerCase() !== String(b).toLowerCase()
            : num(a, '') !== num(b, '');
        case '<':
          return num(a, describe(n.a)) < num(b, describe(n.b));
        case '<=':
          return num(a, describe(n.a)) <= num(b, describe(n.b));
        case '>':
          return num(a, describe(n.a)) > num(b, describe(n.b));
        case '>=':
          return num(a, describe(n.a)) >= num(b, describe(n.b));
      }
      throw new EvalError(`unknown operator ${n.op}`);
    }
    case 'call': {
      const args = n.args;
      const count = (min: number, max: number) => {
        if (args.length < min || args.length > max) {
          throw new EvalError(
            min === max
              ? `${n.fn}() takes ${min} argument${min === 1 ? '' : 's'}`
              : `${n.fn}() takes ${min} to ${max} arguments`
          );
        }
      };
      switch (n.fn) {
        case 'if': {
          count(3, 3);
          // Only the branch taken is computed, so the other may divide by
          // zero without breaking the result.
          return truthy(evalNode(args[0]!, lookup))
            ? evalNode(args[1]!, lookup)
            : evalNode(args[2]!, lookup);
        }
        case 'round': {
          count(1, 2);
          const x = num(evalNode(args[0]!, lookup), describe(args[0]!));
          const d = args[1]
            ? num(evalNode(args[1], lookup), 'the decimals')
            : 0;
          const f = 10 ** Math.max(0, Math.min(10, Math.round(d)));
          return Math.round(x * f) / f;
        }
        case 'abs':
        case 'floor':
        case 'ceil': {
          count(1, 1);
          const x = num(evalNode(args[0]!, lookup), describe(args[0]!));
          return Math[n.fn](x);
        }
        case 'min':
        case 'max':
        case 'sum': {
          if (args.length === 0) {
            throw new EvalError(`${n.fn}() needs at least one value`);
          }
          const xs = args.map((a) => num(evalNode(a, lookup), describe(a)));
          return n.fn === 'sum'
            ? xs.reduce((s, x) => s + x, 0)
            : Math[n.fn](...xs);
        }
      }
      throw new EvalError(`unknown function "${n.fn}"`);
    }
  }
};

/** Evaluates one formula against a variable lookup. Never throws. */
export const evaluateFormula = (src: string, lookup: Lookup): FormulaResult => {
  try {
    const value = evalNode(parseFormula(src), lookup);
    if (typeof value === 'number' && !Number.isFinite(value)) {
      return {
        ok: false,
        error: 'ERR',
        reason: 'the result is not a finite number',
      };
    }
    return { ok: true, value };
  } catch (e) {
    if (e instanceof EvalError) {
      return { ok: false, error: e.kind, reason: e.message };
    }
    if (e instanceof FormulaSyntaxError) {
      return { ok: false, error: 'ERR', reason: e.message };
    }
    throw e;
  }
};

// ---------------------------------------------------------------------------
// Variable table
// ---------------------------------------------------------------------------

export interface FormulaContext {
  /** Result of a variable by name (any case). */
  lookup: Lookup;
  /** Result per variable key (lower-cased name). */
  results: ReadonlyMap<string, FormulaResult>;
  /** Unit per variable key, when one is set. */
  units: ReadonlyMap<string, string>;
}

/**
 * Computes every variable once. A variable defined from itself, directly or
 * through others, is #CYCLE; one that merely reads a cyclic variable is #ERR
 * and says which one.
 */
export const createFormulaContext = (
  variables: Iterable<BoardVariableInput>
): FormulaContext => {
  const defs = new Map<string, BoardVariableInput>();
  const duplicates = new Set<string>();
  const units = new Map<string, string>();
  for (const v of variables) {
    const key = boardVariableKey(v.name ?? '');
    if (!key) {
      continue;
    }
    if (defs.has(key)) {
      duplicates.add(key);
    }
    defs.set(key, v);
    if (v.unit) {
      units.set(key, v.unit);
    }
  }

  // Cycle members first (Tarjan's strongly connected components): what is
  // left is a DAG, so the evaluation below cannot recurse forever.
  const deps = new Map<string, string[]>();
  for (const [key, def] of defs) {
    const expr = def.expression?.trim();
    deps.set(
      key,
      expr
        ? formulaVariables(expr)
            .map(boardVariableKey)
            .filter((k) => defs.has(k))
        : []
    );
  }
  const inCycle = new Set<string>();
  const order = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let counter = 0;
  const strongConnect = (v: string) => {
    order.set(v, counter);
    low.set(v, counter);
    counter++;
    stack.push(v);
    onStack.add(v);
    for (const w of deps.get(v) ?? []) {
      if (!order.has(w)) {
        strongConnect(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, order.get(w)!));
      }
    }
    if (low.get(v) === order.get(v)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1 || (deps.get(v) ?? []).includes(v)) {
        component.forEach((k) => inCycle.add(k));
      }
    }
  };
  for (const key of defs.keys()) {
    if (!order.has(key)) {
      strongConnect(key);
    }
  }

  const results = new Map<string, FormulaResult>();
  const resolve = (name: string): FormulaResult => {
    const key = boardVariableKey(name);
    const done = results.get(key);
    if (done) {
      return done;
    }
    const def = defs.get(key);
    if (!def) {
      return { ok: false, error: 'ERR', reason: `unknown variable "${name}"` };
    }
    let result: FormulaResult;
    if (inCycle.has(key)) {
      result = {
        ok: false,
        error: 'CYCLE',
        reason: `"${def.name}" is defined from itself`,
      };
    } else if (duplicates.has(key)) {
      result = {
        ok: false,
        error: 'ERR',
        reason: `two variables are named "${def.name}"`,
      };
    } else if (def.expression !== undefined && def.expression.trim() !== '') {
      result = evaluateFormula(def.expression, resolve);
      // Reading a variable that is in a cycle does not make this one part
      // of it: it is simply wrong, and says why.
      if (!result.ok && result.error === 'CYCLE') {
        result = { ok: false, error: 'ERR', reason: result.reason };
      }
    } else if (def.value === undefined || def.value === '') {
      result = {
        ok: false,
        error: 'ERR',
        reason: `"${def.name}" has no value`,
      };
    } else {
      result = { ok: true, value: def.value };
    }
    results.set(key, result);
    return result;
  };
  for (const key of defs.keys()) {
    resolve(key);
  }

  const lookup: Lookup = (name) =>
    results.get(boardVariableKey(name)) ?? {
      ok: false,
      error: 'ERR',
      reason: `unknown variable "${name}"`,
    };
  return { lookup, results, units };
};

export const EMPTY_FORMULA_CONTEXT: FormulaContext = createFormulaContext([]);

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export interface FormulaFormat {
  unit?: string;
  decimals?: number;
}

const CURRENCY = /^[£$€¥₹]$/;
const SCALED = /^([kKM])([£$€¥₹]?)$/;

/**
 * `| £, 0` → "£1,250"; `| k£, 1` → "1.3k£"; `| %, 0` → "30%"; `| kg` →
 * "12 kg". Without decimals a number keeps up to two.
 */
export const formatFormulaValue = (
  value: FormulaValue,
  format: FormulaFormat = {}
): string => {
  const unit = format.unit?.trim() ?? '';
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }
  if (typeof value === 'string') {
    return unit ? `${value} ${unit}` : value;
  }
  let x = value;
  let prefix = '';
  let suffix = '';
  if (unit === '%') {
    x *= 100;
    suffix = '%';
  } else if (SCALED.test(unit)) {
    x /= unit[0] === 'M' ? 1e6 : 1e3;
    suffix = unit;
  } else if (CURRENCY.test(unit)) {
    prefix = unit;
  } else if (unit) {
    suffix = ` ${unit}`;
  }
  const d = format.decimals;
  const text = Math.abs(x).toLocaleString('en-US', {
    minimumFractionDigits: d ?? 0,
    maximumFractionDigits: d ?? 2,
  });
  // -0 after rounding reads as 0.
  const negative = x < 0 && Number(text.replace(/,/g, '')) !== 0;
  return `${negative ? '-' : ''}${prefix}${text}${suffix}`;
};

/** Reads the part after `|`: "£, 0", "k£", "2", "%, 1". */
export const parseFormulaFormat = (spec: string): FormulaFormat => {
  const parts = spec.split(',').map((p) => p.trim());
  const format: FormulaFormat = {};
  if (parts.length === 1 && /^\d+$/.test(parts[0]!)) {
    format.decimals = Number(parts[0]);
    return format;
  }
  if (parts[0]) {
    format.unit = parts[0];
  }
  if (parts[1] && /^\d+$/.test(parts[1])) {
    format.decimals = Math.min(10, Number(parts[1]));
  }
  return format;
};

// ---------------------------------------------------------------------------
// {{…}} tokens in text
// ---------------------------------------------------------------------------

export interface FormulaToken {
  raw: string;
  expression: string;
  format?: string;
  display: string;
  ok: boolean;
  reason?: string;
  variables: string[];
}

const TOKEN = /\{\{([\s\S]*?)\}\}/g;

export const hasFormulaTokens = (text: string | undefined): boolean =>
  !!text && text.includes('{{') && /\{\{[\s\S]*?\}\}/.test(text);

// The expression language has no `|`, so the first one outside quotes starts
// the format.
const splitFormat = (inner: string): [string, string | undefined] => {
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i]!;
    if (quote) {
      if (c === quote) {
        quote = null;
      }
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '|') {
      return [inner.slice(0, i), inner.slice(i + 1)];
    }
  }
  return [inner, undefined];
};

/**
 * Replaces each {{expression | format}} with its value. A token that cannot
 * be computed shows #ERR (with the reason in `tokens`) and the rest of the
 * text is untouched.
 */
export const renderFormulaText = (
  text: string,
  ctx: FormulaContext
): { text: string; tokens: FormulaToken[] } => {
  const tokens: FormulaToken[] = [];
  const out = text.replace(TOKEN, (raw, inner: string) => {
    const [expression, format] = splitFormat(inner);
    const result = evaluateFormula(expression, ctx.lookup);
    const token: FormulaToken = {
      raw,
      expression: expression.trim(),
      ...(format !== undefined ? { format: format.trim() } : {}),
      display: result.ok
        ? formatFormulaValue(
            result.value,
            format !== undefined ? parseFormulaFormat(format) : {}
          )
        : '#ERR',
      ok: result.ok,
      ...(result.ok ? {} : { reason: result.reason }),
      variables: formulaVariables(expression),
    };
    tokens.push(token);
    return token.display;
  });
  return { text: out, tokens };
};

/** Syntax problems of the tokens in a text, one line each. */
export const formulaTokenSyntaxErrors = (text: string): string[] => {
  const errors: string[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const [expression] = splitFormat(m[1]!);
    const err = formulaSyntaxError(expression);
    if (err) {
      errors.push(`${m[0]}: ${err}`);
    }
  }
  return errors;
};

/** One tooltip line per token: what it computes and from which values. */
export const describeFormulaTokens = (
  tokens: FormulaToken[],
  ctx: FormulaContext
): string =>
  tokens
    .map((t) => {
      const head = `${t.expression}${t.format ? ` | ${t.format}` : ''} → ${
        t.ok ? t.display : `#ERR: ${t.reason}`
      }`;
      const vars = t.variables
        .map((name) => {
          const r = ctx.lookup(name);
          return `${name} = ${r.ok ? formatFormulaValue(r.value) : `#${r.error}`}`;
        })
        .join(', ');
      return vars ? `${head}\n   ${vars}` : head;
    })
    .join('\n');

// ---------------------------------------------------------------------------
// Data-bound geometry
// ---------------------------------------------------------------------------

export interface BoundBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The box of an element whose width or height comes from a formula. Height
 * grows upward from the bottom edge, so bars standing on one baseline stay
 * on it; width grows rightward from the left edge. A formula that fails or
 * gives no number leaves that side as stored.
 */
export const resolveBoundBox = (
  box: BoundBox,
  bind: { bindW?: string; bindH?: string },
  ctx: FormulaContext
): BoundBox & { errors: string[] } => {
  const errors: string[] = [];
  const size = (src: string | undefined, label: string): number | undefined => {
    if (!src || !src.trim()) {
      return undefined;
    }
    const r = evaluateFormula(src, ctx.lookup);
    if (!r.ok) {
      errors.push(`${label}: ${r.reason}`);
      return undefined;
    }
    if (typeof r.value !== 'number') {
      errors.push(`${label}: the formula does not give a number`);
      return undefined;
    }
    return Math.max(1, r.value);
  };
  const w = size(bind.bindW, 'width');
  const h = size(bind.bindH, 'height');
  return {
    x: box.x,
    y: h === undefined ? box.y : box.y + box.h - h,
    w: w ?? box.w,
    h: h ?? box.h,
    errors,
  };
};

// ---------------------------------------------------------------------------
// Reading what someone typed in a value cell
// ---------------------------------------------------------------------------

/**
 * What a typed cell means: a plain number ("1,250", "30%"), a formula (a
 * leading "=", or anything that parses and reads only known variables), or
 * text. A leading apostrophe forces text, as in a spreadsheet.
 */
export const readVariableInput = (
  input: string,
  knownNames: ReadonlySet<string>
): { value?: number | string; expression?: string } => {
  const s = input.trim();
  if (s === '') {
    return { value: '' };
  }
  if (s.startsWith("'")) {
    return { value: s.slice(1) };
  }
  if (s.startsWith('=')) {
    return { expression: s.slice(1).trim() };
  }
  const plain = s.replace(/,/g, '');
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(plain)) {
    return { value: Number(plain) };
  }
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)%$/.test(plain)) {
    return { value: Number(plain.slice(0, -1)) / 100 };
  }
  if (formulaSyntaxError(s) === null) {
    const names = formulaVariables(s);
    const allKnown = names.every((n) => knownNames.has(boardVariableKey(n)));
    const computes = names.length > 0 || /[-+*/%(]/.test(s);
    if (allKnown && computes) {
      return { expression: s };
    }
  }
  return { value: s };
};

// ---------------------------------------------------------------------------
// Renaming a variable everywhere it is read
// ---------------------------------------------------------------------------

/**
 * Rewrites every reference to `from` (any case) as `to` in one formula.
 * Text in quotes and function names are left alone.
 */
export const renameFormulaVariable = (
  expression: string,
  from: string,
  to: string
): string => {
  const target = boardVariableKey(from);
  let out = '';
  let i = 0;
  while (i < expression.length) {
    const c = expression[i]!;
    if (c === '"' || c === "'") {
      const end = expression.indexOf(c, i + 1);
      const stop = end < 0 ? expression.length : end + 1;
      out += expression.slice(i, stop);
      i = stop;
      continue;
    }
    // A letter right after a digit is an exponent ("1e5"), not a name.
    if (/[A-Za-z_]/.test(c) && !(i > 0 && /[0-9.]/.test(expression[i - 1]!))) {
      const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expression.slice(i))![0];
      const isCall = expression
        .slice(i + word.length)
        .trimStart()
        .startsWith('(');
      out += !isCall && boardVariableKey(word) === target ? to : word;
      i += word.length;
      continue;
    }
    out += c;
    i++;
  }
  return out;
};

/** The same rename inside every {{…}} token of a text; the rest is kept. */
export const renameFormulaVariableInText = (
  text: string,
  from: string,
  to: string
): string =>
  text.replace(TOKEN, (_raw, inner: string) => {
    const [expression, format] = splitFormat(inner);
    const renamed = renameFormulaVariable(expression, from, to);
    return `{{${renamed}${format !== undefined ? `|${format}` : ''}}}`;
  });
