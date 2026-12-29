import {
  type BodyPart,
  type Figure,
  FLOOR_Y,
  frontFigure,
  type FrontPose,
  type Point,
  sideFigure,
  type SidePose,
  topFigure,
  type TopPose,
} from '@/lib/technique/figure'

/** Equipment: `pad` is upholstery, `bar` metal, `cable` a rope or lever, `band` elastic. */
export type Gear =
  | { kind: 'pad' | 'bar' | 'cable' | 'band'; from: Point; to: Point }
  | { kind: 'weight'; at: Point }
  | { kind: 'stack'; at: Point }

export interface Drawing {
  start: Figure
  load: Figure
  /** Body parts doing the work, highlighted. */
  active: BodyPart[]
  gear: (figure: Figure) => Gear[]
  /** Path of the moving point from the start to the loaded position. */
  arrow: { from: Point; to: Point; bow: number }
  floor: boolean
  view?: string
  /** Same crop for every step of the exercise. */
  viewBox: string
}

type Joint = keyof Figure['joints']
type Extra = {
  active: BodyPart[]
  track: Joint
  /** Moves the arrow off the limb it follows. */
  shift?: Point
  /** Curves the arrow; the sign picks the side. */
  bow?: number
  gear?: (j: Figure['joints']) => Gear[]
  view?: string
}

/** Crops the empty space above (and, seen from above, below) the body and equipment. */
const crop = (figures: Figure[], gear: Gear[], arrow: Drawing['arrow'], floor: boolean): string => {
  const ys = [
    ...figures.flatMap((f) => [f.head[1] - 10, ...f.bones.flatMap((b) => [b.from[1], b.to[1]])]),
    ...gear.flatMap((g) =>
      g.kind === 'stack' ? [g.at[1], g.at[1] + 54] : g.kind === 'weight' ? [g.at[1] - 8] : [g.from[1], g.to[1]],
    ),
    arrow.from[1],
    arrow.to[1],
  ]
  const top = Math.floor(Math.min(...ys) - 10)
  const bottom = floor ? FLOOR_Y + 6 : Math.ceil(Math.max(...ys) + 14)
  return `0 ${top} 200 ${bottom - top}`
}

const build = (start: Figure, load: Figure, extra: Extra, floor: boolean): Drawing => {
  const [dx, dy] = extra.shift ?? [0, 0]
  const at = (f: Figure): Point => {
    const [x, y] = f.joints[extra.track]!
    return [x + dx, y + dy]
  }
  const gear = (f: Figure) => extra.gear?.(f.joints) ?? []
  const arrow = { from: at(start), to: at(load), bow: extra.bow ?? 0 }
  return {
    start,
    load,
    active: extra.active,
    gear,
    arrow,
    floor,
    view: extra.view,
    viewBox: crop([start, load], [...gear(start), ...gear(load)], arrow, floor),
  }
}
const side = (start: SidePose, load: SidePose, extra: Extra) =>
  build(sideFigure(start), sideFigure(load), extra, true)
const front = (start: FrontPose, load: FrontPose, extra: Extra) =>
  build(frontFigure(start), frontFigure(load), { view: 'Вигляд спереду', ...extra }, true)
const top = (start: TopPose, load: TopPose, extra: Extra) =>
  build(topFigure(start), topFigure(load), { view: 'Вигляд згори', ...extra }, false)

const pad = (x1: number, y1: number, x2: number, y2: number): Gear => ({ kind: 'pad', from: [x1, y1], to: [x2, y2] })
const bar = (x1: number, y1: number, x2: number, y2: number): Gear => ({ kind: 'bar', from: [x1, y1], to: [x2, y2] })
const cable = (from: Point, to: Point): Gear => ({ kind: 'cable', from, to })
const band = (from: Point, to: Point): Gear => ({ kind: 'band', from, to })
const weight = (at: Point): Gear => ({ kind: 'weight', at })
const stack = (x: number, y: number): Gear => ({ kind: 'stack', at: [x, y] })

/** Seat with a backrest for a person sitting with the hips at `x`,`y`. */
const chair = (x: number, y: number, lean: number): Gear[] => [
  bar(x + 6, y + 12, x + 6, FLOOR_Y),
  pad(x - 8, y + 10, x + 24, y + 10),
  pad(x - 11, y + 2, x - 11 - lean, y - 44),
]

/** Elastic loop just above the knee, across the thigh. */
const thighBand = (j: Figure['joints']): Gear => {
  const [hx, hy] = j.hip
  const [kx, ky] = j.knee
  const len = Math.hypot(kx - hx, ky - hy)
  const [ux, uy] = [(kx - hx) / len, (ky - hy) / len]
  const [cx, cy] = [hx + (kx - hx) * 0.78, hy + (ky - hy) * 0.78]
  return band([cx - uy * 8, cy + ux * 8], [cx + uy * 8, cy - ux * 8])
}

