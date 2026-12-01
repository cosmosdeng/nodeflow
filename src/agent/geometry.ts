/**
 * Agent Interface — geometry helpers。
 * 语义归属与几何判定分离;归属语义走 assertions(assignment),几何只保留矩形判定。
 */
import { useGraphStore } from '../store/graphStore';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function nodeRect(id: string): Rect | null {
  const st = useGraphStore.getState();
  const n = st.nodes.find((x) => x.id === id);
  if (!n) return null;
  const w = n.measured?.width ?? n.width ?? 240;
  const h = n.measured?.height ?? n.height ?? 150;
  return { x: n.position?.x ?? 0, y: n.position?.y ?? 0, w: w || 240, h: h || 150 };
}

export function zoneRect(r: Rect): { l: number; t: number; r: number; b: number } {
  return { l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h };
}

/** 两个世界矩形是否重叠(边贴边不算重叠) */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
