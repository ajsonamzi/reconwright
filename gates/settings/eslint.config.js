import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import ts from "typescript";
import tseslint from "typescript-eslint";

// The rules for all code.
const EVERYWHERE = [
  {
    selector: "ImportExpression",
    message: "import() can hide from the imports check what it loads.",
  },
  {
    selector: "ImportSpecifier[importKind='type'], ExportSpecifier[exportKind='type']",
    message:
      'Write "import type { X }" or "export type { X }". With "type" inside the braces, Node still loads the file.',
  },
];

// An identifier that stands for something, and isn't only the name of a property or a parameter of a type.
const IS_NAME =
  ":not(ImportSpecifier > Identifier):not(MemberExpression[computed=false] > Identifier.property):not([computed=false]:not(Property[shorthand=true]) > Identifier.key):not(:matches(TSFunctionType, TSConstructorType, TSMethodSignature, TSCallSignatureDeclaration, TSConstructSignatureDeclaration, TSDeclareFunction, TSEmptyBodyFunctionExpression) > Identifier.params):not(:matches(TSFunctionType, TSConstructorType, TSMethodSignature, TSCallSignatureDeclaration, TSConstructSignatureDeclaration, TSDeclareFunction, TSEmptyBodyFunctionExpression) > RestElement > Identifier.argument):not(TSNamedTupleMember > Identifier.label)";

// What product code and its tests may use of process. The rest can start a program, load code or say
// whether a test is running.
const OF_PROCESS = "/^(?:argv|exitCode|stderr|stdin|stdout)$/";

// The rules for product code.
const PRODUCT = [
  ...EVERYWHERE,
  {
    selector: "ExportDefaultDeclaration",
    message: "The coverage report doesn't count a default export, so export it by name.",
  },
  {
    selector: `Identifier[name='process']${IS_NAME}:not(MemberExpression[computed=false][property.name=${OF_PROCESS}] > Identifier.object):not(TSQualifiedName[right.name=${OF_PROCESS}] > Identifier.left)`,
    message:
      "Of process, only argv, exitCode, stderr, stdin and stdout may be used, and nothing else may have its name.",
  },
  {
    selector: `Identifier[name=/^(?:eval|Function|global|globalThis|module|require)$/]${IS_NAME}`,
    message: "This can load or run code that no check sees.",
  },
  {
    // The constructor of a function makes a function from a text, and setEngine() of node:crypto loads a library.
    selector:
      "Identifier[name=/^(?:constructor|setEngine)$/]:not(MethodDefinition[kind='constructor'] > Identifier.key), :matches(Literal[value=/^(?:constructor|setEngine)$/], TemplateElement[value.cooked=/^(?:constructor|setEngine)$/])",
    message: "This name can lead to code that no check sees.",
  },
];

// The rules for tests list what a test may use, because there is always one more way to write a test
// that proves nothing. SPEC-0006 has the reasons.
const DEFINES =
  "CallExpression:matches([callee.name=/^(?:test|describe)$/], [callee.callee.object.name=/^(?:test|describe)$/])";
const DESCRIBE =
  "CallExpression:matches([callee.name='describe'], [callee.callee.object.name='describe'])";
const TEST = "CallExpression:matches([callee.name='test'], [callee.callee.object.name='test'])";
const EXPECT = "CallExpression[callee.name='expect']";
const HOOK = "/^(?:after|before)(?:All|Each)$/";
// Every object has toString() and toLocaleString(), and they check nothing.
const MATCHER =
  ":matches(ExpressionStatement, AwaitExpression, ReturnStatement, ArrowFunctionExpression) > CallExpression > MemberExpression.callee[computed=false][property.name=/^to(?!(?:Locale)?String$)[A-Z]/]";
