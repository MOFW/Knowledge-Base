export const mathFunctions = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10,
  floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};
const operators = {
  "+": [1, (a: number, b: number) => a + b],
  "-": [1, (a: number, b: number) => a - b],
  "*": [2, (a: number, b: number) => a * b],
  "/": [2, (a: number, b: number) => a / b],
  "^": [4, (a: number, b: number) => a ** b],
} as const;

export const maxExpressionLength = 160;
type Evaluate = (first: number, second: number) => number;

export function compileMathExpression(source: string, variables: readonly string[]): Evaluate {
  const invalid = () => { throw new Error("无效的数学表达式"); };
  if (source.length > maxExpressionLength) invalid();
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-z]+[0-9]*|[^\s]/g) ?? [];
  let index = 0;

  function primary(): Evaluate {
    const token = tokens[index++];
    if (token === "+" || token === "-") {
      const operand = expression(3);
      return token === "-" ? (a, b) => -operand(a, b) : operand;
    }
    if (token === "(") {
      const inner = expression(0);
      if (tokens[index++] !== ")") invalid();
      return inner;
    }
    if (token === variables[0] && token !== undefined) return (a) => a;
    if (token === variables[1] && token !== undefined) return (_, b) => b;
    if (token === "pi") return () => Math.PI;
    if (token === "e") return () => Math.E;
    if (token && Object.hasOwn(mathFunctions, token)) {
      if (tokens[index] !== "(") invalid();
      const argument = primary();
      const fn = mathFunctions[token as keyof typeof mathFunctions];
      return (a, b) => fn(argument(a, b));
    }
    if (token && /^(?:\d|\.\d)/.test(token) && Number.isFinite(Number(token))) return () => Number(token);
    return invalid();
  }

  function expression(minimum: number): Evaluate {
    let left = primary();
    while (Object.hasOwn(operators, tokens[index])) {
      const op = tokens[index] as keyof typeof operators;
      const [precedence, apply] = operators[op];
      if (precedence < minimum) break;
      index++;
      const right = expression(precedence + Number(op !== "^"));
      const previous = left;
      left = (a, b) => apply(previous(a, b), right(a, b));
    }
    return left;
  }

  const evaluate = expression(0);
  if (index !== tokens.length) invalid();
  return evaluate;
}
