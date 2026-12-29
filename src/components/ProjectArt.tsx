import { useId } from 'react'
import type { Project } from '../content/types'

/**
 * Illustrated covers for projects without screenshots. Purely decorative:
 * no numbers or results are drawn, so nothing here can read as data.
 */
export function ProjectArt({ kind }: { kind: NonNullable<Project['art']> }) {
  // Unique per instance: the same cover can be on the card and in the modal.
  const uid = useId().replace(/:/g, '')
  const bg = `pa-bg-${uid}`
  const grid = `pa-grid-${uid}`
  return (
    <svg className={`project-art project-art--${kind}`} viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0d1222" />
          <stop offset="1" stopColor="#060810" />
        </linearGradient>
        <pattern id={grid} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0v32" fill="none" stroke="rgba(160,180,255,0.07)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="640" height="360" fill={`url(#${bg})`} />
      <rect width="640" height="360" fill={`url(#${grid})`} />
      {kind === 'clips' && <Clips />}
      {kind === 'sentiment' && <Sentiment />}
      {kind === 'launch' && <Launch />}
      {kind === 'studio' && <Studio />}
      {kind === 'explainer' && <Explainer />}
      {kind === 'autopilot' && <Autopilot />}
    </svg>
  )
}

/** A long video's waveform; three moments rise into vertical Shorts. */
function Clips() {
  const bars = Array.from({ length: 96 }, (_, i) => 6 + ((i * 37) % 23) + Math.abs(Math.sin(i * 0.7)) * 14)
  const moments = [
    { from: 14, to: 22, x: 150, color: '#ff3b4e', tag: 'funny' },
    { from: 44, to: 52, x: 320, color: '#b98cff', tag: 'tense' },
    { from: 72, to: 80, x: 490, color: '#ffb547', tag: 'satisfying' },
  ]
  const barX = (i: number) => 32 + i * 6
  return (
    <g>
      {bars.map((h, i) => {
        const m = moments.find((mo) => i >= mo.from && i < mo.to)
        return <rect key={i} x={barX(i)} y={318 - h} width="3.2" height={h * 2} rx="1.6" fill={m ? m.color : 'rgba(150,170,230,0.32)'} />
      })}
      {moments.map((m) => {
        const cx = (barX(m.from) + barX(m.to - 1)) / 2 + 1.6
        return (
          <g key={m.tag}>
            <path d={`M${cx} 292 C ${cx} 262, ${m.x} 262, ${m.x} 236`} fill="none" stroke={m.color} strokeWidth="1.5" strokeDasharray="4 4" opacity="0.8" />
            <rect x={m.x - 45} y="58" width="90" height="160" rx="12" fill="rgba(10,14,28,0.9)" stroke={m.color} strokeWidth="1.5" />
            <rect x={m.x - 37} y="66" width="74" height="112" rx="7" fill={m.color} opacity="0.16" />
            <path d={`M${m.x - 8} 108 l18 14 -18 14 z`} fill={m.color} />
            <rect x={m.x - 34} y="188" width="52" height="5" rx="2.5" fill="rgba(230,236,255,0.55)" />
            <rect x={m.x - 34} y="199" width="34" height="5" rx="2.5" fill="rgba(230,236,255,0.3)" />
            <text x={m.x} y="44" textAnchor="middle" className="project-art__tag" fill={m.color}>
              {m.tag}
            </text>
          </g>
        )
      })}
      <text x="32" y="352" className="project-art__label">
        long video → moments by feeling → 9:16 shorts
      </text>
    </g>
  )
}

