/**
 * Geometry of the technique drawings. A pose names only what matters (where the
 * hips, hands and feet are); elbows and knees are solved from the limb lengths,
 * so the body keeps its proportions between the two poses of an exercise.
 *
 * Units are SVG units; y grows down and the floor is at FLOOR_Y.
 */
export type Point = readonly [number, number]

export const FLOOR_Y = 142

export const LENGTH = { torso: 42, neck: 17, upperArm: 22, forearm: 22, thigh: 32, shin: 32, foot: 11 }

export type BodyPart = 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin'

export interface Bone {
  part: BodyPart | 'foot'
  from: Point
  to: Point
  /** The limb on the far side of the body. */
  far: boolean
  /** Seen from the front: a wider trunk. */
  wide?: boolean
}

export interface Figure {
  head: Point
  bones: Bone[]
  /** Points equipment and arrows can attach to. */
  joints: Record<'hip' | 'shoulder' | 'hand' | 'elbow' | 'foot' | 'knee', Point> &
    Partial<Record<'hand2' | 'elbow2' | 'foot2' | 'knee2' | 'toe', Point>>
}

const rad = (deg: number): number => (deg * Math.PI) / 180
const add = (p: Point, dx: number, dy: number): Point => [p[0] + dx, p[1] + dy]
export const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1])

/**
 * Middle joint of a two-bone limb. `bend` picks the side: +1 puts the elbow of
 * a hanging arm behind the body, −1 puts the knee of a standing leg in front.
 */
export const solveJoint = (from: Point, to: Point, l1: number, l2: number, bend: 1 | -1): Point => {
  const d = Math.max(0.01, Math.min(distance(from, to), l1 + l2))
  const ux = (to[0] - from[0]) / distance(from, to)
  const uy = (to[1] - from[1]) / distance(from, to)
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
  return [from[0] + a * ux - bend * h * uy, from[1] + a * uy + bend * h * ux]
}

export interface SidePose {
  hip: Point
  /** Degrees from vertical; positive leans forward (to the right). */
  torso: number
  /** Extra head tilt on top of the torso angle. */
  neck?: number
  hand: Point
  elbow?: 1 | -1
  /** Fixes the elbow when the upper arm points at the viewer. */
  elbowAt?: Point
  foot: Point
  knee?: 1 | -1
  /** Direction of the toes: 0 is right, −90 is up. */
  toes?: number
  far?: { foot?: Point; toes?: number; hand?: Point; elbow?: 1 | -1 }
}

/** A person seen from the side, facing right. */
export const sideFigure = (pose: SidePose): Figure => {
  const { hip } = pose
  const shoulder = add(hip, LENGTH.torso * Math.sin(rad(pose.torso)), -LENGTH.torso * Math.cos(rad(pose.torso)))
  const headAngle = rad(pose.torso + (pose.neck ?? 0))
  const head = add(shoulder, LENGTH.neck * Math.sin(headAngle), -LENGTH.neck * Math.cos(headAngle))
  const elbow =
    pose.elbowAt ?? solveJoint(shoulder, pose.hand, LENGTH.upperArm, LENGTH.forearm, pose.elbow ?? 1)
  const knee = solveJoint(hip, pose.foot, LENGTH.thigh, LENGTH.shin, pose.knee ?? -1)
  const toe = (foot: Point, deg: number): Point =>
    add(foot, LENGTH.foot * Math.cos(rad(deg)), LENGTH.foot * Math.sin(rad(deg)))

  const bones: Bone[] = []
  const joints: Figure['joints'] = { hip, shoulder, hand: pose.hand, elbow, foot: pose.foot, knee, toe: toe(pose.foot, pose.toes ?? 0) }
  if (pose.far?.foot) {
    const knee2 = solveJoint(hip, pose.far.foot, LENGTH.thigh, LENGTH.shin, pose.knee ?? -1)
    bones.push(
      { part: 'thigh', from: hip, to: knee2, far: true },
      { part: 'shin', from: knee2, to: pose.far.foot, far: true },
      { part: 'foot', from: pose.far.foot, to: toe(pose.far.foot, pose.far.toes ?? 0), far: true },
    )
    joints.foot2 = pose.far.foot
    joints.knee2 = knee2
  }
  if (pose.far?.hand) {
    const elbow2 = solveJoint(shoulder, pose.far.hand, LENGTH.upperArm, LENGTH.forearm, pose.far.elbow ?? 1)
    bones.push(
      { part: 'upperArm', from: shoulder, to: elbow2, far: true },
      { part: 'forearm', from: elbow2, to: pose.far.hand, far: true },
    )
    joints.hand2 = pose.far.hand
    joints.elbow2 = elbow2
  }
  bones.push(
    { part: 'torso', from: hip, to: shoulder, far: false },
    { part: 'thigh', from: hip, to: knee, far: false },
    { part: 'shin', from: knee, to: pose.foot, far: false },
    { part: 'foot', from: pose.foot, to: toe(pose.foot, pose.toes ?? 0), far: false },
    { part: 'upperArm', from: shoulder, to: elbow, far: false },
    { part: 'forearm', from: elbow, to: pose.hand, far: false },
  )
  return { head, bones, joints }
}

