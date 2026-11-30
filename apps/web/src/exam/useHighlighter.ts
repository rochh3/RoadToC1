/**
 * Subrayador. Guarda cada subrayado como {bloque, inicio, fin} en caracteres dentro de un elemento [data-hl],
 * sin contar el texto de los huecos ([data-skip]). Se pinta con la CSS Custom Highlight API, así que no
 * modifica el DOM que gestiona React.
 */
import { useCallback, useEffect, useRef, type RefObject } from "react";

export interface HL {
  b: string;
  s: number;
  e: number;
}

const NAME = "rtc-mark";
const supported = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function textNodes(block: Element): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest("[data-skip]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

/** Offset (en caracteres del bloque) de un punto (nodo, offset) del DOM. */
function offsetIn(block: Element, node: Node, offset: number): number | null {
  let acc = 0;
  for (const t of textNodes(block)) {
    if (t === node) return acc + offset;
    // Punto entre nodos o dentro de un elemento: cuenta los textos que quedan antes.
    if (node !== t && node.contains(t)) {
      const r = document.createRange();
      r.setStart(node, offset);
      r.collapse(true);
      if (r.comparePoint(t, 0) >= 0) return acc;
    }
    acc += t.data.length;
  }
  return node.nodeType === Node.ELEMENT_NODE ? acc : null;
}

function rangeFor(block: Element, s: number, e: number): Range | null {
  let acc = 0;
  const r = document.createRange();
  let started = false;
  for (const t of textNodes(block)) {
    const len = t.data.length;
    if (!started && s <= acc + len) {
      r.setStart(t, Math.max(0, s - acc));
      started = true;
    }
    if (started && e <= acc + len) {
      r.setEnd(t, Math.max(0, e - acc));
      return r;
    }
    acc += len;
  }
  return null;
}

function merge(list: HL[]): HL[] {
  const sorted = [...list].sort((a, b) => (a.b === b.b ? a.s - b.s : a.b < b.b ? -1 : 1));
  const out: HL[] = [];
  for (const h of sorted) {
    const last = out[out.length - 1];
    if (last && last.b === h.b && h.s <= last.e) last.e = Math.max(last.e, h.e);
    else out.push({ ...h });
  }
  return out;
}

export function useHighlighter(
  root: RefObject<HTMLElement | null>,
  highlights: HL[],
  setHighlights: (h: HL[]) => void,
  enabled: boolean,
  repaintKey: unknown,
) {
  // Pintar.
  useEffect(() => {
    if (!supported || !root.current) return;
    const ranges: Range[] = [];
    for (const h of highlights) {
      const block = root.current.querySelector(`[data-hl="${CSS.escape(h.b)}"]`);
      const r = block && rangeFor(block, h.s, h.e);
      if (r) ranges.push(r);
    }
    CSS.highlights.set(NAME, new Highlight(...ranges));
    return () => {
      CSS.highlights.delete(NAME);
    };
  }, [highlights, repaintKey, root]);

  const onMouseUp = useCallback(() => {
    if (!enabled || !root.current) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    if (range.collapsed) {
      // Clic sobre un subrayado: quitarlo.
      const block = (range.startContainer.parentElement ?? (range.startContainer as Element)).closest?.("[data-hl]");
      if (!block || !root.current.contains(block)) return;
      const at = offsetIn(block, range.startContainer, range.startOffset);
      if (at === null) return;
      const id = block.getAttribute("data-hl")!;
      const next = highlights.filter((h) => !(h.b === id && h.s <= at && at <= h.e));
      if (next.length !== highlights.length) setHighlights(next);
      return;
    }

    const added: HL[] = [];
    for (const block of root.current.querySelectorAll("[data-hl]")) {
      if (!range.intersectsNode(block)) continue;
      const id = block.getAttribute("data-hl")!;
      const total = textNodes(block).reduce((a, t) => a + t.data.length, 0);
      const s = block.contains(range.startContainer) ? offsetIn(block, range.startContainer, range.startOffset) ?? 0 : 0;
      const e = block.contains(range.endContainer) ? offsetIn(block, range.endContainer, range.endOffset) ?? total : total;
      if (e > s) added.push({ b: id, s, e });
    }
    if (added.length) {
      setHighlights(merge([...highlights, ...added]).slice(0, 300));
      sel.removeAllRanges();
    }
  }, [enabled, highlights, setHighlights, root]);

  // Móvil: se selecciona con pulsación larga y ajustando los tiradores, sin «mouseup». Se subraya cuando la
  // selección lleva un momento quieta.
  const latest = useRef(onMouseUp);
  latest.current = onMouseUp;
  useEffect(() => {
    if (!enabled || typeof matchMedia !== "function" || !matchMedia("(pointer: coarse)").matches) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      timer = setTimeout(() => latest.current(), 900);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [enabled]);

  return { onMouseUp, supported };
}
