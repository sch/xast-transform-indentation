import jsdoc from "eslint-plugin-jsdoc";
import { defineConfig, type DummyRule } from "oxlint";

type Rules = Record<string, DummyRule>;

// `jsdoc` is reserved for oxlint's native rules, so eslint-plugin-jsdoc needs another name.
const jsdocPlugin = "jsdoc-js";

/**
 * Every rule from an eslint-plugin-jsdoc preset, renamed to the alias it's loaded under, minus the
 * rules this project opts out of.
 *
 * @param preset - Preset to start from: one for JSDoc-typed JavaScript, or one for TypeScript.
 *
 * @returns Rules keyed `jsdoc-js/<name>`.
 */
function jsdocRules(
  preset: "flat/all-typescript-flavor-error" | "flat/all-typescript-error",
): Rules {
  const renamed = Object.entries(jsdoc.configs[preset].rules ?? {}).map(([name, value]) => [
    name.replace(/^jsdoc\//, `${jsdocPlugin}/`),
    value,
  ]);

  return {
    ...Object.fromEntries(renamed),

    // Layout belongs to oxfmt, which formats JSDoc blocks.
    "jsdoc-js/check-indentation": "off",
    "jsdoc-js/check-line-alignment": "off",
    "jsdoc-js/sort-tags": "off",
    "jsdoc-js/tag-lines": "off",
    "jsdoc-js/type-formatting": "off",

    // Taste: no `@example` on every function, no `@file` header in every file.
    "jsdoc-js/require-example": "off",
    "jsdoc-js/require-file-overview": "off",

    // TypeScript strips a leading hyphen from `@param` descriptions but keeps it in
    // `@property` hover text.
    "jsdoc-js/require-hyphen-before-param-description": [
      "error",
      "always",
      { tags: { property: "never" } },
    ],
  };
}

export default defineConfig({
  // eslint-plugin-jsdoc covers every native jsdoc rule, so the native plugin stays off to
  // avoid duplicate reports.
  plugins: ["eslint", "typescript", "unicorn", "oxc", "import"],
  jsPlugins: [{ name: jsdocPlugin, specifier: "eslint-plugin-jsdoc" }],
  categories: {
    correctness: "error",
  },
  env: {
    node: true,
    es2024: true,
  },
  ignorePatterns: ["types/"],
  // JavaScript is typed with JSDoc, so JSDoc needs types.
  rules: jsdocRules("flat/all-typescript-flavor-error"),
  overrides: [
    {
      // TypeScript has types in code, so JSDoc must not repeat them.
      files: ["**/*.ts"],
      rules: jsdocRules("flat/all-typescript-error"),
    },
    {
      // Test helpers are typed in code and don't need prose.
      files: ["test/**"],
      rules: {
        "jsdoc-js/require-description": "off",
        "jsdoc-js/require-jsdoc": "off",
        "jsdoc-js/require-param": "off",
        "jsdoc-js/require-param-description": "off",
        "jsdoc-js/require-returns": "off",
        "jsdoc-js/require-returns-description": "off",
      },
    },
  ],
});