export interface FrontPose {
  /** Middle of the pelvis. */
  hip: Point
  /** Left and right as the viewer sees them. */
  hands: readonly [Point, Point]
  feet: readonly [Point, Point]
}

const SHOULDER_HALF = 13
const HIP_HALF = 7

/** A person facing the viewer. `hand`/`foot` are on the right, `hand2`/`foot2` on the left. */
export const frontFigure = ({ hip, hands, feet }: FrontPose): Figure => {
  const chest = add(hip, 0, -LENGTH.torso)
  const bones: Bone[] = [{ part: 'torso', from: hip, to: add(chest, 0, 7), far: false, wide: true }]
  const side = (i: 0 | 1) => {
    const sign = i === 0 ? -1 : 1
    const bend = i === 0 ? 1 : -1
    const shoulder = add(chest, sign * SHOULDER_HALF, 2)
    const socket = add(hip, sign * HIP_HALF, 0)
    const elbow = solveJoint(shoulder, hands[i], LENGTH.upperArm, LENGTH.forearm, bend)
    const knee = solveJoint(socket, feet[i], LENGTH.thigh, LENGTH.shin, bend)
    bones.push(
      { part: 'torso', from: chest, to: shoulder, far: false },
      { part: 'thigh', from: socket, to: knee, far: false },
      { part: 'shin', from: knee, to: feet[i], far: false },
      { part: 'foot', from: feet[i], to: add(feet[i], sign * 6, 2), far: false },
      { part: 'upperArm', from: shoulder, to: elbow, far: false },
      { part: 'forearm', from: elbow, to: hands[i], far: false },
    )
    return { elbow, knee }
  }
  const left = side(0)
  const right = side(1)
  return {
    head: add(chest, 0, -LENGTH.neck + 1),
    bones,
    joints: {
      hip,
      shoulder: chest,
      hand: hands[1],
      elbow: right.elbow,
      foot: feet[1],
      knee: right.knee,
      hand2: hands[0],
      elbow2: left.elbow,
      foot2: feet[0],
      knee2: left.knee,
    },
  }
}

export interface TopPose {
  elbows: readonly [Point, Point]
  hands: readonly [Point, Point]
}

export const TOP_CENTER: Point = [100, 92]
const TOP_SHOULDER_HALF = 26

/** A person seen from above, facing up the page. */
export const topFigure = ({ elbows, hands }: TopPose): Figure => {
  const left = add(TOP_CENTER, -TOP_SHOULDER_HALF, 0)
  const right = add(TOP_CENTER, TOP_SHOULDER_HALF, 0)
  const arm = (shoulder: Point, elbow: Point, hand: Point): Bone[] => [
    { part: 'upperArm', from: shoulder, to: elbow, far: false },
    { part: 'forearm', from: elbow, to: hand, far: false },
  ]
  return {
    head: TOP_CENTER,
    bones: [
      ...arm(left, elbows[0], hands[0]),
      ...arm(right, elbows[1], hands[1]),
      { part: 'torso', from: left, to: right, far: false },
    ],
    joints: {
      hip: TOP_CENTER,
      shoulder: TOP_CENTER,
      foot: TOP_CENTER,
      knee: TOP_CENTER,
      hand: hands[1],
      elbow: elbows[1],
      hand2: hands[0],
      elbow2: elbows[0],
    },
  }
}
