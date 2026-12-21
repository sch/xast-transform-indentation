import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import type { Element, ElementContent, Nodes, Root } from "xast";
import { fromXml } from "xast-util-from-xml";
import { toXml } from "xast-util-to-xml";
import { indentXast, type Options } from "../index.js";

function serialize(tree: Root): string {
  return toXml(tree, { closeEmptyElements: true, tightClose: true });
}

function indented(tree: Root, options?: Options): Root {
  indentXast(tree, options);
  return tree;
}

function indent(xml: string, options?: Options): string {
  return serialize(indented(fromXml(xml), options));
}

/**
 * Compare `xml` with `test/snapshots/<name>.xml`, written as plain XML.
 *
 * Run `npm run test:update` to create or update snapshots, then review them.
 */
function matchXml(t: TestContext, xml: string, name: string): void {
  const path = fileURLToPath(new URL(`snapshots/${name}.xml`, import.meta.url));
  t.assert.fileSnapshot(xml, path, { serializers: [(value) => `${value}\n`] });
}

function fixture(name: string): string {
  return readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8").trimEnd();
}

function textElements(node: Nodes): Element[] {
  if (node.type === "element" && node.name === "text") return [node];
  return "children" in node ? node.children.flatMap(textElements) : [];
}

function textContent(node: Nodes): string {
  if (node.type === "text") return node.value;
  return "children" in node ? node.children.map(textContent).join("") : "";
}

function element(name: string, children: ElementContent[] = []): Element {
  return { type: "element", name, attributes: {}, children };
}

test("indents nested element-only containers", (t) => {
  matchXml(t, indent("<a><b><c/><c/></b><d/></a>"), "nested");
});

test("uses the configured indentation and starting level", (t) => {
  const fragment: Root = {
    type: "root",
    children: [element("a"), element("b", [element("c"), element("d")])],
  };

  indentXast(fragment, {
    indent: "\t",
    level: 1,
  });

  matchXml(t, serialize(fragment), "options");
});

test("accepts a number of spaces as indentation", (t) => {
  matchXml(t, indent("<a><b/></a>", { indent: 4 }), "indent-number");
});

test("leaves containers alone when indentable returns false", (t) => {
  const xml = "<doc><list><item/><item/></list><p><b>bold</b> <i>italic</i></p></doc>";

  matchXml(
    t,
    indent(xml, {
      indentable: (node) => node.type === "element" && ["doc", "list"].includes(node.name),
    }),
    "opt-in",
  );
});

test("asks indentable only about containers it would indent, children first", () => {
  const xml =
    '<doc><list><item/></list><p>text <q><r/></q></p><pre xml:space="preserve"><a/></pre></doc>';
  const asked: string[] = [];

  indentXast(fromXml(xml), {
    indentable(node) {
      asked.push(node.type === "root" ? "#root" : node.name);
      return true;
    },
  });

  assert.deepEqual(asked, ["item", "list", "doc", "#root"]);
});

test("leaves mixed content unchanged even when opted in", (t) => {
  const mixed = "<p>Hello <b>world</b>, <i>again</i>!</p>";
  const cdata = "<p><![CDATA[ raw ]]><b/></p>";

  assert.equal(indent(mixed), mixed);
  assert.equal(indent(cdata), cdata);
  matchXml(t, indent(`<doc>${mixed}${cdata}</doc>`), "mixed-content");
});

test("leaves everything inside a container that holds text alone", (t) => {
  const list = "<p>See <list><item/><item/></list> here</p>";

  assert.equal(indent(list), list);
  matchXml(
    t,
    indent("<doc><p>Run <cmd><name>ls</name><arg>-la</arg></cmd> to list files.</p></doc>"),
    "inside-text",
  );
});

test('respects xml:space="preserve" and nested xml:space="default"', (t) => {
  const preserved = '<pre xml:space="preserve"> <a><b/></a> </pre>';

  assert.equal(indent(preserved), preserved);
  matchXml(t, indent(`<doc>${preserved}</doc>`), "xml-space-preserve");
  matchXml(
    t,
    indent('<pre xml:space="preserve"> <list xml:space="default"><a/><b/></list> </pre>'),
    "xml-space-default",
  );
});

test("keeps comments and instructions as indented children", (t) => {
  matchXml(t, indent("<a><!--note--><?pi data?><b/></a>"), "comments-and-instructions");
});

test("keeps whitespace that is a container's only content, as text", (t) => {
  const xml =
    "<line><run>bold</run><run> </run><run>italic</run><pad>\t</pad><gap>  \n  </gap></line>";

  matchXml(t, indent(xml), "whitespace-text");
});

test("indents the tree in place and returns nothing", (t) => {
  const tree = fromXml('<a x="1"><b> <c/> </b></a>');
  const [element] = tree.children;

  assert.equal(indentXast(tree), undefined);
  assert.equal(tree.children[0], element);
  matchXml(t, serialize(tree), "in-place");
});

test("leaves the original alone when given a structured clone", () => {
  const original = fromXml("<a><b/></a>");
  const snapshot = structuredClone(original);

  indentXast(structuredClone(original));

  assert.deepEqual(original, snapshot);
});

test("is idempotent and replaces existing indentation", (t) => {
  const once = indented(fromXml("<a>\n\t\t<b>   <c/></b>\n<d/>   </a>"));
  const twice = indented(structuredClone(once));

  assert.deepEqual(twice, once);
  matchXml(t, serialize(once), "reindent");
});

test("indents every container that holds no text, leaving text alone", () => {
  const expected = fixture("catalog.xml");
  const compact = expected.replace(/>\s+</g, "><");

  assert.ok(!compact.includes("\n"));
  assert.equal(indent(compact), expected);
  assert.equal(indent(expected), expected);
});

test("keeps SVG text intact, unlike indenting every element", () => {
  const expected = fixture("badge.svg");
  const compact = expected.replace(/>\s+</g, "><");
  const options: Options = {
    indentable: (node) => node.type === "root" || node.name !== "text",
  };

  assert.equal(indent(compact, options), expected);
  assert.equal(indent(expected, options), expected);

  // `<text>` has no text of its own, but SVG renders whitespace between `<tspan>`s, so
  // indenting it would show "indent ation" instead of "indentation".
  const [label] = textElements(indented(fromXml(expected), options));
  const [naiveLabel] = textElements(indented(fromXml(expected)));
  assert.ok(label && naiveLabel);
  assert.equal(textContent(label), "indentation");
  assert.notEqual(textContent(naiveLabel), "indentation");
});