/** Three messages, each tagged with the sentiment the model gives it. */
function Sentiment() {
  const rows = [
    { y: 62, w: [210, 150], tag: 'positive', color: '#3ee08f' },
    { y: 150, w: [250, 120], tag: 'neutral', color: '#9aa6c8' },
    { y: 238, w: [190, 170], tag: 'negative', color: '#ff3b4e' },
  ]
  return (
    <g>
      {rows.map((r, i) => (
        <g key={r.tag} transform={`translate(${i % 2 ? 120 : 60} 0)`}>
          <rect x="0" y={r.y} width="320" height="70" rx="16" fill="rgba(14,19,36,0.92)" stroke="rgba(180,195,255,0.18)" />
          <rect x="22" y={r.y + 20} width={r.w[0]} height="8" rx="4" fill="rgba(230,236,255,0.55)" />
          <rect x="22" y={r.y + 40} width={r.w[1]} height="8" rx="4" fill="rgba(230,236,255,0.28)" />
          <rect x="336" y={r.y + 20} width="112" height="30" rx="15" fill="none" stroke={r.color} strokeWidth="1.5" />
          <circle cx="354" cy={r.y + 35} r="5" fill={r.color} />
          <text x="368" y={r.y + 40} className="project-art__tag" fill={r.color}>
            {r.tag}
          </text>
        </g>
      ))}
      <text x="32" y="346" className="project-art__label">
        text in → BERT-based model → sentiment out
      </text>
    </g>
  )
}

/** Launch arc, booster return and the landing pad it should hit. */
function Launch() {
  const dots = Array.from({ length: 26 }, (_, i) => ({
    x: 70 + ((i * 53) % 230),
    y: 220 + ((i * 29) % 90),
    ok: (i * 7) % 3 !== 0,
  }))
  return (
    <g>
      <ellipse cx="420" cy="120" rx="190" ry="54" fill="none" stroke="rgba(120,150,255,0.25)" strokeDasharray="3 6" />
      <path d="M120 318 C 180 120, 360 40, 520 96" fill="none" stroke="#3d7bff" strokeWidth="2" strokeDasharray="6 6" />
      <path d="M430 66 C 480 130, 520 220, 540 300" fill="none" stroke="#ffb547" strokeWidth="2" />
      <path d="M534 286 l6 -16 6 16 v14 h-12 z" fill="#e9eefc" />
      <rect x="510" y="314" width="60" height="6" rx="3" fill="#ffb547" />
      <path d="M112 322 h16" stroke="#3d7bff" strokeWidth="4" strokeLinecap="round" />
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r="4" fill={d.ok ? '#36e0c2' : '#ff3b4e'} opacity="0.75" />
      ))}
      <text x="96" y="346" className="project-art__label">
        launch site
      </text>
      <text x="456" y="56" className="project-art__label">
        orbit
      </text>
      <text x="500" y="346" className="project-art__label">
        landing?
      </text>
    </g>
  )
}

const STAGES = [
  { tag: 'story', color: '#ff3b4e' },
  { tag: 'scenes', color: '#ffb547' },
  { tag: 'voice', color: '#b98cff' },
  { tag: 'captions', color: '#36e0c2' },
  { tag: 'render', color: '#3d7bff' },
]

/** One small picture per pipeline stage. */
function StageGlyph({ i, cx, cy, color }: { i: number; cx: number; cy: number; color: string }) {
  if (i === 0)
    return (
      <g fill={color}>
        <rect x={cx - 24} y={cy - 14} width="48" height="4" rx="2" />
        <rect x={cx - 24} y={cy - 4} width="40" height="4" rx="2" opacity="0.7" />
        <rect x={cx - 24} y={cy + 6} width="30" height="4" rx="2" opacity="0.45" />
      </g>
    )
  if (i === 1)
    return (
      <g>
        <rect x={cx - 24} y={cy - 16} width="48" height="32" rx="4" fill="none" stroke={color} strokeWidth="1.5" />
        <circle cx={cx + 12} cy={cy - 6} r="4" fill={color} />
        <path d={`M${cx - 21} ${cy + 13} l14 -14 10 9 8 -6 10 11 z`} fill={color} opacity="0.6" />
      </g>
    )
  if (i === 2)
    return (
      <g fill={color}>
        {[6, 14, 22, 12, 26, 16, 8, 18, 10].map((h, k) => (
          <rect key={k} x={cx - 26 + k * 6} y={cy - h / 2} width="3" height={h} rx="1.5" />
        ))}
      </g>
    )
  if (i === 3)
    return (
      <g>
        <rect x={cx - 24} y={cy - 16} width="48" height="32" rx="4" fill="none" stroke={color} strokeWidth="1.5" opacity="0.6" />
        <rect x={cx - 15} y={cy + 3} width="30" height="4" rx="2" fill={color} />
        <rect x={cx - 10} y={cy + 9} width="20" height="3" rx="1.5" fill={color} opacity="0.6" />
      </g>
    )
  return (
    <g>
      <circle cx={cx} cy={cy} r="16" fill="none" stroke={color} strokeWidth="1.5" />
      <path d={`M${cx - 5} ${cy - 8} l13 8 -13 8 z`} fill={color} />
    </g>
  )
}

