import { GATEWAY_BRANCH_COLORS } from './gateway';

/**
 * 语义归属配色:参与方 / 阶段按语义面板中的顺序自动分配调色板颜色,
 * 与网关分支色同源(8 色循环),零配置。
 * 归属不存在或 id 不在顺序表内时返回 null(节点不显示该徽标)。
 */
export function semanticColorOf(order: readonly string[], id: string | null | undefined): string | null {
  if (!id) return null;
  const idx = order.indexOf(id);
  if (idx < 0) return null;
  return GATEWAY_BRANCH_COLORS[idx % GATEWAY_BRANCH_COLORS.length];
}
