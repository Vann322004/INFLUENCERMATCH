/**
 * Forces Ant Design Select dropdowns to always open downward (no upward flip).
 */
export const DOWNWARD_SELECT_PLACEMENTS = {
  bottomLeft: {
    points: ['tl', 'bl'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: 1, adjustY: 0 },
  },
  bottomRight: {
    points: ['tr', 'br'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: 1, adjustY: 0 },
  },
};