/** Five pipeline stages feeding a strip of vertical frames. */
function Studio() {
  const x = (i: number) => 32 + i * 120
  return (
    <g>
      {STAGES.map((s, i) => (
        <g key={s.tag}>
          {i > 0 && (
            <g stroke="rgba(200,210,255,0.5)" strokeWidth="1.5" fill="none">
              <path d={`M${x(i) - 22} 106 h14`} strokeDasharray="3 3" />
              <path d={`M${x(i) - 9} 101 l6 5 -6 5`} />
            </g>
          )}
          <rect x={x(i)} y="70" width="96" height="72" rx="12" fill="rgba(10,14,28,0.9)" stroke={s.color} strokeWidth="1.5" />
          <StageGlyph i={i} cx={x(i) + 48} cy={106} color={s.color} />
          <text x={x(i) + 48} y="166" textAnchor="middle" className="project-art__tag" fill={s.color}>
            {s.tag}
          </text>
        </g>
      ))}
      <rect x="20" y="194" width="600" height="124" rx="6" fill="rgba(8,10,20,0.95)" stroke="rgba(160,180,255,0.15)" />
      {Array.from({ length: 30 }, (_, i) => (
        <g key={i} fill="rgba(160,180,255,0.22)">
          <rect x={30 + i * 20} y="200" width="9" height="6" rx="1.5" />
          <rect x={30 + i * 20} y="306" width="9" height="6" rx="1.5" />
        </g>
      ))}
      {Array.from({ length: 9 }, (_, i) => {
        const fx = 44 + i * 64
        const hot = i === 4
        return (
          <g key={i} opacity={hot ? 1 : 0.5}>
            <rect
              x={fx}
              y="214"
              width="46"
              height="84"
              rx="5"
              fill={hot ? 'rgba(61,123,255,0.22)' : 'rgba(120,140,220,0.1)'}
              stroke={hot ? '#3d7bff' : 'rgba(160,180,255,0.25)'}
            />
            <circle cx={fx + 32} cy="232" r="6" fill={STAGES[i % 5].color} />
            <path d={`M${fx + 4} 284 l12 -18 9 10 8 -7 9 15 z`} fill={STAGES[(i + 2) % 5].color} opacity="0.75" />
            <rect x={fx + 8} y="289" width="30" height="3" rx="1.5" fill="rgba(230,236,255,0.75)" />
          </g>
        )
      })}
      <text x="32" y="346" className="project-art__label">
        topic → story → scenes → voice → captions → video
      </text>
    </g>
  )
}

