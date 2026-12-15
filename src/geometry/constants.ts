/** One world unit equals one standard tile edge. */
export const TILE_SIZE_CM = 30;

/** Ruler tick spacing printed along plate edges, in tile units. */
export const RULER_STEP = 1 / 16;

/** Below this distance two points are treated as the same point. */
export const POINT_EPSILON = 1e-7;

/** Pieces smaller than this area are dust and disappear after a cut. */
export const MIN_PIECE_AREA = 0.012;

/** Number of straight segments used to approximate a full circle. */
export const ARC_SEGMENTS_PER_TURN = 96;
