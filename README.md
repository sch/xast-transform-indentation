# xast-transform-indentation

Indent [xast] trees by adding whitespace text nodes, without touching text.

## When to use this

[`xast-util-to-xml`][to-xml] has no pretty-print option. Its docs format output by adding
whitespace text nodes to the tree, but in XML that whitespace can be part of the content.
This package only indents containers that hold nothing but elements, comments, and
instructions, and leaves every element that holds text exactly as it was.

## Install

```sh
npm install xast-transform-indentation
```

## Use

```js
import { indentXast } from "xast-transform-indentation";
import { fromXml } from "xast-util-from-xml";
import { toXml } from "xast-util-to-xml";

const tree = fromXml(
  '<catalog><book id="walden"><title>Walden</title><summary>Two years beside <em>Walden Pond</em>.</summary></book></catalog>',
);

indentXast(tree);

console.log(toXml(tree));
```

Yields:

```xml
<catalog>
  <book id="walden">
    <title>Walden</title>
    <summary>Two years beside <em>Walden Pond</em>.</summary>
  </book>
</catalog>
```

`catalog` and `book` hold only elements, so each child goes on its own line. `title` and
`summary` hold text, so they're left alone, including the `<em>` inside `summary`.

## API

This package exports the identifier `indentXast`. There is no default export.

### `indentXast(tree[, options])`

Indent `tree` (a `Root` or `Element`) in place, and return nothing. Like other unified
utilities, such as [`hast-util-format`][hast-util-format], it doesn't copy the tree: to keep
the original, pass a copy, such as `structuredClone(tree)`.

- A container that holds only elements, comments, and instructions gets each child on its
  own line, indented one level deeper. Whitespace already between its children is replaced,
  so indenting an already-indented tree gives the same result.
- A container that holds text is left as it is, along with everything inside it, so
  `<p>Run <cmd><name>ls</name></cmd> now.</p>` stays on one line. Text includes CDATA, and
  text that is only whitespace when it's the container's only content: the space in
  `<run> </run>` is text, not layout.
- Content under `xml:space="preserve"` is left as it is. A descendant with
  `xml:space="default"` can be indented again.

#### `Options`

- `indentable` (`(node: Root | Element) => boolean`, optional) — called for each container
  that would be indented, children before parents. Return `false` to leave that container
  as it is; its descendants are still indented. Containers that hold text, and everything
  inside them, are never passed in, so this is only needed for formats where whitespace
  between elements renders, such as SVG `<text>`; see the [SVG example](#example-svg-text).
- `indent` (`string` or `number`, default: `2`) — one level of indentation, as a string,
  such as `"\t"`, or a number of spaces.
- `level` (`number`, default: `0`) — indentation level of `tree`. A root is transparent,
  so its children share its level. Use this when the tree is a fragment that will be
  placed inside an already-indented document.

## Example: SVG text

Holding no text isn't always enough. In SVG, `<text>` holds only `<tspan>` elements, but SVG
renders whitespace between them:

```xml
<text x="36" y="26"><tspan font-weight="bold">indent</tspan><tspan>ation</tspan></text>
```

Indented like any other container, the label would read "indent ation". Leave `<text>` alone
with `indentable`:

```js
indentXast(tree, {
  indentable: (node) => node.type === "root" || node.name !== "text",
});
```

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 40">
  <g fill="none" stroke="currentColor" stroke-width="2">
    <rect x="1" y="1" width="158" height="38" rx="8"/>
    <path d="M12 14h10M16 20h10M16 26h10"/>
  </g>
  <text x="36" y="26" font-family="monospace"><tspan font-weight="bold">indent</tspan><tspan>ation</tspan></text>
</svg>
```

`indentable` covers only the container it's asked about. If `<text>` could hold a `<tspan>`
that holds only other `<tspan>`s, return `false` for `tspan` too.

HTML-like inline markup, such as `<p><b>bold</b><i>italic</i></p>`, has the same problem.

## Types

This package exports the additional types `Options` and `Container`.

## License

[MIT](license) © Adrian Schaedle

[xast]: https://github.com/syntax-tree/xast
[to-xml]: https://github.com/syntax-tree/xast-util-to-xml
[hast-util-format]: https://github.com/syntax-tree/hast-util-format
