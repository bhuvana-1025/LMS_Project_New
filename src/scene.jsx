import React from 'react'
// One laurel branch: leaves in pairs along a curve. The other branch is its mirror image.
const leaves = Array.from({ length: 9 }, (_, i) => {
  const angle = ((100 + i * 13.5) * Math.PI) / 180
  return {
    x: 180 + 132 * Math.cos(angle),
    y: 150 + 132 * Math.sin(angle),
    turn: 100 + i * 13.5 + 90,
    size: 1 - i * 0.045,
  }
})
const Branch = () => (
  <g>
    <path d="M157 280A132 132 0 0 1 63.5 88" fill="none" strokeWidth="1.6" />
    {leaves.map((l) => (
      <g key={l.x} transform={`translate(${l.x} ${l.y}) rotate(${l.turn}) scale(${l.size})`}>
        <path d="M0 0C5 -13 19 -17 30 -13C25 -3 12 3 0 0Z" fill="#ffcc36" stroke="none" />
        <path d="M0 0C5 13 19 17 30 13C25 3 12 -3 0 0Z" fill="#d9a520" stroke="none" />
      </g>
    ))}
  </g>
)
// The emblem beside the login form: a graduation cap over an open book. Decoration only.
export function Emblem() {
  return (
    <svg className="emblem" viewBox="0 0 360 300" aria-hidden="true" stroke="#ffcc36">
      <Branch />
      <g transform="translate(360 0) scale(-1 1)">
        <Branch />
      </g>
      <g strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M180 238C160 222 126 217 96 222V152C126 147 160 153 180 169C200 153 234 147 264 152V222C234 217 200 222 180 238Z"
          fill="#fffdf6"
          strokeWidth="2.4"
        />
        <path d="M180 169V238" strokeWidth="2.4" />
        <g fill="none" stroke="#b9b3d6" strokeWidth="1.8">
          <path d="M110 168C131 165 151 169 166 179M110 183C131 180 151 184 166 194M110 198C131 195 151 199 166 209" />
          <path d="M250 168C229 165 209 169 194 179M250 183C229 180 209 184 194 194M250 198C229 195 209 199 194 209" />
        </g>
        <path d="M144 92V118C152 130 208 130 216 118V92" fill="#4a31b0" strokeWidth="2.4" />
        <path d="M180 54L254 84L180 114L106 84Z" fill="#6042e7" strokeWidth="2.4" />
        <path d="M180 84L238 94V122" fill="none" strokeWidth="2.4" />
        <path d="M238 120L233 138H243Z" fill="#ffcc36" strokeWidth="1.5" />
      </g>
    </svg>
  )
}
