// Landmark silhouettes for trip-card watermarks. Each landmark is a list of layers drawn in one colour;
// `o` sets a layer's relative opacity (lighter = background / snow); layers with `holes` use fill-rule evenodd.
// `anchor` says which part stays visible when the drawing is larger than the card.

const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`
const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const arch = (x, bottom, w, h) => `M${x} ${bottom}v${-(h - w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}Z`
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')

// Eiffel Tower in metres (125 wide × 330 tall, y down): concave flaring legs, the arch between them,
// platforms at 57 m, 116 m and 276 m, open frame between the legs below the second platform, slender spire.
const EIFFEL = 'M0 330C15 315 24 295 27.5 273H22.5V266H29.5C34 245 38 228 42.5 214H39.5V209H44'
  + 'C50 160 55 100 58.5 54H56.5V50H59.5L60.5 41H64.5L65.5 50H68.5V54H66.5'
  + 'C70 100 75 160 81 209H85.5V214H82.5C87 228 91 245 95.5 266H102.5V273H97.5C101 295 110 315 125 330H99'
  + 'C95 300 80 285 62.5 285C45 285 30 300 26 330Z'
  + 'M47 266Q55 238 62.5 218Q70 238 78 266Z' // opening between 1st and 2nd platforms
  + 'M58.5 209Q61 175 62.5 140Q64 175 66.5 209Z' // gap where the legs merge into the spire
  + 'M36 262L44 222L48 262Z' + 'M89 262L81 222L77 262Z' // lattice openings in the leg pairs
  + rect(62, 10, 1, 31) + rect(61.5, 6, 2, 4)

const NEEDLE = rect(68, 0, 4, 40) + 'M52 52Q70 36 88 52Z' + 'M24 58Q70 46 116 58L106 70Q70 78 34 70Z' + rect(62, 74, 16, 8)
  + 'M50 82L60 150L22 300h12L66 170h8L106 300h12L80 150L90 82Z' + rect(52, 146, 36, 5) + rect(67, 150, 6, 150)

// Row of narrow Amsterdam canal houses with step and bell gables.
function canalHouses() {
  const houses = [[4, 22, 92], [27, 20, 104], [48, 24, 86], [73, 20, 98], [94, 22, 90]]
  return houses.map(([x, w, top], i) => {
    const gable = i % 2
      ? `M${x} 200V${top + 14}h${w * 0.2}v-6h${w * 0.15}v-8h${w * 0.3}v8h${w * 0.15}v6h${w * 0.2}V200Z` // step gable
      : `M${x} 200V${top + 12}Q${x + w * 0.1} ${top + 4} ${x + w * 0.3} ${top + 2}Q${x + w / 2} ${top - 6} ${x + w * 0.7} ${top + 2}Q${x + w * 0.9} ${top + 4} ${x + w} ${top + 12}V200Z` // bell gable
    return gable
  }).join('')
}

// Dutch windmill: tapered tower, cap, four sails crossing at the hub.
function windmill(cx, ground) {
  const hubY = ground - 92
  const sail = a => {
    const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
    const p = (u, v) => `${(cx + u * c - v * s).toFixed(1)} ${(hubY + u * s + v * c).toFixed(1)}`
    return `M${p(6, -3)}L${p(62, -3)}L${p(62, 9)}L${p(14, 9)}Z`
  }
  return `M${cx - 22} ${ground}L${cx - 13} ${hubY + 10}H${cx + 13}L${cx + 22} ${ground}Z`
    + `M${cx - 16} ${hubY + 12}Q${cx} ${hubY - 14} ${cx + 16} ${hubY + 12}Z`
    + circle(cx, hubY, 4) + sail(-35) + sail(55) + sail(145) + sail(235)
}

function colosseum() {
  // Oval amphitheatre: arches spaced and narrowed by sin/cos so the wall reads as curved;
  // the right side is the famous broken, lower section.
  const outer = 'M10 158L10 42Q12 31 42 27Q150 13 226 22L226 30L234 34L238 60L262 64L264 88L290 92L290 158Z'
  const cols = 13
  const tier = (bottom, h, xmax) => repeat(cols, i => {
    const t = (-75 + (150 * i) / (cols - 1)) * Math.PI / 180
    const w = 4 + 11 * Math.cos(t), x = 150 + 132 * Math.sin(t) - w / 2
    return x + w <= xmax ? arch(+x.toFixed(1), bottom, +w.toFixed(1), h) : ''
  })
  const attic = repeat(cols, i => {
    const t = (-75 + (150 * i) / (cols - 1)) * Math.PI / 180
    const w = 2 + 5 * Math.cos(t), x = 150 + 132 * Math.sin(t) - w / 2
    return x + w <= 222 ? rect(+x.toFixed(1), 34, +w.toFixed(1), 10) : ''
  })
  return [{ holes: true, d: outer + tier(154, 30, 290) + tier(116, 26, 290) + tier(80, 24, 236) + attic }]
}

function capitol() {
  const drumHoles = repeat(9, i => rect(116 + i * 8.2, 68, 3.6, 16))
  const porticoHoles = repeat(8, i => rect(118 + i * 8.6, 116, 4, 26))
  const windows = (x0) => repeat(8, i => rect(x0 + i * 11.5, 124, 5, 8) + rect(x0 + i * 11.5, 138, 5, 8))
  return [{
    holes: true,
    d: rect(148, 0, 4, 10) + rect(143, 10, 14, 14) + 'M118 64Q118 24 150 24Q182 24 182 64Z'
      + rect(112, 64, 76, 24) + drumHoles + rect(106, 88, 88, 10) + 'M108 112L150 96L192 112Z'
      + rect(112, 112, 76, 34) + porticoHoles
      + rect(16, 118, 96, 32) + windows(22) + rect(188, 118, 96, 32) + windows(194) + rect(8, 150, 284, 12),
  }]
}

export const LANDMARKS = {
  fuji: {
    label: 'Mt Fuji', viewBox: [300, 150], anchor: 'bottom',
    layers: [
      { d: circle(222, 44, 22), o: 0.45 },
      { holes: true, d: 'M0 150C50 140 90 118 118 72L136 42Q142 34 150 34Q158 34 164 42L182 72C210 118 250 140 300 150Z'
          + 'M136 42Q142 34 150 34Q158 34 164 42L176 62L168 58L161 68L154 59L147 70L140 60L132 66L124 62Z' },
      { d: 'M136 42Q142 34 150 34Q158 34 164 42L176 62L168 58L161 68L154 59L147 70L140 60L132 66L124 62Z', o: 0.3 },
    ],
  },
  eiffel: {
    // "Europe": Amsterdam canal houses, a Dutch windmill and a complete Eiffel Tower
    label: 'Eiffel Tower', viewBox: [340, 200], place: { size: 118, right: 3, dy: 9 },
    layers: [
      { d: rect(0, 196, 340, 4) },
      { d: canalHouses(), o: 0.75 },
      { d: windmill(158, 200) },
      { d: EIFFEL, holes: true, t: 'translate(246 1) scale(0.6)' },
    ],
  },
  needle: {
    // Seattle: Mt Rainier behind the downtown towers and a complete Space Needle
    label: 'Space Needle', viewBox: [340, 200], place: { size: 118, right: 3, dy: 9 },
    layers: [
      { d: 'M-10 200Q50 140 92 104Q108 90 122 92Q136 92 152 110Q200 160 250 200Z', o: 0.35 },
      { d: 'M92 104Q108 90 122 92Q136 92 152 110L140 106L132 114L124 104L114 112L104 104Z', o: 0.2 },
      { d: rect(150, 120, 18, 80) + rect(172, 96, 22, 104) + 'M176 96L183 84L190 96Z' + rect(198, 132, 16, 68) + rect(130, 146, 18, 54) + rect(216, 150, 14, 50), o: 0.75 },
      { d: NEEDLE, t: 'translate(240 0) scale(0.667)' },
    ],
  },
  capitol: { label: 'US Capitol', viewBox: [300, 170], place: { focus: [4, 0, 292, 164], size: 98, right: 4 }, layers: capitol() },
  colosseum: { label: 'Colosseum', viewBox: [300, 160], place: { focus: [6, 10, 290, 150], size: 98, right: 4 }, layers: colosseum() },
  greatwall: {
    label: 'Great Wall', viewBox: [320, 150], place: { focus: [0, 40, 320, 112], size: 110, right: 3, dy: 4 },
    layers: [
      { d: 'M0 150V96Q40 70 80 84Q120 98 160 70Q200 42 240 60Q280 78 320 56V150Z', o: 0.4 },
      { d: 'M0 150V122Q60 96 110 110Q160 124 200 92Q240 60 320 84V150Z', o: 0.55 },
      { d: 'M0 118Q60 92 110 106Q160 120 200 88Q240 56 320 80', stroke: 10 },
      { d: 'M0 110Q60 84 110 98Q160 112 200 80Q240 48 320 72', stroke: 5, dash: '5 5' },
      { d: rect(100, 80, 20, 26) + rect(100, 74, 5, 6) + rect(107.5, 74, 5, 6) + rect(115, 74, 5, 6)
          + rect(190, 62, 20, 26) + rect(190, 56, 5, 6) + rect(197.5, 56, 5, 6) + rect(205, 56, 5, 6)
          + rect(282, 52, 20, 26) + rect(282, 46, 5, 6) + rect(289.5, 46, 5, 6) + rect(297, 46, 5, 6) },
    ],
  },
  temple: {
    label: 'Temple of Heaven', viewBox: [200, 200], place: { size: 118, right: 6, dy: 8 },
    layers: [{
      d: rect(98, 0, 4, 12) + circle(100, 15, 5) + 'M60 52Q100 18 140 52L150 58H50Z' + rect(70, 58, 60, 18)
        + 'M42 92Q100 64 158 92L170 98H30Z' + rect(56, 98, 88, 20) + 'M24 136Q100 104 176 136L190 142H10Z'
        + rect(40, 142, 120, 26) + rect(24, 168, 152, 10) + rect(12, 178, 176, 10) + rect(0, 188, 200, 12),
    }],
  },
  sequoia: {
    label: 'Giant sequoia', viewBox: [200, 300], anchor: 'tall',
    layers: [{
      // massive tapering trunk with root flare, irregular foliage clusters, tiny person for scale
      d: 'M82 300C84 250 88 170 92 70L108 70C112 170 116 250 118 300Z' + 'M62 300Q80 292 86 262L114 262Q120 292 140 300Z'
        + 'M94 150L66 138L68 132L96 142Z' + 'M106 120L136 104L139 110L106 128Z' + 'M95 100L70 86L73 81L97 92Z'
        + 'M100 4C114 4 124 16 120 28C134 30 138 46 128 54C140 60 138 76 124 78C120 90 104 92 98 84C88 92 72 88 72 76C58 74 56 58 68 52C60 42 68 28 80 30C80 16 90 6 100 4Z'
        + 'M58 128C48 128 44 118 52 112C48 102 60 96 68 102C76 96 88 102 86 112C92 120 84 130 74 128C70 134 62 134 58 128Z'
        + 'M136 100C130 92 138 82 148 86C156 80 168 86 164 96C172 102 166 114 156 112C150 120 138 116 140 108C132 108 130 102 136 100Z'
        + 'M60 168C52 164 54 154 62 154C64 146 76 146 78 154C86 154 88 164 80 168C78 174 64 174 60 168Z'
        + circle(160, 276, 4) + rect(157, 281, 6, 17),
    }],
  },
  rocket: {
    label: 'Saturn V rocket', viewBox: [120, 300], place: { focus: [24, 0, 72, 300], size: 228, rotate: 72, right: 16 },
    layers: [
      { holes: true, d: rect(59, 0, 2, 18) + 'M52 30L60 18L68 30Z' + rect(50, 30, 20, 40) + 'M50 70h20l8 14h-36Z' + rect(42, 84, 36, 60)
          + rect(40, 144, 40, 4) + rect(42, 148, 36, 110) + 'M42 226L26 262h16Z' + 'M78 226L94 262h-16Z' + 'M46 258h28l4 10h-36Z'
          + rect(42, 110, 36, 3) + rect(42, 190, 36, 3) },
      { d: 'M46 268Q60 304 74 268Z', o: 0.4 },
    ],
  },
  ski: {
    label: 'Ski mountains', viewBox: [320, 160], anchor: 'bottom',
    layers: [
      { holes: true, d: 'M0 160L70 60L100 90L150 30L210 100L240 76L320 160Z'
          + 'M132 54L150 30L170 56L160 50L152 60L144 50Z' + 'M58 78L70 60L84 80L76 76L70 84L64 76Z' },
      { d: 'M132 54L150 30L170 56L160 50L152 60L144 50Z' + 'M58 78L70 60L84 80L76 76L70 84L64 76Z', o: 0.3 },
      { d: 'M30 150L300 46', stroke: 1.5 },
      { d: rect(96, 122, 3, 30) + rect(196, 84, 3, 50) + rect(286, 50, 3, 40)
          + repeat(6, i => { const x = 54 + i * 42, y = 150 - (x - 30) * 0.385; return rect(x - 0.5, y, 1, 8) + rect(x - 5, y + 8, 10, 6) }) },
      { d: repeat(4, i => { const x = 8 + i * 18; return `M${x} 160l8 -26l8 26Z` }) },
    ],
  },
  viking: {
    label: 'Viking ship', viewBox: [320, 170], place: { focus: [26, 30, 270, 124], size: 98, right: 5 },
    layers: [
      { d: 'M0 170V60L40 20L80 70L110 40L150 100H170L210 30L260 80L290 50L320 90V170Z', o: 0.35 },
      { d: rect(0, 146, 320, 24), o: 0.25 },
      { holes: true, d: 'M64 124Q160 136 256 124L266 108Q270 96 280 92Q290 90 290 98Q284 96 280 102L274 118Q262 146 230 150L94 150Q60 146 48 118L42 102Q38 96 32 98Q32 90 42 92Q52 96 56 108Z'
          + repeat(8, i => circle(97 + i * 18, 139, 5)) },
      { holes: true, d: rect(158, 36, 4, 92) + 'M116 44H204L196 118H124Z' + rect(128, 48, 10, 66) + rect(168, 48, 10, 66) + rect(186, 48, 8, 66) },
    ],
  },
  hollywood: {
    label: 'Hollywood sign', viewBox: [340, 160], anchor: 'bottom',
    layers: [
      { d: 'M0 160V96Q60 50 130 70Q190 86 240 56Q290 30 340 70V160Z', o: 0.45 },
      { text: 'HOLLYWOOD', x: 56, y: 92, size: 24 },
      { d: 'M276 160Q281 112 268 70', stroke: 5 },
      { d: 'M268 70Q248 56 228 64Q250 62 268 75Z M268 70Q262 48 244 42Q262 50 270 72Z M268 70Q282 48 302 50Q284 54 270 74Z M268 70Q292 66 306 82Q288 72 268 75Z M268 70Q252 74 240 92Q256 76 270 74Z' },
      { d: 'M314 160Q316 126 306 98', stroke: 4 },
      { d: 'M306 98Q292 88 278 94Q294 92 306 102Z M306 98Q302 82 290 78Q302 84 308 100Z M306 98Q316 82 330 84Q318 88 308 102Z M306 98Q322 96 332 108Q320 100 306 102Z' },
    ],
  },
}

// Keyword → landmark, checked in order against the trip's title and destination.
const RULES = [
  [/hawai|honolulu|maui|kauai|oahu/i, null], // Hawaii uses its island-chain map
  [/japan|tokyo|kyoto|osaka|hakone|fuji/i, 'fuji'],
  [/paris|france|eiffel/i, 'eiffel'],
  [/seattle|space needle/i, 'needle'],
  [/washington d\.?c|capitol|east coast/i, 'capitol'],
  [/rome|ital|colosseum/i, 'colosseum'],
  [/hong kong|beijing/i, 'temple'],
  [/china|great wall/i, 'greatwall'],
  [/sequoia|redwood|kings canyon/i, 'sequoia'],
  [/houston|nasa|space center/i, 'rocket'],
  [/ski|park city|aspen|whistler|vail/i, 'ski'],
  [/norway|fjord|bergen|oslo/i, 'viking'],
  [/los angeles|hollywood|pasadena/i, 'hollywood'],
  [/europe/i, 'eiffel'],
]

export function guessLandmark(trip) {
  const text = `${trip.title || ''} ${trip.destination || ''}`
  for (const [re, id] of RULES) if (re.test(text)) return id
  return null
}
