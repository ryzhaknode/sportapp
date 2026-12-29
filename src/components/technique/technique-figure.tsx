import type { Drawing, Gear } from '@/lib/technique/drawings'
import { type Bone, type Figure, FLOOR_Y } from '@/lib/technique/figure'

export type TechniqueStep = 'start' | 'load' | 'return'

const COLOR = {
  body: '#dfe2e8',
  far: '#7f8694',
  active: '#fbbf24',
  pad: '#4a505c',
  bar: '#6a7180',
  cable: '#8f96a4',
  band: '#34d399',
  arrow: '#7dd3fc',
  floor: '#3a3f49',
}

const WIDTH: Record<Bone['part'], number> = {
  torso: 14,
  thigh: 11,
  shin: 9,
  foot: 6,
  upperArm: 8,
  forearm: 7,
}

/** Card colour around every limb, so an arm stays visible in front of the trunk. */
const OUTLINE = '#191b20'

const GEAR_WIDTH = { pad: 7, bar: 4, cable: 1.8, band: 4 }

/** The arm crosses the trunk, so it gets an outline; other joints merge smoothly. */
const isArm = (b: Bone): boolean => b.part === 'upperArm' || b.part === 'forearm'

const Body = ({ figure, active }: { figure: Figure; active: Drawing['active'] }) => {
  const line = (b: Bone) => ({ x1: b.from[0], y1: b.from[1], x2: b.to[0], y2: b.to[1] })
  const width = (b: Bone) => (b.wide ? 24 : WIDTH[b.part])
  const isActive = (b: Bone) => active.some((part) => part === b.part)
  const color = (b: Bone) => (isActive(b) ? COLOR.active : b.far ? COLOR.far : COLOR.body)
  const limb = (b: Bone, i: number) => (
    <line key={i} {...line(b)} strokeWidth={width(b)} stroke={color(b)} opacity={b.far && isActive(b) ? 0.55 : 1} />
  )
  const arms = figure.bones.filter(isArm)
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {figure.bones.filter((b) => !isArm(b)).map(limb)}
      <circle cx={figure.head[0]} cy={figure.head[1]} r={9} fill={COLOR.body} />
      {arms.map((b, i) => (
        <line key={i} {...line(b)} strokeWidth={width(b) + 4} stroke={OUTLINE} />
      ))}
      {arms.map(limb)}
    </g>
  )
}

const Equipment = ({ gear }: { gear: Gear[] }) => (
  <g strokeLinecap="round">
    {gear.map((g, i) => {
      if (g.kind === 'stack') {
        const [x, y] = g.at
        return (
          <g key={i} fill={COLOR.pad}>
            {Array.from({ length: 6 }, (_, n) => (
              <rect key={n} x={x} y={y + n * 9} width={12} height={7} rx={1.5} />
            ))}
          </g>
        )
      }
      if (g.kind === 'weight') {
        return (
          <circle key={i} cx={g.at[0]} cy={g.at[1]} r={7} fill={COLOR.pad} stroke={COLOR.cable} strokeWidth={2.5} />
        )
      }
      return (
        <line
          key={i}
          x1={g.from[0]}
          y1={g.from[1]}
          x2={g.to[0]}
          y2={g.to[1]}
          stroke={COLOR[g.kind]}
          strokeWidth={GEAR_WIDTH[g.kind]}
        />
      )
    })}
  </g>
)

/** Curved arrow; the head follows the end of the curve. */
const Arrow = ({ from, to, bow }: Drawing['arrow']) => {
  const [x1, y1] = from
  const [x2, y2] = to
  const len = Math.hypot(x2 - x1, y2 - y1) || 1
  const cx = (x1 + x2) / 2 + ((y2 - y1) / len) * bow
  const cy = (y1 + y2) / 2 - ((x2 - x1) / len) * bow
  const angle = Math.atan2(y2 - cy, x2 - cx)
  const wing = (turn: number) =>
    `${x2 - 8 * Math.cos(angle + turn)},${y2 - 8 * Math.sin(angle + turn)}`
  return (
    <g fill="none" stroke={COLOR.arrow} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} />
      <polyline points={`${wing(0.55)} ${x2},${y2} ${wing(-0.55)}`} />
    </g>
  )
}

/**
 * One step of an exercise. Steps with movement also show, faintly, the position
 * the body comes from, and an arrow along the way.
 */
export const TechniqueFigure = ({
  drawing,
  step,
  className,
}: {
  drawing: Drawing
  step: TechniqueStep
  className?: string
}) => {
  const { arrow } = drawing
  const current = step === 'load' ? drawing.load : drawing.start
  const gear = drawing.gear(current)
  const ghost = step === 'start' ? null : step === 'load' ? drawing.start : drawing.load
  return (
    <svg viewBox={drawing.viewBox} className={className} aria-hidden="true">
      {drawing.floor && (
        <line x1={8} x2={192} y1={FLOOR_Y + 2} y2={FLOOR_Y + 2} stroke={COLOR.floor} strokeWidth={3} strokeLinecap="round" />
      )}
      <Equipment gear={gear.filter((g) => g.kind !== 'weight')} />
      {ghost && (
        <g opacity={0.2}>
          <Body figure={ghost} active={[]} />
        </g>
      )}
      <Body figure={current} active={drawing.active} />
      <Equipment gear={gear.filter((g) => g.kind === 'weight')} />
      {step === 'load' && <Arrow {...arrow} />}
      {step === 'return' && <Arrow from={arrow.to} to={arrow.from} bow={-arrow.bow} />}
    </svg>
  )
}