/** A rendered explainer frame: a lit 3D scene, an edge-detection kernel, captions and a beat timeline. */
function Explainer() {
  const grid = Array.from({ length: 36 }, (_, i) => ({ c: i % 6, r: Math.floor(i / 6) }))
  const out = Array.from({ length: 16 }, (_, i) => ({ c: i % 4, r: Math.floor(i / 4) }))
  const beats = [96, 168, 232, 330, 410, 488, 548]
  return (
    <g>
      <rect x="64" y="26" width="512" height="262" rx="14" fill="rgba(8,11,22,0.92)" stroke="rgba(160,180,255,0.22)" />
      <g stroke="rgba(88,240,220,0.16)" strokeWidth="1">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={`v${i}`} d={`M${320 + (i - 4) * 20} 198 L ${320 + (i - 4) * 58} 284`} />
        ))}
        {[204, 216, 232, 254, 282].map((y) => {
          const hw = 80 + ((y - 198) / 86) * 152
          return <path key={`h${y}`} d={`M${320 - hw} ${y} H ${320 + hw}`} />
        })}
      </g>
      <polygon points="176,112 212,131 176,150 140,131" fill="#58f0dc" opacity="0.9" />
      <polygon points="140,131 176,150 176,192 140,173" fill="#2a8f9e" />
      <polygon points="176,150 212,131 212,173 176,192" fill="#1b5a74" />
      {grid.map(({ c, r }) => (
        <rect key={`g${c}${r}`} x={300 + c * 15} y={94 + r * 15} width="14" height="14" rx="2" fill={c >= 3 ? 'rgba(230,236,255,0.7)' : 'rgba(120,140,220,0.18)'} />
      ))}
      <rect x="329" y="123" width="46" height="46" rx="4" fill="rgba(255,181,71,0.14)" stroke="#ffb547" strokeWidth="2" />
      <g stroke="#ffb547" strokeWidth="1.5" fill="none">
        <path d="M398 139 h22" />
        <path d="M415 134 l6 5 -6 5" />
      </g>
      {out.map(({ c, r }) => (
        <rect key={`o${c}${r}`} x={432 + c * 15} y={109 + r * 15} width="14" height="14" rx="2" fill={c === 1 ? '#58f0dc' : 'rgba(120,140,220,0.18)'} />
      ))}
      <rect x="204" y="236" width="232" height="38" rx="8" fill="rgba(0,0,0,0.55)" />
      <rect x="226" y="245" width="188" height="7" rx="3.5" fill="rgba(240,244,255,0.88)" />
      <rect x="254" y="258" width="132" height="7" rx="3.5" fill="rgba(240,244,255,0.55)" />
      <path d="M64 312 H 576" stroke="rgba(160,180,255,0.3)" strokeWidth="2" />
      {beats.map((bx, i) => (
        <circle key={bx} cx={bx} cy="312" r="5" fill={STAGES[i % 5].color} />
      ))}
      <path d="M300 300 v24" stroke="#e9eefc" strokeWidth="2" />
      <path d="M294 296 h12 l-6 7 z" fill="#e9eefc" />
      <text x="32" y="346" className="project-art__label">
        script → voice → word timings → blender → 1080p explainer
      </text>
    </g>
  )
}

/** Scripts meet a check: most are struck out, one passes and becomes a Short. */
function Autopilot() {
  const lines = [34, 40, 28, 37]
  return (
    <g>
      {Array.from({ length: 6 }, (_, i) => {
        const x = 104 + (i % 3) * 74
        const y = 70 + Math.floor(i / 3) * 112
        const ok = i === 5
        const color = ok ? '#49dc9a' : '#ff5468'
        return (
          <g key={i} opacity={ok ? 1 : 0.72}>
            <rect x={x} y={y} width="62" height="98" rx="8" fill="rgba(10,14,28,0.95)" stroke={color} strokeWidth={ok ? 2.5 : 1.5} />
            {lines.map((w, k) => (
              <rect key={k} x={x + 11} y={y + 16 + k * 13} width={w} height="5" rx="2.5" fill="rgba(230,236,255,0.42)" />
            ))}
            <path
              d={ok ? `M${x + 19} ${y + 80} l8 8 16 -17` : `M${x + 24} ${y + 73} l14 14 m0 -14 l-14 14`}
              fill="none"
              stroke={color}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )
      })}
      <path d="M320 231 C 352 231, 346 174, 380 174" fill="none" stroke="#49dc9a" strokeWidth="2" strokeDasharray="5 5" />
      <path d="M372 167 l10 7 -10 7" fill="none" stroke="#49dc9a" strokeWidth="2" />
      <g transform="translate(-34 0)">
        <rect x="426" y="42" width="152" height="264" rx="20" fill="#8cc152" stroke="#e9eefc" strokeWidth="3" />
        <path d="M428 150 V62 a18 18 0 0 1 18 -18 H558 a18 18 0 0 1 18 18 V170 L540 130 505 160 470 118 Z" fill="#9cc6ee" />
        <circle cx="502" cy="176" r="24" fill="#f3d9b8" stroke="#1b1420" strokeWidth="3.5" />
        <path d="M479 168 a24 24 0 0 1 46 0 z" fill="#3f7fd6" stroke="#1b1420" strokeWidth="3.5" />
        <path d="M494 182 q8 8 16 0" fill="none" stroke="#1b1420" strokeWidth="3" strokeLinecap="round" />
        <path d="M484 202 h36 v46 h-36 z" fill="#3f7fd6" stroke="#1b1420" strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="452" y="264" width="100" height="12" rx="6" fill="#ffd54a" />
      </g>
      <text x="104" y="342" className="project-art__label">
        story → script → checks → video → upload
      </text>
    </g>
  )
}
