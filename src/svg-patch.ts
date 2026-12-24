// Attribute ownership is scoped. Layout owns label transforms and visibility.
// Marker drawing must not clear those attributes while updating its own values.
// Drawing owns the immutable per-marker coordinates. Consumers use this
// derived geometry only while the matching SVG element is alive.
export const mountGeometry = new WeakMap<Element, { x: number; y: number; r: number; id: string }>();
export type Attributes = Record<string, unknown>;
const ns = 'http://www.w3.org/2000/svg';
export function write(node: Element, key: string, value: unknown) {
  const text = String(value);
  if (node.getAttribute(key) !== text) {
    node.setAttribute(key, text);
  }
}
const owned = new WeakMap<Element, Attributes>();
export function patch(node: Element, attrs: Attributes) {
  const last = owned.get(node);
  if (last) {
    for (const k of Object.keys(last)) {
      if (!Object.hasOwn(attrs, k)) {
        node.removeAttribute(k);
      }
    }
  }
  for (const k of Object.keys(attrs)) {
    write(node, k, attrs[k]);
  }
  owned.set(node, attrs);
}
// Reconcile the small, ordered list of parts inside a marker or badge.
export class Parts {
  private offset = 0;
  private parent: Element;
  constructor(parent: Element) {
    this.parent = parent;
  }
  draw(tag: string, attrs: Attributes) {
    const before = this.parent.children[this.offset++];
    let e = before as SVGElement;
    if (!before || before.localName !== tag) {
      e = document.createElementNS(ns, tag);
      if (before) {
        before.replaceWith(e);
      } else {
        this.parent.append(e);
      }
    }
    patch(e, attrs);
    return e;
  }
  finish() {
    while (this.parent.children.length > this.offset) {
      this.parent.lastElementChild!.remove();
    }
  }
}

// Reuse rings and badges by logical owner. Drop references at the end of each pass.
export class Overlays {
  private live = new Map<string, SVGElement>();
  private svg: SVGSVGElement;
  constructor(svg: SVGSVGElement) {
    this.svg = svg;
  }
  begin() {
    const next = new Map<string, SVGElement>();
    const take = (id: string, tag: string, attrs: Attributes) => {
      let key = id;
      for (let i = 1; next.has(key); i++) {
        key = id + '#' + i;
      }
      const old = this.live.get(key);
      const el =
        old?.parentNode === this.svg && old.localName === tag ? old : document.createElementNS(ns, tag);
      patch(el, attrs);
      next.set(key, el);
      return el;
    };
    const finish = () => {
      for (const [id, el] of this.live) {
        if (next.get(id) !== el) {
          el.remove();
        }
      }
      let cursor: Element | null = this.svg.querySelector('#labelLeaders');
      for (const el of Array.from(next.values()).reverse()) {
        if (el.parentNode !== this.svg || el.nextElementSibling !== cursor) {
          this.svg.insertBefore(el, cursor);
        }
        cursor = el;
      }
      this.live = next;
    };
    return { take, finish };
  }
}