const VITEST = ["afterAll", "afterEach", "beforeAll", "beforeEach", "describe", "expect", "test"];
const TESTS = [
  ...PRODUCT,
  {
    selector: `Identifier[name=/^(?:test|describe)$/]${IS_NAME}:not(CallExpression > Identifier.callee):not(CallExpression > CallExpression.callee > MemberExpression.callee[computed=false][property.name='each'] > Identifier.object)`,
    message:
      "Only test(), describe(), test.each()() and describe.each()() may be used, and nothing else may have these names.",
  },
  {
    selector: `${DEFINES}:not([arguments.length=2][arguments.0.type=/^(?:Template)?Literal$/][arguments.1.type=/^(?:Arrow)?FunctionExpression$/])`,
    message:
      "A test or suite takes one text as its name and a function, both written in place, and nothing else.",
  },
  {
    selector: "CallExpression[callee.name=/^(?:test|describe)$/] > :function[params.length>0]",
    message: "Import what the test needs from Vitest, not from the test's own argument.",
  },
  {
    selector: `:matches(${DEFINES}, CallExpression[callee.name=${HOOK}]):not(Program > ExpressionStatement > .expression):not(${DESCRIBE} > :function > BlockStatement > ExpressionStatement > .expression)`,
    message:
      "This must stand at the top of the file or directly in describe(). Anywhere else, Vitest may silently leave it out.",
  },
  {
    selector: `${DESCRIBE} > :function > BlockStatement > :not(ExpressionStatement, VariableDeclaration, FunctionDeclaration, TSDeclareFunction, ClassDeclaration, TSInterfaceDeclaration, TSTypeAliasDeclaration)`,
    message:
      "Only plain statements and declarations may stand directly in describe(). An early return, for one, silently leaves out the tests after it.",
  },
  {
    selector:
      "CallExpression[callee.object.name=/^(?:test|describe)$/][callee.property.name='each']:not([arguments.length=1]:matches([arguments.0.elements.0.type=/^(?!SpreadElement$)/], [arguments.0.expression.elements.0.type=/^(?!SpreadElement$)/], [arguments.0.expression.expression.elements.0.type=/^(?!SpreadElement$)/]))",
    message: "each() takes a list written in place, because no test exists for an empty one.",
  },
  {
    selector: `IfStatement ${EXPECT}, SwitchStatement ${EXPECT}, ${TEST} > :function :matches(BreakStatement, ContinueStatement, ReturnStatement):not(${TEST} > :function > BlockStatement > ReturnStatement:last-child):not(${TEST} > :function :function *)`,
    message:
      "A condition or a jump can silently leave out an expect(). Write a test for each case, and return only as the last statement.",
  },
  {
    selector: `:matches(ForStatement, ForInStatement, ForOfStatement, WhileStatement, DoWhileStatement) ${EXPECT}`,
    message:
      "A loop can run zero times, and then this checks nothing. Use test.each(), or compare the whole list.",
  },
  {
    selector: `Identifier[name='expect']${IS_NAME}:not(CallExpression > Identifier.callee)`,
    message:
      "Only expect() itself may be used, not a part of it such as expect.soft() or expect.assertions().",
  },
  {
    selector: `${EXPECT}:not(${MATCHER} > .object):not(${MATCHER} > MemberExpression.object[property.name=/^(?:not|resolves|rejects)$/] > .object):not(${MATCHER} > MemberExpression.object[property.name='not'] > MemberExpression.object[property.name=/^(?:resolves|rejects)$/] > .object)`,
    message:
      "expect() checks nothing until a matcher such as toBe() follows it, as the end of a statement of its own.",
  },
  {
    selector: `${EXPECT}:not(${TEST} > :function *), ${TEST} > :function :function ${EXPECT}, TryStatement[handler] ${EXPECT}`,
    message:
      "Write expect() directly in the test, not in another function, a hook or a try with a catch. There it can count for another test, or its failure can get lost.",
  },
  {
    selector: `Identifier[name=${HOOK}]${IS_NAME}:not(CallExpression > Identifier.callee)`,
    message: "Call this function by its own name, because these rules go by name.",
  },
  {
    selector: `CallExpression[callee.name=${HOOK}]:not([arguments.length=1][arguments.0.type=/^(?:Arrow)?FunctionExpression$/][arguments.0.params.length=0][arguments.0.generator=false])`,
    message: "This takes one function, written in place and without arguments.",
  },
  {
    selector: VITEST.map(
      (name) =>
        `ImportDeclaration[source.value='vitest'] > ImportSpecifier[imported.name='${name}'][local.name!='${name}']`,
    )
      .concat("ImportDeclaration[source.value='vitest'] > ImportSpecifier[imported.type='Literal']")
      .join(", "),
    message: "Use Vitest's functions by their own names, because these rules go by name.",
  },
  {
    selector: `ImportDeclaration[source.value!='vitest'] > [local.name=/^(?:${VITEST.join("|")})$/]`,
    message: "This name belongs to Vitest in a test, because these rules go by name.",
  },
  {
    selector: `MemberExpression[property.name=/^toThrow/] > MemberExpression.object[property.name='not'] > ${EXPECT}`,
    message:
      "This doesn't wait for an async function, so it can pass when one fails. Check what the code returns, such as with await expect(promise).resolves.toBe().",
  },
];

/**
 * Refuses a promise in expect(), unless resolves or rejects follows, or in its matcher. The promise is
 * compared, not its value, so expect(read()).not.toBe(0) always passes.
 * @type {import("eslint").Rule.RuleModule}
 */
