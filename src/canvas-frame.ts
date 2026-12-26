import { markerTransfer } from './marker-transfer.ts';
import { Parts } from './svg-patch.ts';
type Attrs = Record<string, unknown>;
type Entry = { node: SVGElement; stamp: string };
const ns = 'http://www.w3.org/2000/svg';
export class CanvasFrame {
  constructor(root: SVGSVGElement) {
    this.root = root;
  }
  private root: SVGSVGElement;
  private prior = new Map<string, Entry>();
  private next = new Map<string, Entry>();
  private serial = 0;
  parts?: Parts;
  private handoff = markerTransfer();
  private dense = false;
  begin(reset: boolean, dense = false) {
    if (this.dense && !dense) {
      this.handoff.offer(this.prior);
    }
    this.dense = dense;
    if (reset) {
      this.prior.clear();
    }
    this.next.clear();
    this.serial = 0;
  }
  available(key: string) {
    return !this.prior.has('g:' + key) && !this.next.has('g:' + key);
  }
  adopt(key: string, stamp: string, node: SVGElement) {
    this.next.set('g:' + key, { node, stamp });
  }
  marker(key: string, stamp: string) {
    const k = 'g:' + key;
    if (this.next.has(k)) {
      return undefined;
    }
    const old = this.prior.get(k);
    if (!old && this.dense) {
      const recycled = this.handoff.take(k, stamp);
      if (recycled) {
        this.next.set(k, recycled);
        return recycled.node;
      }
    }
    if (!old || old.stamp !== stamp || old.node.parentNode !== this.root) {
      return undefined;
    }
    this.next.set(k, old);
    return old.node;
  }
  group(key: string, stamp: string, attrs: Attrs) {
    const g = this.element('g', attrs, key);
    const entry = this.next.get('g:' + key);
    if (entry?.node === g) {
      entry.stamp = stamp;
    }
    this.parts = new Parts(g);
    return g;
  }
  element(tag: string, attrs: Attrs, key = 'shape:' + this.serial++) {
    // Include shape and geometry identity. Duplicate imported IDs must still draw.
    const id = tag + ':' + key;
    let k = id,
      index = 0;
    while (this.next.has(k)) {
      k = id + '#' + ++index;
    }
    let entry = this.prior.get(k);
    if (!entry || entry.node.parentNode !== this.root) {
      entry = { node: document.createElementNS(ns, tag), stamp: '' };
    }
    const node = entry.node;
    const stamp = tag === 'image' ? null : JSON.stringify(attrs);
    if (stamp !== entry.stamp) {
      for (const name of node.getAttributeNames()) {
        if (!(name in attrs) && name !== 'aria-pressed') {
          node.removeAttribute(name);
        }
      }
      for (const [name, value] of Object.entries(attrs)) {
        const text = String(value);
        if (node.getAttribute(name) !== text) {
          node.setAttribute(name, text);
        }
      }
      entry.stamp = stamp ?? '';
    }
    this.next.set(k, entry);
    return node;
  }
  finish(image: SVGElement) {
    for (const [key, e] of this.prior) {
      if (!this.next.has(key)) {
        e.node.remove();
      }
    }
    if (this.dense) {
      this.handoff.clear();
    }
    let cursor = image.nextSibling;
    for (const { node } of this.next.values()) {
      if (node !== cursor) {
        this.root.insertBefore(node, cursor);
      } else {
        cursor = node.nextSibling;
      }
    }
    // The precision pass reconciles its own siblings after the geometry pass.
    while (cursor) {
      const stale = cursor;
      cursor = cursor.nextSibling;
      if (!(
        stale instanceof Element && stale.matches('.pickRing,[data-stack],#labelLeaders,#centerMark')
      )) {
        stale.remove();
      }
    }
    const prior = this.prior;
    this.prior = this.next;
    this.next = prior;
    prior.clear();
  }
}
export function setCaption(node: Element, text: string) {
  if (node.textContent !== text) {
    node.textContent = text;
  }
}
