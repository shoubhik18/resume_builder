/** A4 at 96 DPI — shared by builder preview and print. */
export const A4_WIDTH_PX = 794;
export const A4_HEIGHT_PX = 1123;
export const A4_PAGE_GAP_PX = 24;

export function pageCountFromHeight(contentHeightPx: number): number {
  const h = Math.max(0, Number(contentHeightPx) || 0);
  if (h <= 0) return 1;
  return Math.max(1, Math.ceil(h / A4_HEIGHT_PX));
}