/** Sled direction of the leg press: 40° up from the hips. */
const SLED: Point = [0.766, -0.643]
const LEG_PRESS_HIP: Point = [70, 112]
const sledFoot = (d: number): Point => [LEG_PRESS_HIP[0] + SLED[0] * d, LEG_PRESS_HIP[1] + SLED[1] * d]

const STAND_FEET = [[90, 138], [110, 138]] as const

/** Drawings by the exercise key of src/lib/program/seed.ts. */
export const DRAWINGS: Record<string, Drawing> = {
  leg_press: side(
    { hip: LEG_PRESS_HIP, torso: -45, neck: 12, hand: [68, 116], foot: sledFoot(61), toes: -130 },
    { hip: LEG_PRESS_HIP, torso: -45, neck: 12, hand: [68, 116], foot: sledFoot(42), toes: -130 },
    {
      active: ['thigh'],
      track: 'foot',
      shift: [14, 18],
      gear: (j) => {
        const [x, y] = [j.foot[0] + SLED[0] * 6, j.foot[1] + SLED[1] * 6]
        return [
          bar(92, 130, 160, 73),
          bar(92, 130, 92, FLOOR_Y),
          pad(66, 122, 30, 86),
          pad(66, 122, 82, 124),
          bar(x + 15, y + 18, x - 13, y - 15),
        ]
      },
    },
  ),
  leg_extension: side(
    { hip: [80, 92], torso: -8, hand: [80, 93], foot: [108, 124] },
    { hip: [80, 92], torso: -8, hand: [80, 93], foot: [142, 84], toes: -75 },
    {
      active: ['thigh'],
      track: 'foot',
      shift: [16, 4],
      bow: 10,
      gear: (j) => [...chair(80, 92, 6), cable(j.knee, j.foot), weight([j.foot[0] + (j.foot[1] > 110 ? 8 : -2), j.foot[1] - 9])],
    },
  ),
  goblet_squat: side(
    { hip: [96, 78], torso: 3, hand: [110, 54], foot: [98, 138] },
    { hip: [64, 100], torso: 24, neck: -14, hand: [95, 78], foot: [98, 138] },
    {
      active: ['thigh'],
      track: 'hip',
      shift: [-20, -6],
      bow: 6,
      gear: (j) => [pad(36, 112, 72, 112), bar(42, 114, 42, FLOOR_Y), bar(66, 114, 66, FLOOR_Y), weight([j.hand[0] + 4, j.hand[1]])],
    },
  ),
  split_squat: side(
    { hip: [100, 84], torso: 2, hand: [103, 80], foot: [128, 138], far: { foot: [66, 134], toes: 45 } },
    { hip: [100, 107], torso: 2, hand: [103, 103], foot: [128, 138], far: { foot: [62, 131], toes: 55 } },
    { active: ['thigh'], track: 'hip', shift: [-34, -14] },
  ),
  leg_curl_seated: side(
    { hip: [72, 92], torso: -8, hand: [90, 74], foot: [134, 95], toes: -80 },
    { hip: [72, 92], torso: -8, hand: [90, 74], foot: [97, 123], toes: 10 },
    {
      active: ['thigh'],
      track: 'foot',
      shift: [12, 8],
      bow: 10,
      gear: (j) => [
        ...chair(72, 92, 6),
        pad(88, 81, 104, 81),
        cable(j.knee, j.foot),
        weight(j.foot[0] > 120 ? [j.foot[0] - 3, j.foot[1] + 9] : [j.foot[0] - 9, j.foot[1] - 2]),
      ],
    },
  ),
  leg_curl_lying: side(
    { hip: [90, 92], torso: 90, neck: -12, hand: [142, 114], foot: [28, 92], toes: 110 },
    { hip: [90, 92], torso: 90, neck: -12, hand: [142, 114], foot: [66, 61], toes: 190 },
    {
      active: ['thigh'],
      track: 'foot',
      shift: [-10, -10],
      bow: -12,
      gear: (j) => [
        pad(56, 104, 150, 104),
        bar(72, 106, 72, FLOOR_Y),
        bar(136, 106, 136, FLOOR_Y),
        weight(j.foot[1] > 80 ? [j.foot[0] + 4, j.foot[1] - 9] : [j.foot[0] + 9, j.foot[1] + 3]),
      ],
    },
  ),
  glute_bridge: side(
    { hip: [92, 134], torso: -90, hand: [90, 137], elbow: -1, foot: [128, 137] },
    { hip: [86, 113], torso: -120, neck: 30, hand: [90, 137], elbow: -1, foot: [128, 137] },
    { active: ['thigh', 'torso'], track: 'hip', shift: [-8, -16], gear: (j) => [thighBand(j)] },
  ),
  band_steps: front(
    { hip: [82, 77], hands: [[74, 71], [90, 71]], feet: [[72, 138], [92, 138]] },
    { hip: [102, 79], hands: [[94, 73], [110, 73]], feet: [[76, 138], [128, 138]] },
    { active: ['thigh'], track: 'foot', shift: [6, -14], bow: -8, gear: (j) => [band(j.knee2!, j.knee)] },
  ),
  chest_press: side(
    { hip: [66, 98], torso: 0, hand: [80, 64], foot: [94, 138] },
    { hip: [66, 98], torso: 0, hand: [108, 62], foot: [94, 138] },
    {
      active: ['torso', 'upperArm'],
      track: 'hand',
      shift: [4, -14],
      gear: (j) => [...chair(66, 98, 0), cable([104, 126], j.hand), bar(j.hand[0], j.hand[1] - 7, j.hand[0], j.hand[1] + 7), bar(104, 126, 104, FLOOR_Y)],
    },
  ),
  incline_db: side(
    { hip: [88, 108], torso: -60, neck: 6, hand: [62, 68], elbowAt: [61, 91], foot: [120, 138] },
    { hip: [88, 108], torso: -60, neck: 6, hand: [55, 45], foot: [120, 138] },
    {
      active: ['torso', 'upperArm'],
      track: 'hand',
      shift: [16, 0],
      gear: (j) => [pad(90, 119, 42, 92), pad(90, 119, 106, 119), bar(94, 121, 94, FLOOR_Y), bar(58, 104, 58, FLOOR_Y), weight(j.hand)],
    },
  ),
  push_up: side(
    { hip: [97.8, 111], torso: 68.8, hand: [140, 138], foot: [39, 134], toes: 60 },
    { hip: [101.7, 127], torso: 84.5, hand: [140, 138], foot: [39, 134], toes: 60 },
    { active: ['torso', 'upperArm'], track: 'shoulder', shift: [28, -6] },
  ),
  row_cable: side(
    { hip: [58, 104], torso: 0, hand: [100, 71], foot: [118, 109], toes: -80 },
    { hip: [58, 104], torso: 0, hand: [75, 82], foot: [118, 109], toes: -80 },
    {
      active: ['torso', 'upperArm'],
      track: 'hand',
      shift: [6, -14],
      gear: (j) => [pad(38, 114, 88, 114), bar(48, 116, 48, FLOOR_Y), bar(80, 116, 80, FLOOR_Y), bar(126, 92, 126, 124), bar(126, 124, 164, 124), stack(164, 40), cable(j.hand, [164, 84])],
    },
  ),
  lat_pulldown: side(
    { hip: [84, 104], torso: -8, hand: [90, 20], foot: [112, 138] },
    { hip: [84, 104], torso: -8, hand: [94, 59], foot: [112, 138] },
    {
      active: ['torso', 'upperArm'],
      track: 'hand',
      shift: [14, 0],
      gear: (j) => [
        pad(72, 114, 104, 114),
        bar(88, 116, 88, FLOOR_Y),
        pad(j.knee[0] - 12, j.knee[1] - 10, j.knee[0] + 2, j.knee[1] - 10),
        cable([98, -8], j.hand),
        bar(98, -8, 164, -8),
        stack(164, 40),
        bar(j.hand[0] - 5, j.hand[1], j.hand[0] + 5, j.hand[1]),
      ],
    },
  ),
  chest_supported_row: side(
    { hip: [70, 98], torso: 45, neck: -10, hand: [104, 109], foot: [44, 138] },
    { hip: [70, 98], torso: 45, neck: -10, hand: [90, 92], foot: [44, 138] },
    {
      active: ['torso', 'upperArm'],
      track: 'hand',
      shift: [18, 4],
      gear: (j) => [pad(78, 106, 108, 76), bar(92, 94, 82, FLOOR_Y), bar(92, 94, 116, FLOOR_Y), weight(j.hand)],
    },
  ),
  lateral_raise: front(
    { hip: [100, 74], hands: [[80, 75], [120, 75]], feet: STAND_FEET },
    { hip: [100, 74], hands: [[46, 37], [154, 37]], feet: STAND_FEET },
    { active: ['upperArm'], track: 'hand', shift: [10, 2], bow: 10, gear: (j) => [weight(j.hand2!), weight(j.hand)] },
  ),
  lateral_raise_cable: front(
    { hip: [92, 74], hands: [[42, 54], [110, 76]], feet: [[82, 138], [102, 138]] },
    { hip: [92, 74], hands: [[42, 54], [146, 37]], feet: [[82, 138], [102, 138]] },
    {
      active: ['upperArm'],
      track: 'hand',
      shift: [10, 2],
      bow: 10,
      gear: (j) => [stack(28, 24), bar(42, 20, 42, FLOOR_Y), cable([42, 132], j.hand)],
    },
  ),
  external_rotation_band: top(
    { elbows: [[70, 88], [130, 88]], hands: [[86, 60], [114, 60]] },
    { elbows: [[70, 88], [130, 88]], hands: [[44, 69], [156, 69]] },
    { active: ['forearm'], track: 'hand', shift: [4, -12], bow: -8, gear: (j) => [band(j.hand2!, j.hand)] },
  ),
  external_rotation_cable: top(
    { elbows: [[70, 86], [130, 88]], hands: [[84, 74], [104, 70]] },
    { elbows: [[70, 86], [130, 88]], hands: [[84, 74], [152, 65]] },
    { active: ['forearm'], track: 'hand', shift: [0, -14], bow: -10, gear: (j) => [stack(12, 36), cable([24, 66], j.hand)] },
  ),
  pallof_press: top(
    { elbows: [[66, 74], [134, 74]], hands: [[97, 68], [103, 68]] },
    { elbows: [[86, 64], [114, 64]], hands: [[97, 36], [103, 36]] },
    { active: ['torso'], track: 'hand', shift: [18, 0], gear: (j) => [stack(12, 36), cable([24, 66], j.hand2!)] },
  ),
  side_plank: side(
    { hip: [92, 133], torso: -64.7, hand: [68, 138], elbowAt: [54, 137], foot: [154, 136], toes: -60, far: { hand: [90, 122] } },
    { hip: [93, 122], torso: -78, hand: [66, 138], elbowAt: [52, 136], foot: [155, 136], toes: -60, far: { hand: [90, 111] } },
    { active: ['torso'], track: 'hip', shift: [12, -20] },
  ),
  plank: side(
    { hip: [86, 114], torso: 90, neck: -6, hand: [148, 138], elbowAt: [128, 136], foot: [34, 136], toes: 150 },
    { hip: [86.6, 121], torso: 80, hand: [148, 138], elbowAt: [128, 136], foot: [23, 133], toes: 60 },
    { active: ['torso'], track: 'knee', shift: [4, -34] },
  ),
  cable_curl: side(
    { hip: [84, 76], torso: 0, hand: [94, 75], foot: [84, 138] },
    { hip: [84, 76], torso: 0, hand: [100, 41], foot: [84, 138] },
    { active: ['upperArm'], track: 'hand', shift: [12, 0], bow: 8, gear: (j) => [stack(158, 40), cable([158, 134], j.hand)] },
  ),
  db_curl: side(
    { hip: [80, 100], torso: -5, hand: [86, 100], foot: [110, 138] },
    { hip: [80, 100], torso: -5, hand: [94, 66], foot: [110, 138] },
    { active: ['upperArm'], track: 'hand', shift: [16, -4], bow: 8, gear: (j) => [...chair(80, 100, 4), weight(j.hand)] },
  ),
  triceps_overhead: side(
    { hip: [96, 76], torso: 10, hand: [97, 12], elbowAt: [118, 19], foot: [112, 137], far: { foot: [76, 134], toes: 20 } },
    { hip: [96, 76], torso: 10, hand: [137, 8], elbowAt: [118, 19], foot: [112, 137], far: { foot: [76, 134], toes: 20 } },
    { active: ['upperArm'], track: 'hand', shift: [2, -8], bow: -6, gear: (j) => [stack(24, 40), cable([36, 28], j.hand)] },
  ),
  triceps_pushdown: side(
    { hip: [80, 76], torso: 6, hand: [102, 43], elbowAt: [85, 56], foot: [80, 138] },
    { hip: [80, 76], torso: 6, hand: [93, 76.5], elbowAt: [85, 56], foot: [80, 138] },
    { active: ['upperArm'], track: 'hand', shift: [14, 0], bow: 6, gear: (j) => [bar(114, -8, 164, -8), stack(158, 40), cable([114, -8], j.hand)] },
  ),
  calf_raise: side(
    { hip: [93, 74], torso: 0, hand: [130, 50], foot: [92, 136], toes: -22 },
    { hip: [95, 60], torso: 0, hand: [131, 42], foot: [94, 122], toes: 48 },
    { active: ['shin'], track: 'foot', shift: [-16, 0], gear: () => [pad(102, 138, 132, 138), bar(138, 10, 138, FLOOR_Y)] },
  ),
}
