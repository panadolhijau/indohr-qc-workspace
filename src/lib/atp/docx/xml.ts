import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

export const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
  ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
} as const;

export function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'application/xml') as unknown as Document;
}
export function serializeXml(doc: Document): string {
  return new XMLSerializer().serializeToString(doc as any);
}

type El = Element;

/** Direct element children with the given local name (and namespace, if provided). */
export function kids(el: Node, local: string, ns?: string): El[] {
  const out: El[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && (n as El).localName === local && (!ns || (n as El).namespaceURI === ns)) out.push(n as El);
  }
  return out;
}
export function firstKid(el: Node, local: string, ns?: string): El | undefined {
  return kids(el, local, ns)[0];
}
/** All descendant elements with the local name, document order. */
export function descendants(el: Node, local: string, ns?: string): El[] {
  const out: El[] = [];
  const walk = (n: Node) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1) {
        if ((c as El).localName === local && (!ns || (c as El).namespaceURI === ns)) out.push(c as El);
        walk(c);
      }
    }
  };
  walk(el);
  return out;
}
export function elementChildren(el: Node): El[] {
  const out: El[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) out.push(n as El);
  return out;
}
function paragraphText(p: Node): string {
  return descendants(p, 't', NS.w)
    .map((t) => t.textContent ?? '')
    .join('');
}
/** Visible text (w:t only; instrText/field codes are excluded). Works for a paragraph itself or any container of paragraphs. */
export function textOf(el: Node): string {
  const own = (el as Element).localName === 'p' ? [el] : descendants(el, 'p', NS.w);
  return own
    .map(paragraphText)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function normLabel(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/[:：]\s*$/, '').trim().toLowerCase();
}
export function attrW(el: El, name: string): string | null {
  return el.getAttributeNS(NS.w, name) ?? el.getAttribute(`w:${name}`);
}
export function setAttrNS(el: El, ns: string, qname: string, value: string): void {
  el.setAttributeNS(ns, qname, value);
}
export function removeNode(n: Node | null | undefined): void {
  if (n && n.parentNode) n.parentNode.removeChild(n);
}
export function createW(doc: Document, local: string): El {
  return doc.createElementNS(NS.w, `w:${local}`);
}
