/** Where the cursor is, seen from an icon: -1..1 on each axis, 0 at its centre. */
export type Look = { x: number; y: number };

/** Screen px from an icon's centre that a Look of length 1 stands for. */
export const LOOK_REACH = 220;
