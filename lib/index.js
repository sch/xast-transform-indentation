/**
 * @import {
 *   Element,
 *   Nodes,
 *   Root,
 *   RootContent,
 *   Text
 * } from "xast"
 */

/** @typedef {Root | Element} Container Node whose children can be indented. */

/**
 * @typedef Options Configuration.
 * @property {((node: Container) => boolean) | null | undefined} [indentable] Called for each
 *   container that would be indented, children before parents; return `false` to leave that
 *   container as it is; its descendants are still indented. Containers that hold text, and
 *   everything inside them, are never indented and never passed, so this is only needed for formats
 *   where whitespace between elements renders, such as `<tspan>`s in SVG `<text>`. By default,
 *   every container may be indented.
 * @property {string | number | null | undefined} [indent=2] One level of indentation: a string, or
 *   a number of spaces.
 * @property {number | null | undefined} [level=0] Indentation level of the given tree. A root is
 *   transparent, so its children share its level; an element's children are one level deeper.
 */

/**
 * @typedef Settings Options with defaults applied.
 * @property {(node: Container) => boolean} indentable Whether a container may be indented.
 * @property {string} indent One level of indentation.
 */

const whitespaceOnly = /^[\t\n\r ]*$/;

/**
 * Indent `tree` in place: every container that holds only elements, comments, and instructions gets
 * each child on its own line.
 *
 * Whitespace between the children of those containers is replaced, so indenting twice gives the
 * same result as indenting once. Containers that hold text are left as they are, along with
 * everything inside them, including text that is only whitespace (`<t> </t>`), as is all content
 * under `xml:space="preserve"` unless a descendant resets it with `xml:space="default"`. To keep
 * the original, pass a copy such as `structuredClone(tree)`.
 *
 * @param {Container} tree - Tree to indent; changed in place.
 * @param {Options | null | undefined} [options] - Configuration.
 *
 * @returns {undefined} Nothing.
 */
export function indentXast(tree, options) {
  const indent = options?.indent ?? 2;

  /** @type {Settings} */
  const settings = {
    indentable: options?.indentable ?? indentEverything,
    indent: typeof indent === "number" ? " ".repeat(indent) : indent,
  };

  indentContainer(tree, options?.level ?? 0, false, settings);
}

/**
 * Indent a container's descendants, then the container itself if it allows it.
 *
 * @param {Container} node - Container to indent; changed in place.
 * @param {number} level - Indentation level of `node` itself.
 * @param {boolean} preserve - Whether whitespace is preserved in `node`'s content.
 * @param {Settings} settings - Resolved options.
 *
 * @returns {undefined} Nothing.
 */
function indentContainer(node, level, preserve, settings) {
  // A root is transparent, so its children share its level.
  const childLevel = node.type === "element" ? level + 1 : level;

  // Text makes this container inline content, so nothing inside it is touched. Preserved content
  // is still searched, as a descendant can turn indenting back on with `xml:space="default"`.
  if (!preserve && holdsText(node)) {
    return;
  }

  for (const child of node.children) {
    if (child.type === "element") {
      indentContainer(child, childLevel, preservesSpace(child, preserve), settings);
    }
  }

  // Ask the caller last, so `indentable` only sees containers that would otherwise be indented.
  if (preserve || !settings.indentable(node)) {
    return;
  }

  // Each branch narrows `node`, so TypeScript checks that the new children suit that container.
  if (node.type === "root") {
    node.children = indentChildren(node, node.children, childLevel, settings);
  } else {
    node.children = indentChildren(node, node.children, childLevel, settings);
  }
}

/**
 * Replace the whitespace between a container's children with fresh indentation.
 *
 * @template {RootContent} Child - Kind of child, so the result keeps the container's child type.
 * @param {Container} parent - Container the children belong to.
 * @param {ReadonlyArray<Child>} children - Children to indent.
 * @param {number} childLevel - Indentation level of the children.
 * @param {Settings} settings - Resolved options.
 *
 * @returns {(Child | Text)[]} Children with indentation between them.
 */
function indentChildren(parent, children, childLevel, settings) {
  const content = children.filter((child) => child.type !== "text");
  if (content.length === 0) return [];

  const indentation = settings.indent.repeat(childLevel);
  /** @type {(Child | Text)[]} */
  const indented = [];

  content.forEach((child, index) => {
    // A root has no opening tag, so there is no line to break before its first child.
    if (index > 0 || parent.type === "element") {
      indented.push(text("\n" + indentation));
    } else if (indentation) {
      indented.push(text(indentation));
    }

    indented.push(child);
  });

  if (parent.type === "element") {
    indented.push(text("\n" + settings.indent.repeat(childLevel - 1)));
  }

  return indented;
}

/**
 * Resolve `xml:space` for an element's content.
 *
 * @param {Element} element - Element whose `xml:space` attribute to read.
 * @param {boolean} inherited - Whether whitespace is preserved around `element`.
 *
 * @returns {boolean} Whether whitespace is preserved in `element`'s content.
 */
function preservesSpace(element, inherited) {
  const space = element.attributes["xml:space"];
  if (space === "preserve") return true;
  if (space === "default") return false;
  return inherited;
}

/**
 * Whether a container holds text, rather than only elements, comments, and instructions.
 *
 * Whitespace between other children is layout, but a container whose only content is whitespace
 * holds that whitespace as text, like the space in `<run> </run>`.
 *
 * @param {Container} node - Container to check.
 *
 * @returns {boolean} Whether `node` holds text.
 */
function holdsText(node) {
  const { children } = node;
  return (
    children.some(isSignificantText) ||
    (children.length > 0 && children.every((child) => child.type === "text"))
  );
}

/**
 * Whether changing whitespace around `node` would change the document's text.
 *
 * @param {Nodes} node - Child node to check.
 *
 * @returns {boolean} Whether `node` is CDATA or text with non-whitespace characters.
 */
function isSignificantText(node) {
  return node.type === "cdata" || (node.type === "text" && !whitespaceOnly.test(node.value));
}

/**
 * Create a text node.
 *
 * @param {string} value - Text content.
 *
 * @returns {Text} Text node holding `value`.
 */
function text(value) {
  return { type: "text", value };
}

/**
 * Default `indentable`: every container may be indented.
 *
 * @returns {boolean} Always `true`.
 */
function indentEverything() {
  return true;
}
