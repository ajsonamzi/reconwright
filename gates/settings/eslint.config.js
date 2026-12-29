import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

// An identifier that stands for something, and isn't only the name of a property or a parameter of a type.
const IS_NAME =
  ":not(ImportSpecifier > Identifier):not(MemberExpression[computed=false] > Identifier.property):not([computed=false]:not(Property[shorthand=true]) > Identifier.key):not(:matches(TSFunctionType, TSMethodSignature) > Identifier.params)";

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
  {
    selector:
      "MetaProperty[meta.name='import']:not(MemberExpression[computed=false][property.name=/^(?:dirname|filename|main|url)$/] > .object)",
    message:
      "Only dirname, filename, main and url of import.meta may be used. Others can tell code that it runs in a test.",
  },
];

// The rules for product code.
const PRODUCT = [
  ...EVERYWHERE,
  {
    selector: "ExportDefaultDeclaration",
    message: "The coverage report doesn't count a default export, so export it by name.",
  },
  {
    selector: `Identifier[name='process']${IS_NAME}:not(MemberExpression[computed=false][property.name=/^(?:argv|exitCode|stderr|stdin|stdout)$/] > .object), Identifier[name='globalThis'], :matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration)[source.value=/^(?:node:)?process$/]`,
    message:
      "Only argv, exitCode, stderr, stdin and stdout of process may be used. A setting comes in as an argument, because code that reads the environment can tell that it runs in a test.",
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
    message: "Only test(), describe(), test.each()() and describe.each()() may be used.",
  },
  {
    selector: `${DEFINES}:not([arguments.length=2][arguments.0.type=/^(?:Template)?Literal$/][arguments.1.type=/^(?:Arrow)?FunctionExpression$/][arguments.1.generator=false])`,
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
      "CallExpression[callee.object.name=/^(?:test|describe)$/][callee.property.name='each']:not([arguments.length=1][arguments.0.elements.0.type=/^(?!SpreadElement$)/])",
    message: "each() takes a list written in place, because no test exists for an empty one.",
  },
  {
    selector: `IfStatement ${EXPECT}, SwitchStatement ${EXPECT}, ${TEST} > :function ReturnStatement[argument=null]:not(${TEST} > :function :function ReturnStatement)`,
    message:
      "A condition or an early return can silently leave out an expect(), so a test has neither around one.",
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
    selector: `ImportDeclaration[source.value!='vitest'] > [local.name=/^(?:${VITEST.join("|")})$/], :matches(VariableDeclarator, FunctionDeclaration, ClassDeclaration)[id.name=/^(?:${VITEST.join("|")})$/]`,
    message: "This name belongs to Vitest in a test, because these rules go by name.",
  },
  {
    selector: `MemberExpression[property.name=/^toThrow/] > MemberExpression.object[property.name='not'] > ${EXPECT}`,
    message:
      "This doesn't wait for an async function, so it can pass when one fails. Check what the code returns, such as with await expect(promise).resolves.toBe().",
  },
];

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
    rules: { "no-restricted-syntax": ["error", ...TESTS] },
  },
);