const expectPromise = {
  create(context) {
    /** @type {unknown} */
    const services = context.sourceCode.parserServices;
    const { program, esTreeNodeToTSNodeMap } =
      /** @type {{ program: import("typescript").Program, esTreeNodeToTSNodeMap: WeakMap<object, import("typescript").Node> }} */ (
        services
      );
    const checker = program.getTypeChecker();
    /**
     * Whether a value of this type is a promise or holds one, in a list or an object. A function doesn't.
     * @type {(type: import("typescript").Type, source: import("typescript").Node, depth?: number) => boolean}
     */
    const holdsPromise = (type, source, depth = 3) => {
      if (type.isUnionOrIntersection()) {
        return type.types.some((part) => holdsPromise(part, source, depth));
      }
      if (type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0) {
        return false;
      }
      // A promise has a function called then. Plain data can have a text of that name.
      const then = type.getProperty("then");
      if (then) {
        const result = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(then, source));
        if (result.getCallSignatures().length > 0) return true;
      }
      if (depth === 0 || !(type.flags & ts.TypeFlags.Object)) return false;
      const { objectFlags } = /** @type {import("typescript").ObjectType} */ (type);
      const parts = [
        // What a list, a Set or a Map holds.
        ...(objectFlags & ts.ObjectFlags.Reference
          ? checker.getTypeArguments(/** @type {import("typescript").TypeReference} */ (type))
          : []),
        ...type.getProperties().map((part) => checker.getTypeOfSymbolAtLocation(part, source)),
        ...checker.getIndexInfosOfType(type).map((part) => part.type),
      ];
      return parts.some((part) => holdsPromise(part, source, depth - 1));
    };
    const isPromise = (/** @type {object} */ value) => {
      const source = esTreeNodeToTSNodeMap.get(value);
      if (!source) throw new Error("this rule needs type information");
      return holdsPromise(checker.getTypeAtLocation(source), source);
    };
    return {
      CallExpression(node) {
        // In expect(a).not.toBe(b), both expect(a) and the whole are a call that starts with expect.
        let start = node.callee;
        while (start.type === "MemberExpression") start = start.object;
        if (start.type === "CallExpression") start = start.callee;
        if (start.type !== "Identifier" || start.name !== "expect") return;
        const { parent } = node;
        const waits =
          parent.type === "MemberExpression" &&
          parent.property.type === "Identifier" &&
          ["resolves", "rejects"].includes(parent.property.name);
        if (waits || !node.arguments.some(isPromise)) return;
        context.report({
          node,
          message:
            "This checks the promise, not its value. Write await expect(promise).resolves or .rejects, and Promise.all() for a list.",
        });
      },
    };
  },
};

/**
 * Refuses a test that sets a variable from outside it. A later test could need that value, and Stryker
 * runs some tests without the ones before them. Such a test would then fail for want of the value, and
 * seem to have noticed a change.
 * @type {import("eslint").Rule.RuleModule}
 */
const ownVariables = {
  create(context) {
    const { scopeManager } = context.sourceCode;
    /** @type {(inner: { range?: [number, number] | undefined }, outer: { range?: [number, number] | undefined }) => boolean} */
    const isInside = ({ range: inner }, { range: outer }) =>
      inner !== undefined && outer !== undefined && inner[0] >= outer[0] && inner[1] <= outer[1];
    return {
      [`${TEST} > :function`](/** @type {import("eslint").Rule.Node} */ test) {
        for (const reference of scopeManager.scopes.flatMap((scope) => scope.references)) {
          const { identifier, resolved } = reference;
          if (!reference.isWrite() || !isInside(identifier, test)) continue;
          if (resolved?.defs.some((definition) => isInside(definition.name, test))) continue;
          context.report({
            node: identifier,
            message:
              "A test may only set its own variables, because the next one must work without it. Use beforeEach().",
          });
        }
      },
    };
  },
};

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { noInlineConfig: true },
    rules: {
      "no-restricted-syntax": ["error", ...EVERYWHERE],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "vitest",
              allowImportNames: VITEST,
              message: '"vi" can load or replace code by a path that the imports check never sees.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/**", "apps/**"],
    rules: { "no-restricted-syntax": ["error", ...PRODUCT] },
  },
  {
    files: ["**/*.test.ts"],
    plugins: {
      tests: { rules: { "expect-promise": expectPromise, "own-variables": ownVariables } },
    },
    rules: {
      "no-restricted-syntax": ["error", ...TESTS],
      "tests/expect-promise": "error",
      "tests/own-variables": "error",
    },
  },
);
