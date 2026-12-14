/**
 * Forces Ant Design Select dropdowns to always open downward (no upward flip),
 * overriding topLeft/topRight fallback placements used by rc-trigger.
 */
export const DOWNWARD_SELECT_PLACEMENTS = {
  bottomLeft: {
    points: ['tl', 'bl'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: true, adjustY: false },
  },
  bottomRight: {
    points: ['tr', 'br'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: true, adjustY: false },
  },
  topLeft: {
    points: ['tl', 'bl'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: true, adjustY: false },
  },
  topRight: {
    points: ['tr', 'br'] as [string, string],
    offset: [0, 4] as [number, number],
    overflow: { adjustX: true, adjustY: false },
  },
};
