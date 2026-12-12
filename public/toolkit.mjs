// Pure tools shared by the static dashboard and the Node chat bridge.
export const tools = new Map()
let group
function check(ok, message = 'Check the input range') {
  if (!ok) throw Error(message)
}
function add(name, hint, example, run) {
  check(!tools.has(name), name)
  tools.set(name, { name, group, hint, example, run })
}
export function execute(name, input, { plainLists = false } = {}) {
  const tool = tools.get(name)
  check(tool, 'Unknown tool')
  check(input.trim() && input.length <= 7500, 'Enter 1–7500 characters')
  const raw = tool.run(input)
  const result = plainLists && tool.group === 'Lists' && Array.isArray(raw) && raw.every(x => typeof x === 'string')
    ? raw.join('\n')
    : raw
  function clean(v) {
    if (typeof v === 'number') {
      check(Number.isFinite(v), 'Undefined result or out of range')
      return Number(v.toPrecision(13))
    }
    return v
  }
  check(result !== undefined)
  const out =
    typeof result === 'object' ? JSON.stringify(result, (_, v) => clean(v), 2) : String(clean(result))
  check(out.length <= 60000, 'Result too long')
  return out || '(empty)'
}
const number = (s) => {
  check(
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(+s),
    'Use finite decimal numbers',
  )
  return +s
}
const nums = (s) =>
  s
    .trim()
    .split(/[\s,]+/)
    .map(number)
const { PI: p, sqrt, hypot, sin, cos, tan, abs, log, exp, floor, ceil, round, min, max } = Math
const rad = p / 180
function formula(name, hint, fn, example = '3 4 5 6 7 8') {
  const category = group
  const count = hint.split(' ').length
  add(name, hint, example.split(' ').slice(0, count).join(' '), (s) => {
    const a = nums(s)
    check(a.length === count, 'Expected ' + hint)
    if (
      category === 'Geometry' &&
      !['distance', 'midpoint', 'slope', 'point-line-distance', 'rotate-point', 'triangle-centroid'].includes(
        name,
      )
    ) {
      check(
        a.every((v) => v > 0),
        'Lengths and angles must be positive',
      )
      if (name.startsWith('polygon')) check(Number.isInteger(a[0]) && a[0] >= 3, 'Use at least three sides')
      if (['annulus-area', 'torus-volume', 'torus-surface'].includes(name)) check(a[1] > a[0])
    }
    if (['break-even-units', 'runway-months'].includes(name))
      check(
        name === 'runway-months' ? a[1] > a[2] : a[2] > a[1],
        'No finite positive break-even point or runway',
      )
    if (name === 'attendance-needed') check(a[0] >= 0 && a[1] >= a[0] && a[2] >= 0 && a[2] < 100)
    if (name === 'margin-price') check(a[1] < 100)
    if (name === 'temperature') check(a[0] >= -273.15)
    if (name === 'montage-duration') check(a[0] >= 1 && a[2] >= 0 && a[2] < a[1])
    if (name === 'video-budget-kbps') check(a[0] * 8000 > a[1] * a[2], 'Audio exceeds the size budget')
    if (name === 'solve-linear') check(a[0] * a[4] !== a[1] * a[3], 'No unique solution')
    return fn(...a)
  })
}
const F = formula
group = 'Maths'
for (const [name, fn] of Object.entries({
  square: (x) => x * x,
  cube: (x) => x ** 3,
  'square-root': sqrt,
  'cube-root': Math.cbrt,
  reciprocal: (x) => 1 / x,
  absolute: abs,
  sign: Math.sign,
  floor,
  ceiling: ceil,
  round,
  fraction: (x) => x - Math.trunc(x),
  exponential: exp,
  'natural-log': log,
  'log-two': Math.log2,
  'log-ten': Math.log10,
  sine: (x) => sin(x * rad),
  cosine: (x) => cos(x * rad),
  tangent: (x) => (abs(cos(x * rad)) < 1e-14 ? NaN : tan(x * rad)),
  'hyperbolic-sine': Math.sinh,
  'hyperbolic-cosine': Math.cosh,
  'hyperbolic-tangent': Math.tanh,
  arcsine: (x) => Math.asin(x) / rad,
  arccosine: (x) => Math.acos(x) / rad,
  arctangent: (x) => Math.atan(x) / rad,
  'scientific-notation': (x) => x.toExponential(),
  'engineering-notation': (x) =>
    new Intl.NumberFormat('en', { notation: 'engineering', maximumSignificantDigits: 12 }).format(x),
  'indian-grouping': (x) => new Intl.NumberFormat('en-IN', { maximumSignificantDigits: 15 }).format(x),
}))
  F(name, ['sine', 'cosine', 'tangent'].includes(name) ? 'degrees' : 'x', fn, '0.45')
function nat(x, limit = 1e6) {
  check(Number.isInteger(x) && x >= 0 && x <= limit, 'Expected integer 0–' + limit)
  return x
}
const seq = (n) => Array.from({ length: nat(n, 10000) }, (_, i) => i + 1)
const product = (a) => a.reduce((x, y) => x * y, 1)
const sum = (a) => a.reduce((x, y) => x + y, 0)
function gcd(a, b) {
  nat(a)
  nat(b)
  while (b) [a, b] = [b, a % b]
  return a
}
function fact(n) {
  return product(seq(nat(n, 170)))
}
function choose(n, k) {
  nat(k, nat(n, 1000))
  return seq(min(k, n - k)).reduce((v, i) => (v * (n + 1 - i)) / i, 1)
}
F('power', 'base exponent', (a, b) => a ** b)
F('nth-root', 'x degree', (a, b) => (a < 0 && abs(b % 2) === 1 ? -((-a) ** (1 / b)) : a ** (1 / b)))
F('log-base', 'x base', (a, b) => log(a) / log(b))
F('remainder', 'value divisor', (a, b) => a % b)
F('gcd', 'a b', gcd)
F('lcm', 'a b', (a, b) => (a * b) / gcd(a, b))
F('reduce-ratio', 'a b', (a, b) => {
  const d = gcd(a, b)
  check(d)
  return a / d + ':' + b / d
})
F('factorial', 'n', fact)
F('permutations', 'n r', (n, r) => product(seq(nat(r, nat(n, 170))).map((i) => n - i + 1)), '8 3')
F('combinations', 'n r', choose, '8 3')
F('binomial-row', 'power', (n) => [1, ...seq(nat(n, 100)).map((i) => round(choose(n, i)))])
F('fibonacci', 'index', (n) => {
  let a = 0,
    b = 1
  for (let i = nat(n, 1476); i; i--) [a, b] = [b, a + b]
  return a
})
function factors(n) {
  check(nat(n) >= 1)
  const a = []
  for (let i = 2; i * i <= n; i++)
    while (n % i === 0) {
      a.push(i)
      n /= i
    }
  if (n > 1) a.push(n)
  return a
}
F('prime-factors', 'n', factors)
F('prime-test', 'n', (n) => factors(n).length === 1)
F('divisors', 'n', (n) => seq(n).filter((i) => n % i === 0))
F('digit-sum', 'n', (n) => sum([...String(nat(n))].map(Number)))
F('triangular', 'n', (n) => (nat(n) * (n + 1)) / 2)
F('sum-squares', 'n', (n) => (nat(n) * (n + 1) * (2 * n + 1)) / 6)
F('arithmetic-term', 'first difference n', (a, d, n) => a + d * (nat(n) - 1))
F('arithmetic-series', 'first difference n', (a, d, n) => (nat(n) * (2 * a + (n - 1) * d)) / 2)
F('geometric-term', 'first ratio n', (a, r, n) => a * r ** (nat(n) - 1))
F('geometric-series', 'first ratio n', (a, r, n) =>
  r === 1 ? a * nat(n) : (a * (1 - r ** nat(n))) / (1 - r),
)
F('quadratic', 'a b c', (a, b, c) => {
  check(a !== 0)
  const d = b * b - 4 * a * c
  return d < 0
    ? { real: -b / (2 * a), imaginaryMagnitude: sqrt(-d) / abs(2 * a) }
    : [(-b + sqrt(d)) / (2 * a), (-b - sqrt(d)) / (2 * a)]
})
F('quadratic-vertex', 'a b c', (a, b, c) => [-b / (2 * a), c - (b * b) / (4 * a)])
F('solve-linear', 'a b c d e f', (a, b, c, d, e, f) => [
  (c * e - b * f) / (a * e - b * d),
  (a * f - c * d) / (a * e - b * d),
])
F('determinant', 'a b c d', (a, b, c, d) => a * d - b * c)
F('matrix-inverse', 'a b c d', (a, b, c, d) =>
  [
    [d, -b],
    [-c, a],
  ].map((row) => row.map((x) => x / (a * d - b * c))),
)
F('dot-product', 'x1 y1 z1 x2 y2 z2', (a, b, c, d, e, f) => a * d + b * e + c * f)
F('cross-product', 'x1 y1 z1 x2 y2 z2', (a, b, c, d, e, f) => [b * f - c * e, c * d - a * f, a * e - b * d])
F('vector-length', 'x y z', hypot)
F('unit-vector', 'x y z', (...a) => a.map((x) => x / hypot(...a)))
F('polar', 'x y', (x, y) => ({ radius: hypot(x, y), degrees: Math.atan2(y, x) / rad }))
F('cartesian', 'radius degrees', (r, a) => [r * cos(a * rad), r * sin(a * rad)])
F('percent-of', 'percent total', (a, b) => (a * b) / 100)
F('percent-change', 'old new', (a, b) => (100 * (b - a)) / abs(a))
F('percentage', 'part total', (a, b) => (100 * a) / b)
F('percent-difference', 'a b', (a, b) => (200 * abs(a - b)) / (abs(a) + abs(b)))
F('reverse-percent', 'final increasePercent', (a, b) => a / (1 + b / 100))
F('linear-interpolation', 'x1 y1 x2 y2 x', (a, b, c, d, x) => b + ((x - a) * (d - b)) / (c - a))
group = 'Geometry'
F('distance', 'x1 y1 x2 y2', (a, b, c, d) => hypot(a - c, b - d))
F('midpoint', 'x1 y1 x2 y2', (a, b, c, d) => [(a + c) / 2, (b + d) / 2])
F('slope', 'x1 y1 x2 y2', (a, b, c, d) => (d - b) / (c - a))
F('point-line-distance', 'x y A B C', (x, y, a, b, c) => abs(a * x + b * y + c) / hypot(a, b))
F('rotate-point', 'x y degrees', (x, y, a) => [
  x * cos(a * rad) - y * sin(a * rad),
  x * sin(a * rad) + y * cos(a * rad),
])
F('triangle-centroid', 'x1 y1 x2 y2 x3 y3', (a, b, c, d, e, f) => [(a + c + e) / 3, (b + d + f) / 3])
F('triangle-area', 'base height', (a, b) => (a * b) / 2)
function heron(a, b, c) {
  const s = (a + b + c) / 2
  check(min(a, b, c) > 0 && max(a, b, c) < s)
  return sqrt(s * (s - a) * (s - b) * (s - c))
}
F('heron', 'a b c', heron)
F('triangle-inradius', 'a b c', (a, b, c) => (2 * heron(a, b, c)) / (a + b + c))
F('triangle-circumradius', 'a b c', (a, b, c) => (a * b * c) / (4 * heron(a, b, c)))
F('cosine-rule', 'a b angleDegrees', (a, b, c) => sqrt(a * a + b * b - 2 * a * b * cos(c * rad)))
F('hypotenuse', 'leg1 leg2', hypot)
F('missing-leg', 'leg hypotenuse', (a, b) => sqrt(b * b - a * a))
F('rectangle-area', 'width height', (a, b) => a * b)
F('rectangle-perimeter', 'width height', (a, b) => 2 * (a + b))
F('trapezoid-area', 'base1 base2 height', (a, b, h) => ((a + b) * h) / 2)
F('rhombus-perimeter', 'diagonal1 diagonal2', (a, b) => 2 * hypot(a, b))
F('circle-area', 'radius', (r) => p * r * r)
F('circumference', 'radius', (r) => 2 * p * r)
F('arc-length', 'radius degrees', (r, a) => r * a * rad)
F('sector-area', 'radius degrees', (r, a) => (r * r * a * rad) / 2)
F('segment-area', 'radius degrees', (r, a) => (r * r * (a * rad - sin(a * rad))) / 2)
F('chord', 'radius degrees', (r, a) => 2 * r * sin((a * rad) / 2))
F('annulus-area', 'inner outer', (a, b) => p * (b * b - a * a))
F('ellipse-area', 'semiMajor semiMinor', (a, b) => p * a * b)
F('ellipse-perimeter-estimate', 'a b', (a, b) => p * (3 * (a + b) - sqrt((3 * a + b) * (a + 3 * b))))
F('polygon-area', 'sides sideLength', (n, a) => (n * a * a) / (4 * tan(p / n)))
F('polygon-angle', 'sides', (n) => 180 - 360 / n)
F('polygon-diagonals', 'sides', (n) => (n * (n - 3)) / 2)
F('box-volume', 'length width height', (a, b, c) => a * b * c)
F('box-surface', 'length width height', (a, b, c) => 2 * (a * b + b * c + a * c))
F('sphere-volume', 'radius', (r) => (4 * p * r ** 3) / 3)
F('sphere-surface', 'radius', (r) => 4 * p * r * r)
F('cylinder-volume', 'radius height', (r, h) => p * r * r * h)
F('cylinder-surface', 'radius height', (r, h) => 2 * p * r * (r + h))
F('cone-volume', 'radius height', (r, h) => (p * r * r * h) / 3)
F('cone-surface', 'radius height', (r, h) => p * r * (r + hypot(r, h)))
F('frustum-volume', 'r1 r2 height', (a, b, h) => (p * h * (a * a + a * b + b * b)) / 3)
F('torus-volume', 'minorRadius majorRadius', (r, R) => 2 * p * p * r * r * R)
F('torus-surface', 'minorRadius majorRadius', (r, R) => 4 * p * p * r * R)
F('pyramid-volume', 'baseArea height', (a, h) => (a * h) / 3)
group = 'Physics · SI'
F('velocity', 'displacement time', (s, t) => s / t)
F('acceleration', 'initialV finalV time', (u, v, t) => (v - u) / t)
F('final-speed-squared', 'initialV acceleration displacement', (u, a, s) => u * u + 2 * a * s)
F('displacement', 'initialV acceleration time', (u, a, t) => u * t + (a * t * t) / 2)
F('free-fall-time', 'height', (h) => sqrt((2 * h) / 9.80665))
F('pendulum-period', 'length', (l) => 2 * p * sqrt(l / 9.80665))
F('spring-period', 'mass stiffness', (m, k) => 2 * p * sqrt(m / k))
F('spring-energy', 'stiffness extension', (k, x) => (k * x * x) / 2)
F('kinetic-energy', 'mass speed', (m, v) => (m * v * v) / 2)
F('potential-energy', 'mass height', (m, h) => m * 9.80665 * h)
F('gravitational-force', 'mass1 mass2 distance', (a, b, r) => (6.6743e-11 * a * b) / r ** 2)
F('orbital-speed', 'centralMass radius', (m, r) => sqrt((6.6743e-11 * m) / r))
F('escape-speed', 'mass radius', (m, r) => sqrt((2 * 6.6743e-11 * m) / r))
F('centripetal-force', 'mass speed radius', (m, v, r) => (m * v * v) / r)
F('impulse', 'mass initialV finalV', (m, u, v) => m * (v - u))
F('collision-speed', 'mass1 v1 mass2 v2', (a, b, c, d) => (a * b + c * d) / (a + c))
F('work', 'force distance degrees', (f, d, a) => f * d * cos(a * rad))
F('torque', 'force arm degrees', (f, d, a) => f * d * sin(a * rad))
F('rotational-energy', 'inertia angularSpeed', (i, w) => (i * w * w) / 2)
F('angular-frequency', 'Hz', (f) => 2 * p * f)
F('fluid-pressure', 'density depth', (d, h) => d * 9.80665 * h)
F('buoyancy', 'fluidDensity displacedVolume', (d, v) => d * v * 9.80665)
F('bernoulli-total', 'pressure density speed height', (a, d, v, h) => a + (d * v * v) / 2 + d * 9.80665 * h)
F('viscous-drag', 'viscosity radius speed', (a, r, v) => 6 * p * a * r * v)
F('reynolds', 'density speed length viscosity', (d, v, l, u) => (d * v * l) / u)
F('young-modulus', 'force area length extension', (f, a, l, x) => (f * l) / (a * x))
F('thermal-expansion', 'length coefficient deltaK', (l, a, t) => l * a * t)
F('specific-heat-energy', 'mass specificHeat deltaK', (m, c, t) => m * c * t)
F('heat-flow-rate', 'conductivity area deltaK thickness', (k, a, t, d) => (k * a * t) / d)
F('blackbody-power', 'area kelvin', (a, t) => 5.670374419e-8 * a * t ** 4)
F('wien-peak', 'kelvin', (t) => 0.002897772 / t)
F('carnot-efficiency', 'coldK hotK', (a, b) => 1 - a / b)
F('gas-pressure', 'moles kelvin volume', (n, t, v) => (n * 8.314462618 * t) / v)
F('rms-speed', 'kelvin kgPerMol', (t, m) => sqrt((3 * 8.314462618 * t) / m))
F('molecular-energy', 'kelvin', (t) => 1.5 * 1.380649e-23 * t)
F('sound-level-db', 'intensity', (i) => 10 * Math.log10(i / 1e-12))
F('beats', 'frequency1 frequency2', (a, b) => abs(a - b))
F('string-frequency', 'length tension linearDensity', (l, t, m) => sqrt(t / m) / (2 * l))
F(
  'doppler',
  'sourceHz waveSpeed observerTowards sourceTowards',
  (f, v, o, s) => (f * (v + o)) / (v - s),
  '440 343 5 10',
)
F('snell-angle', 'n1 n2 incidenceDeg', (a, b, t) => Math.asin((a * sin(t * rad)) / b) / rad)
F('critical-angle', 'outsideIndex insideIndex', (a, b) => Math.asin(a / b) / rad)
F('lens-image-distance', 'focalLength realObjectDistance', (f, u) => (f * u) / (u - f))
F('fringe-width', 'wavelength screenDistance slitSpacing', (w, d, s) => (w * d) / s)
F('photon-energy', 'wavelength', (w) => (6.62607015e-34 * 299792458) / w)
F('de-broglie', 'mass speed', (m, v) => 6.62607015e-34 / (m * v))
F('mass-energy', 'mass', (m) => m * 299792458 ** 2)
F('coulomb-force', 'charge1 charge2 distance', (a, b, r) => (8.9875517923e9 * a * b) / r ** 2)
F('electric-field', 'charge distance', (q, r) => (8.9875517923e9 * q) / r ** 2)
F('parallel-capacitance-plates', 'area gap relativePermittivity', (a, d, k) => (8.8541878128e-12 * a * k) / d)
F('capacitor-energy', 'capacitance voltage', (c, v) => (c * v * v) / 2)
F('wire-resistance', 'resistivity length area', (r, l, a) => (r * l) / a)
F('joule-heating', 'current resistance time', (i, r, t) => i * i * r * t)
F('electric-power', 'voltage resistance', (v, r) => (v * v) / r)
F('magnetic-force', 'charge speed tesla degrees', (q, v, b, t) => q * v * b * sin(t * rad))
F('solenoid-field', 'turns current length', (n, i, l) => (4e-7 * p * n * i) / l)
F('resonance', 'henry farad', (l, c) => 1 / (2 * p * sqrt(l * c)))
F('ac-impedance', 'resistance henry farad Hz', (r, l, c, f) => hypot(r, 2 * p * f * l - 1 / (2 * p * f * c)))
group = 'Chemistry'
F('molarity', 'grams gramsPerMol litres', (m, g, l) => m / g / l)
F('molality', 'grams gramsPerMol solventGrams', (m, g, s) => (1000 * m) / g / s)
F('particles', 'moles', (n) => n * 6.02214076e23)
F('mole-fraction', 'molesA molesB', (a, b) => a / (a + b))
F('dilution-volume', 'stockM targetM finalMl', (s, t, v) => (t * v) / s, '5 2 100')
F('ph', 'hydrogenM', (h) => -Math.log10(h), '1e-5')
F('buffer-ph', 'pKa base acid', (k, b, a) => k + Math.log10(b / a))
F('osmotic-pressure', 'vanHoff molarity kelvin', (i, m, t) => i * m * 8314.462618 * t)
F('boiling-rise', 'vanHoff Kb molality', (i, k, m) => i * k * m)
F('gibbs-energy', 'enthalpyJ kelvin entropyJPerK', (h, t, s) => h - t * s)
F('equilibrium-constant', 'deltaGJPerMol kelvin', (g, t) => exp(-g / (8.314462618 * t)))
F('first-order-half-life', 'rate', (k) => log(2) / k)
F('decay', 'initial time halfLife', (a, t, h) => a * 2 ** (-t / h))
F('arrhenius', 'prefactor activationJPerMol kelvin', (a, e, t) => a * exp(-e / (8.314462618 * t)))
F('bond-order', 'bonding antibonding', (a, b) => (a - b) / 2, '8 2')
F('gas-density', 'pressurePa kgPerMol kelvin', (a, m, t) => (a * m) / (8.314462618 * t))
group = 'Creator'
F('video-size-mb', 'videoKbps audioKbps seconds', (v, a, t) => ((v + a) * t) / 8000)
F('video-budget-kbps', 'maxMB seconds audioKbps', (m, s, a) => floor((m * 8000) / s - a))
F('frame-count', 'seconds fps', (s, f) => round(s * f))
F('frame-time-ms', 'fps', (f) => 1000 / f)
F('slow-motion-duration', 'seconds capturedFPS timelineFPS', (s, c, t) => (s * c) / t)
F('speed-up-percent', 'originalSeconds targetSeconds', (a, b) => 100 * (a / b - 1))
F('montage-duration', 'clips secondsEach overlap', (n, t, d) => nat(n) * t - (n - 1) * d, '5 10 1')
F('audio-size-mb', 'sampleHz bits channels seconds', (h, b, c, t) => (h * b * c * t) / 8e6)
F('audio-gain-db', 'currentPeak targetPeak', (a, b) => 20 * Math.log10(b / a))
F('pitch-ratio', 'semitones', (s) => 2 ** (s / 12))
F('beat-duration-ms', 'bpm', (b) => 60000 / b)
F('beat-markers', 'bpm count', (b, n) => seq(nat(n, 500)).map((i) => (60 * (i - 1)) / b))
F('bars-duration', 'bpm beatsPerBar bars', (b, n, c) => (60 * n * c) / b)
F('midi-frequency', 'note', (n) => 440 * 2 ** ((nat(n, 127) - 69) / 12))
F('nearest-midi', 'Hz', (f) => round(69 + 12 * Math.log2(f / 440)))
F('aspect-fit', 'width height targetW targetH', (w, h, a, b) =>
  [w, h].map((x) => floor(x * min(a / w, b / h))),
)
F('center-crop', 'width height targetW targetH', (w, h, a, b) => {
  const k = min(w / a, h / b)
  return { x: floor((w - a * k) / 2), y: floor((h - b * k) / 2), width: floor(a * k), height: floor(b * k) }
})
F('pixel-density', 'width height inches', (w, h, d) => hypot(w, h) / d)
F('print-pixels', 'widthCm heightCm dpi', (w, h, d) => [w, h].map((a) => round((a * d) / 2.54)))
F('raw-image-mb', 'width height bitsPerPixel', (w, h, b) => (w * h * b) / 8e6)
F('megapixels', 'width height', (a, b) => (a * b) / 1e6)
F('script-budget', 'seconds wordsPerMinute', (s, w) => floor((s * w) / 60))
F('caption-seconds', 'characters charsPerSecond', (c, r) => ceil(c / r))
F('watch-hours', 'views avgSeconds', (v, t) => (v * t) / 3600)
F(
  'views-needed',
  'goalHours currentHours avgSeconds',
  (g, c, t) => max(0, ceil(((g - c) * 3600) / t)),
  '4000 500 120',
)
F('engagement-rate', 'likes comments shares views', (l, c, s, v) => (100 * (l + c + s)) / v, '100 10 15 2000')
F('revenue-per-thousand', 'earnings views', (e, v) => (1000 * e) / v)
F('funnel-orders', 'impressions clickPercent purchasePercent', (n, c, b) => (n * c * b) / 10000)
F('upload-minutes', 'MB Mbps', (m, s) => (8 * m) / s / 60)
F('posting-interval-hours', 'days posts', (d, n) => (24 * d) / n)
group = 'Business'
F('simple-interest', 'principal annualPercent years', (p, r, t) => (p * r * t) / 100)
F(
  'compound-balance',
  'principal annualPercent years periodsPerYear',
  (p, r, t, n) => p * (1 + r / (100 * n)) ** (n * t),
)
F('emi', 'principal annualPercent months', (p, r, n) =>
  r === 0 ? p / n : (p * r) / 1200 / (1 - (1 + r / 1200) ** -n),
)
F('savings-target-monthly', 'goal saved months', (g, s, m) => max(0, (g - s) / m), '5000 1000 10')
F('cagr', 'start end years', (a, b, t) => 100 * ((b / a) ** (1 / t) - 1))
F('present-value', 'future ratePercent years', (a, r, n) => a / (1 + r / 100) ** n)
F('annuity-value', 'deposit periodicPercent periods', (d, r, n) =>
  r === 0 ? d * n : (d * ((1 + r / 100) ** n - 1) * 100) / r,
)
F('discount-price', 'price discountPercent', (v, d) => v * (1 - d / 100))
F('stacked-discount', 'firstPercent secondPercent', (a, b) => a + b - (a * b) / 100)
F('inclusive-tax-part', 'gross ratePercent', (g, r) => (g * r) / (100 + r))
F('margin-price', 'cost desiredMarginPercent', (c, m) => c / (1 - m / 100))
F('gross-margin', 'cost sale', (c, s) => (100 * (s - c)) / s)
F('break-even-units', 'fixedCost unitCost price', (f, c, s) => ceil(f / (s - c)))
F('order-profit', 'sale cost shipping feePercent adCost', (s, c, h, f, a) => s * (1 - f / 100) - c - h - a)
F('inventory-reorder', 'dailySales leadDays safetyStock', (d, l, s) => ceil(d * l + s))
F('economic-order-quantity', 'annualDemand orderCost holdingCost', (d, o, h) => sqrt((2 * d * o) / h))
F('inventory-days', 'averageStock annualUnits', (a, b) => (365 * a) / b)
F('straight-depreciation', 'cost salvage life', (c, s, l) => (c - s) / l, '500 50 5')
F('declining-book-value', 'cost annualPercent years', (c, r, t) => c * (1 - r / 100) ** t)
F('runway-months', 'cash monthlySpend monthlyIncome', (c, s, i) => c / (s - i), '100 20 5')
F('split-bill', 'total tipPercent people', (t, p, n) => (t * (1 + p / 100)) / n)
F('fuel-cost', 'km kmPerL pricePerL', (d, e, c) => (d * c) / e)
F('power-cost', 'watts hours days ratePerKWh', (w, h, d, r) => (w * h * d * r) / 1000)
F('exam-score', 'correct wrong marks penalty', (c, w, m, p) => c * m - w * p)
F('study-daily-target', 'total completed days', (t, c, d) => max(0, ceil((t - c) / d)), '2423 100 115')
F('focus-cycles', 'minutes focus break', (t, f, b) => floor((t + b) / (f + b)), '120 25 5')
F(
  'attendance-needed',
  'attended held targetPercent',
  (a, h, t) => max(0, ceil((h * t - 100 * a) / (100 - t))),
  '60 90 75',
)
group = 'Statistics'
const mean = (a) => sum(a) / a.length
const sorted = (a) => [...a].sort((x, y) => x - y)
const freq = (a) => {
  const m = new Map()
  for (const x of a) m.set(x, (m.get(x) || 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1])
}
function quantile(a, f) {
  const b = sorted(a),
    x = (a.length - 1) * f,
    i = floor(x)
  return b[i] + (x - i) * ((b[i + 1] ?? b[i]) - b[i])
}
const median = (a) => quantile(a, 0.5)
function variance(a, d = 0) {
  const m = mean(a)
  return sum(a.map((x) => (x - m) ** 2)) / (a.length - d)
}
const sd = (a) => sqrt(variance(a))
const delta = (a) => a.slice(1).map((x, i) => x - a[i])
const z = (a) => {
  const m = mean(a),
    s = sd(a)
  return a.map((x) => (x - m) / s)
}
function cumulative(a, combine) {
  let v = a[0]
  return a.map((x, i) => (i ? (v = combine(v, x, i)) : v))
}
function batch(hint, example, obj, parse = (x) => x) {
  for (const [name, fn] of Object.entries(obj)) add(name, hint, example, (s) => fn(parse(s)))
}
batch(
  'numbers separated by spaces',
  '1 2 3 4 4 9',
  {
    sum,
    product,
    mean,
    median,
    minimum: (a) => min(...a),
    maximum: (a) => max(...a),
    range: (a) => max(...a) - min(...a),
    mode: (a) => {
      const f = freq(a)
      return f.filter((x) => x[1] === f[0][1]).map((x) => x[0])
    },
    'frequency-table': freq,
    'distinct-count': (a) => new Set(a).size,
    'geometric-mean': (a) => exp(mean(a.map(log))),
    'harmonic-mean': (a) => 1 / mean(a.map((x) => 1 / x)),
    'root-mean-square': (a) => sqrt(mean(a.map((x) => x * x))),
    'population-variance': variance,
    'sample-variance': (a) => variance(a, 1),
    'standard-deviation': sd,
    'standard-error': (a) => sqrt(variance(a, 1) / a.length),
    'variation-percent': (a) => (100 * sd(a)) / mean(a),
    'mean-absolute-deviation': (a) => {
      const m = mean(a)
      return mean(a.map((x) => abs(x - m)))
    },
    'median-absolute-deviation': (a) => {
      const m = median(a)
      return median(a.map((x) => abs(x - m)))
    },
    skewness: (a) => mean(z(a).map((x) => x ** 3)),
    'excess-kurtosis': (a) => mean(z(a).map((x) => x ** 4)) - 3,
    quartiles: (a) => [0.25, 0.5, 0.75].map((f) => quantile(a, f)),
    deciles: (a) => seq(9).map((i) => quantile(a, i / 10)),
    'interquartile-range': (a) => quantile(a, 0.75) - quantile(a, 0.25),
    'iqr-outliers': (a) => {
      const l = quantile(a, 0.25),
        u = quantile(a, 0.75),
        d = 1.5 * (u - l)
      return a.filter((x) => x < l - d || x > u + d)
    },
    'z-scores': z,
    'min-max-scale': (a) => {
      const m = min(...a),
        r = max(...a) - m
      return a.map((x) => (x - m) / r)
    },
    'share-percent': (a) => {
      const t = sum(a)
      return a.map((x) => (100 * x) / t)
    },
    'dense-rank': (a) => {
      const m = new Map([...new Set(sorted(a).reverse())].map((x, i) => [x, i + 1]))
      return a.map((x) => m.get(x))
    },
    'number-sort': sorted,
    'running-total': (a) => cumulative(a, (x, y) => x + y),
    'running-average': (a) => cumulative(a, (x, y, i) => (x * i + y) / (i + 1)),
    'running-peak': (a) => cumulative(a, (x, y) => max(x, y)),
    'moving-average-3': (a) => a.slice(2).map((x, i) => (x + a[i] + a[i + 1]) / 3),
    differences: delta,
    'percent-growth-series': (a) => delta(a).map((d, i) => (100 * d) / abs(a[i])),
    'local-peaks': (a) => a.filter((x, i) => x > a[i - 1] && x > a[i + 1]),
    'positive-sum': (a) => sum(a.filter((x) => x > 0)),
    'sign-counts': (a) => freq(a.map(Math.sign)),
    'parallel-resistance': (a) => 1 / sum(a.map((x) => 1 / x)),
    'polynomial-derivative': (a) => a.slice(0, -1).map((x, i) => x * (a.length - i - 1)),
    'polynomial-integral': (a) => [...a.map((x, i) => x / (a.length - i)), 0],
    'binary-entropy-bits': (a) => -sum(freq(a).map(([, n]) => (n / a.length) * Math.log2(n / a.length))),
  },
  nums,
)
function pair(s) {
  const a = s.split('|')
  check(a.length === 2, 'Separate two inputs with |')
  return a.map((x) => x.trim())
}
const dot = (a, b) => sum(a.map((x, i) => x * b[i]))
const center = (a) => {
  const m = mean(a)
  return a.map((x) => x - m)
}
const cov = (a, b) => dot(center(a), center(b)) / a.length
batch(
  'two equal-length series | separated',
  '1 2 3 | 2 5 7',
  {
    covariance: ([a, b]) => cov(a, b),
    correlation: ([a, b]) => cov(a, b) / sd(a) / sd(b),
    regression: ([a, b]) => {
      const slope = cov(a, b) / variance(a)
      return { slope, intercept: mean(b) - slope * mean(a) }
    },
    'weighted-mean': ([a, b]) => dot(a, b) / sum(b),
    'cosine-similarity': ([a, b]) => dot(a, b) / hypot(...a) / hypot(...b),
    'manhattan-distance': ([a, b]) => sum(a.map((x, i) => abs(x - b[i]))),
    'root-mean-square-error': ([a, b]) => sqrt(mean(a.map((x, i) => (x - b[i]) ** 2))),
    'absolute-percent-error-mean': ([a, b]) => 100 * mean(a.map((x, i) => abs((x - b[i]) / x))),
    'paired-products': ([a, b]) => a.map((x, i) => x * b[i]),
    'paired-sums': ([a, b]) => a.map((x, i) => x + b[i]),
  },
  (s) => {
    const [a, b] = pair(s).map(nums)
    check(a.length === b.length)
    return [a, b]
  },
)
group = 'Writing'
const words = (s) => s.match(/[\p{L}\p{M}\p{N}]+/gu) || []
const lower = (s) => s.toLowerCase()
const cap = (s) => s.replace(/^\p{L}/u, (x) => x.toUpperCase())
const lines = (s) => s.split(/\r?\n/)
const unique = (a) => [...new Set(a)]
const encoder = new TextEncoder()
const graphemes = (s) => Array.from(new Intl.Segmenter().segment(s), (x) => x.segment)
const tokens = (s) => words(lower(s))
const sentences = (s) =>
  Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(s), (x) =>
    x.segment.trim(),
  ).filter(Boolean)
const demo = 'Hey JARVIS! Study smart.\nStudy 25 minutes. #Focus @lavishphase'
batch('text', demo, {
  uppercase: (s) => s.toUpperCase(),
  lowercase: lower,
  'title-case': (s) => lower(s).replace(/[\p{L}\p{M}]+/gu, cap),
  'sentence-case': (s) => sentences(lower(s)).map(cap).join(' '),
  'swap-case': (s) => [...s].map((x) => (x === lower(x) ? x.toUpperCase() : lower(x))).join(''),
  'reverse-text': (s) => graphemes(s).reverse().join(''),
  'reverse-words': (s) => s.trim().split(/\s+/).reverse().join(' '),
  'word-count': (s) => words(s).length,
  'character-count': (s) => graphemes(s).length,
  'utf8-bytes': (s) => encoder.encode(s).length,
  'sentence-count': (s) => sentences(s).length,
  'paragraph-count': (s) => s.trim().split(/\n\s*\n/).length,
  'reading-seconds': (s) => ceil(words(s).length * 0.3),
  'speech-seconds': (s) => ceil((words(s).length * 60) / 130),
  'lexical-diversity': (s) => unique(tokens(s)).length / tokens(s).length,
  'word-frequency': (s) => freq(tokens(s)),
  'letter-frequency': (s) => freq(lower(s).match(/\p{L}/gu) || []),
  'unique-words': (s) => unique(tokens(s)).join(' '),
  'repeated-words': (s) => freq(tokens(s)).filter((x) => x[1] > 1),
  'longest-word': (s) => words(s).sort((a, b) => b.length - a.length)[0] || '',
  'average-word-length': (s) => mean(words(s).map((x) => graphemes(x).length)),
  'sentence-split': (s) => sentences(s).join('\n'),
  'word-per-line': (s) => words(s).join('\n'),
  'word-pairs': (s) => {
    const a = tokens(s)
    return freq(a.slice(1).map((x, i) => a[i] + ' ' + x))
  },
  initials: (s) =>
    words(s)
      .map((x) => [...x][0])
      .join('')
      .toUpperCase(),
  slug: (s) => tokens(s).join('-'),
  'snake-case': (s) => tokens(s).join('_'),
  'pascal-case': (s) => tokens(s).map(cap).join(''),
  'camel-case': (s) =>
    tokens(s)
      .map((x, i) => (i ? cap(x) : x))
      .join(''),
  'constant-case': (s) => tokens(s).join('_').toUpperCase(),
  'file-safe-name': (s) => s.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, ''),
  'normalize-spaces': (s) => s.trim().replace(/\s+/g, ' '),
  'strip-punctuation': (s) => s.replace(/\p{P}/gu, ''),
  'strip-digits': (s) => s.replace(/\p{N}/gu, ''),
  'strip-accents': (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
  'normalize-unicode': (s) => s.normalize('NFKC'),
  'straight-quotes': (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"),
  'clean-invisible': (s) => s.replace(/[\u200b\u2060\ufeff]/g, ''),
  'extract-numbers': (s) => s.match(/[+-]?\d+(?:\.\d+)?/g) || [],
  'extract-links': (s) => s.match(/https?:\/\/[^\s<>"]+/gi) || [],
  'extract-emails': (s) => s.match(/[\w.+-]+@[\w.-]+\.\w+/g) || [],
  'extract-tags': (s) => unique(s.match(/#[\p{L}\p{M}\w]+/gu) || []),
  'extract-mentions': (s) => unique(s.match(/(?:^|(?<=\s))@\w+/g) || []),
  'strip-links': (s) => s.replace(/https?:\/\/\S+/gi, ''),
  'strip-tags': (s) => s.replace(/#[\p{L}\p{M}\w]+/gu, ''),
  'mask-digits': (s) => s.replace(/\d/g, '•'),
  'make-hashtags': (s) =>
    unique(tokens(s))
      .map((x) => '#' + x)
      .join(' '),
  'palindrome-test': (s) => {
    const a = graphemes(tokens(s).join(''))
    return a.join('') === a.reverse().join('')
  },
  'unicode-points': (s) =>
    [...s].map((x) => 'U+' + x.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' '),
  'youtube-description-budget': (s) => 5000 - [...s].length,
  'telegram-text-budget': (s) => 4096 - [...s].length,
  'separate-emojis': (s) =>
    graphemes(s)
      .filter((x) => /\p{Extended_Pictographic}/u.test(x))
      .join(' '),
})
group = 'Lists'
batch(
  'one item per line',
  'Physics\nMaths\nPhysics\nChemistry',
  {
    'count-lines': (a) => a.length,
    'dedupe-lines': unique,
    'duplicate-lines': (a) =>
      freq(a)
        .filter((x) => x[1] > 1)
        .map((x) => x[0]),
    'singleton-lines': (a) =>
      freq(a)
        .filter((x) => x[1] === 1)
        .map((x) => x[0]),
    'sort-lines': (a) => a.sort((x, y) => x.localeCompare(y, 'en', { numeric: true })),
    'sort-by-length': (a) => a.sort((x, y) => x.length - y.length),
    'reverse-lines': (a) => a.reverse(),
    'trim-lines': (a) => a.map((x) => x.trim()),
    'remove-empty-lines': (a) => a.filter((x) => x.trim()),
    'number-lines': (a) => a.map((x, i) => i + 1 + '. ' + x),
    'bullet-list': (a) => a.map((x) => '• ' + x),
    checklist: (a) => a.map((x) => '- [ ] ' + x),
    'markdown-quote': (a) => a.map((x) => '> ' + x),
    'markdown-headings': (a) => a.map((x) => '## ' + x),
    'indent-lines': (a) => a.map((x) => '    ' + x),
    'unindent-lines': (a) => a.map((x) => x.replace(/^(?:\t| {1,4})/, '')),
    'remove-list-markers': (a) => a.map((x) => x.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '')),
    'join-comma': (a) => a.join(', '),
    'join-paragraph': (a) => a.join(' '),
    'odd-lines': (a) => a.filter((_, i) => i % 2 === 0),
    'even-lines': (a) => a.filter((_, i) => i % 2),
    'lines-json': (a) => JSON.stringify(a),
    'line-lengths': (a) => a.map((x) => x.length + '  ' + x),
    'double-space-lines': (a) => a.join('\n\n'),
  },
  lines,
)
batch(
  'two lists of words separated by |',
  'red green blue | blue pink',
  {
    union: ([a, b]) => unique([...a, ...b]),
    intersection: ([a, b]) => unique(a.filter((x) => b.includes(x))),
    difference: ([a, b]) => unique(a.filter((x) => !b.includes(x))),
    'symmetric-difference': ([a, b]) => unique([...a, ...b]).filter((x) => !a.includes(x) || !b.includes(x)),
    'jaccard-score': ([a, b]) => unique(a.filter((x) => b.includes(x))).length / unique([...a, ...b]).length,
    'zip-lists': ([a, b]) => a.map((x, i) => [x, b[i] ?? null]),
  },
  (s) => pair(s).map(words),
)
batch(
  'search term | text',
  'study | Study today\nReview tomorrow',
  {
    'matching-lines': ([q, s]) => lines(s).filter((x) => lower(x).includes(lower(q))),
    'exclude-lines': ([q, s]) => lines(s).filter((x) => !lower(x).includes(lower(q))),
    'count-occurrences': ([q, s]) => lower(s).split(lower(q)).length - 1,
    'prefix-lines': ([q, s]) => lines(s).map((x) => q + x),
    'suffix-lines': ([q, s]) => lines(s).map((x) => x + q),
    'split-literal': ([q, s]) => s.split(q),
  },
  pair,
)
group = 'Units'
for (const [name, units] of Object.entries({
  length: {
    m: 1,
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    inch: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
    nmi: 1852,
  },
  mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125, tonne: 1000 },
  area: { m2: 1, km2: 1e6, ft2: 0.09290304, acre: 4046.8564224, ha: 10000, yd2: 0.83612736 },
  volume: { L: 1, ml: 0.001, m3: 1000, usgal: 3.785411784, ukgal: 4.54609, uscup: 0.2365882365 },
  duration: { s: 1, ms: 0.001, min: 60, h: 3600, day: 86400, week: 604800 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 1852 / 3600 },
  angle: { deg: rad, rad: 1, turn: 2 * p, grad: p / 200 },
  pressure: { Pa: 1, kPa: 1000, bar: 1e5, atm: 101325, psi: 6894.757293, torr: 101325 / 760 },
  force: { N: 1, kN: 1000, dyne: 1e-5, lbf: 4.448221615, kgf: 9.80665 },
  energy: { J: 1, kJ: 1000, Wh: 3600, kWh: 36e5, cal: 4.184, kcal: 4184, eV: 1.602176634e-19 },
  power: { W: 1, kW: 1000, hp: 745.699872, mW: 0.001 },
  frequency: { Hz: 1, kHz: 1000, MHz: 1e6, GHz: 1e9, rpm: 1 / 60 },
  storage: { B: 1, bit: 0.125, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 2 ** 20, GiB: 2 ** 30 },
  bandwidth: { bps: 1, kbps: 1000, Mbps: 1e6, Gbps: 1e9, 'MB/s': 8e6, 'MiB/s': 8 * 2 ** 20 },
  density: { 'kg/m3': 1, 'g/cm3': 1000, 'lb/ft3': 16.01846337 },
  flow: { 'L/min': 1, 'm3/s': 60000, 'L/s': 60, 'usgal/min': 3.785411784 },
  acceleration: { 'm/s2': 1, g: 9.80665, 'ft/s2': 0.3048 },
  torque: { Nm: 1, 'lb-ft': 1.355817948, kgfm: 9.80665 },
  charge: { C: 1, Ah: 3600, mAh: 3.6 },
  current: { A: 1, mA: 0.001, uA: 1e-6, kA: 1000 },
  voltage: { V: 1, kV: 1000, mV: 0.001, uV: 1e-6 },
  resistance: { ohm: 1, kohm: 1000, Mohm: 1e6 },
  capacitance: { F: 1, uF: 1e-6, nF: 1e-9, pF: 1e-12 },
  inductance: { H: 1, mH: 0.001, uH: 1e-6 },
  'magnetic-flux-density': { T: 1, gauss: 0.0001, mT: 0.001 },
  illuminance: { lux: 1, footcandle: 10.76391, phot: 10000 },
  typography: { px: 1, pt: 96 / 72, pc: 16, inch: 96, mm: 96 / 25.4 },
  'large-numbers': { unit: 1, thousand: 1000, lakh: 1e5, crore: 1e7, million: 1e6, billion: 1e9 },
  'dynamic-viscosity': { 'Pa.s': 1, poise: 0.1, cP: 0.001 },
  'kinematic-viscosity': { 'm2/s': 1, stokes: 0.0001, cSt: 1e-6 },
})) {
  const keys = Object.keys(units)
  add('convert-' + name, 'value from to · ' + keys.join(' / '), '10 ' + keys.slice(0, 2).join(' '), (s) => {
    const a = s.trim().split(/\s+/),
      [v, x, y] = a
    check(a.length === 3 && keys.includes(x) && keys.includes(y), 'Check units and case')
    return (number(v) * units[x]) / units[y]
  })
}
F('temperature', 'Celsius', (c) => ({ fahrenheit: c * 1.8 + 32, kelvin: c + 273.15 }))
group = 'Developer'
const hex = (b) => b.toString(16).padStart(2, '0')
const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b)
batch('plain text', 'JARVIS नमस्ते 42', {
  'base64-encode': (s) => btoa(String.fromCharCode(...encoder.encode(s))),
  'hex-encode': (s) => Array.from(encoder.encode(s), hex).join(''),
  'url-encode': encodeURIComponent,
  'html-escape': (s) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;'),
  'regex-escape': (s) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'),
  'json-quote': JSON.stringify,
  rot13: (s) =>
    s.replace(/[a-z]/gi, (c) => {
      const a = c < 'a' ? 65 : 97
      return String.fromCharCode(a + ((c.charCodeAt(0) - a + 13) % 26))
    }),
  'utf8-binary': (s) => Array.from(encoder.encode(s), (x) => x.toString(2).padStart(8, '0')).join(' '),
  crc32: (s) => {
    let c = -1
    for (const b of encoder.encode(s)) {
      c ^= b
      for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return (~c >>> 0).toString(16).padStart(8, '0')
  },
  adler32: (s) => {
    let a = 1,
      b = 0
    for (const c of encoder.encode(s)) {
      a = (a + c) % 65521
      b = (b + a) % 65521
    }
    return (b * 65536 + a).toString(16).padStart(8, '0')
  },
})
add('base64-decode', 'Base64 UTF-8', 'SGVsbG8=', (s) =>
  decode(Uint8Array.from(atob(s), (x) => x.charCodeAt(0))),
)
add('hex-decode', 'hex byte pairs', '4869', (s) => {
  check(/^(?:[a-f0-9]{2})+$/i.test(s))
  return decode(Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16)))
})
add('binary-decode', 'binary bytes', '01001000 01101001', (s) =>
  decode(
    Uint8Array.from(s.split(/\s+/), (x) => {
      check(/^[01]{8}$/.test(x))
      return parseInt(x, 2)
    }),
  ),
)
add('url-decode', 'percent encoded', 'hello%20world', decodeURIComponent)
add('html-unescape', 'basic entities', '&lt;div&gt;', (s) =>
  s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&'),
)
add('base-convert', 'integer sourceBase destinationBase', 'ff 16 10', (s) => {
  check(s.trim().split(/\s+/).length === 3)
  const [n, a, b] = s.trim().split(/\s+/)
  check(n.length <= 512 && nat(+a, 36) >= 2 && nat(+b, 36) >= 2)
  let v = 0n
  for (const c of n) {
    const i = parseInt(c, 36)
    check(i < a)
    v = v * BigInt(a) + BigInt(i)
  }
  return v.toString(+b)
})
batch(
  'absolute URL',
  'https://example.org/files/test.jpg?q=music&utm_source=demo#top',
  {
    'url-parts': (u) => ({
      scheme: u.protocol,
      host: u.hostname,
      port: u.port,
      path: u.pathname,
      query: u.search,
      fragment: u.hash,
    }),
    'url-parameters': (u) => [...u.searchParams],
    'strip-tracking': (u) => {
      for (const k of [...u.searchParams.keys()])
        if (/^(utm_|gclid$|fbclid$|msclkid$)/i.test(k)) u.searchParams.delete(k)
      return u.href
    },
    'sort-query': (u) => {
      u.searchParams.sort()
      return u.href
    },
    'url-filename': (u) => decodeURIComponent(u.pathname.split('/').pop()),
    'url-origin': (u) => u.origin,
  },
  (s) => new URL(s),
)
batch(
  'JSON object',
  '{"project":"JARVIS","tasks":[1,2]}',
  {
    'json-format': (o) => JSON.stringify(o, null, 2),
    'json-minify': (o) => JSON.stringify(o),
    'json-keys': Object.keys,
    'json-values': Object.values,
    'json-entries': Object.entries,
    'json-sort-keys': (o) =>
      JSON.stringify(
        o,
        (_, x) =>
          x && typeof x === 'object' && !Array.isArray(x)
            ? Object.fromEntries(
                Object.keys(x)
                  .sort()
                  .map((k) => [k, x[k]]),
              )
            : x,
        2,
      ),
    'json-types': (o) =>
      Object.fromEntries(
        Object.entries(o).map(([k, v]) => [k, v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v]),
      ),
    'json-query-string': (o) => new URLSearchParams(Object.entries(o)).toString(),
  },
  JSON.parse,
)
batch(
  'JSON array',
  '[1,2,2,[3,4]]',
  {
    'json-lines': (a) => a.map((x) => JSON.stringify(x)).join('\n'),
    'json-flatten': (a) => a.flat(Infinity),
    'json-dedupe': (a) => unique(a.map((x) => JSON.stringify(x))).map((x) => JSON.parse(x)),
    'json-reverse': (a) => a.reverse(),
  },
  (s) => {
    const a = JSON.parse(s)
    check(Array.isArray(a))
    return a
  },
)
add('parse-json-lines', 'one JSON value per line', '{"a":1}\n{"a":2}', (s) =>
  lines(s).map((x) => JSON.parse(x)),
)
batch(
  'tab-separated table',
  'name\tpoints\nSam\t4\nAvi\t7',
  {
    'tsv-json': ([head, ...rows]) => rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]]))),
    'tsv-csv': (a) => a.map((r) => r.map((x) => '"' + x.replaceAll('"', '""') + '"').join(',')).join('\n'),
    'tsv-transpose': (a) => a[0].map((_, i) => a.map((r) => r[i]).join('\t')).join('\n'),
    'tsv-markdown': ([head, ...rows]) =>
      [head, head.map(() => '---'), ...rows]
        .map((r) => '| ' + r.map((x) => x.replaceAll('|', '\\|')).join(' | ') + ' |')
        .join('\n'),
    'tsv-dimensions': (a) => ({ rows: a.length, columns: a[0].length }),
  },
  (s) => {
    const a = lines(s).map((x) => x.split('\t'))
    check(a.every((r) => r.length === a[0].length))
    return a
  },
)
group = 'Colour'
function rgb(s) {
  check(/^#?[a-f0-9]{6}$/i.test(s), 'Enter a six-digit hex colour')
  return s
    .replace('#', '')
    .match(/../g)
    .map((x) => parseInt(x, 16))
}
const color = (a) => '#' + a.map((x) => hex(round(max(0, min(255, x))))).join('')
const luminance = (a) =>
  dot(
    a.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
    [0.2126, 0.7152, 0.0722],
  )
function hsv(a) {
  const [r, g, b] = a,
    m = max(...a),
    d = m - min(...a)
  return [
    d ? ((m === r ? (g - b) / d : m === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360 : 0,
    m ? d / m : 0,
    m / 255,
  ]
}
function rotate(a, angle) {
  const [h, s, v] = hsv(a)
  return color(
    [5, 3, 1].map((n) => {
      const k = (n + (h + angle) / 60) % 6
      return 255 * v * (1 - s * max(0, min(k, 4 - k, 1)))
    }),
  )
}
batch(
  'hex colour',
  '#18c7ed',
  {
    'hex-rgb': (a) => 'rgb(' + a.join(', ') + ')',
    'hex-hsv': hsv,
    'hex-hsl': (a) => {
      const [h, s, v] = hsv(a),
        l = v * (1 - s / 2)
      return [h, l === 0 || l === 1 ? 0 : (v - l) / min(l, 1 - l), l]
    },
    'hex-cmyk': (a) => {
      const m = max(...a)
      return [...a.map((v) => (m ? 1 - v / m : 0)), 1 - m / 255]
    },
    luminance,
    'text-colour': (a) => (luminance(a) > 0.1791287847 ? '#000000' : '#ffffff'),
    'invert-colour': (a) => color(a.map((x) => 255 - x)),
    grayscale: (a) => color(Array(3).fill(dot(a, [0.299, 0.587, 0.114]))),
    sepia: (a) =>
      color(
        [
          [0.393, 0.769, 0.189],
          [0.349, 0.686, 0.168],
          [0.272, 0.534, 0.131],
        ].map((b) => dot(a, b)),
      ),
    'web-safe': (a) => color(a.map((x) => round(x / 51) * 51)),
    'hue-complement': (a) => rotate(a, 180),
    'triad-palette': (a) => [0, 120, 240].map((h) => rotate(a, h)),
    'analogous-palette': (a) => [330, 0, 30].map((h) => rotate(a, h)),
    'split-complement': (a) => [0, 150, 210].map((h) => rotate(a, h)),
    'square-palette': (a) => [0, 90, 180, 270].map((h) => rotate(a, h)),
    'tint-scale': (a) => seq(10).map((i) => color(a.map((x) => x + ((255 - x) * i) / 10))),
    'shade-scale': (a) => seq(10).map((i) => color(a.map((x) => x * (1 - i / 10)))),
  },
  rgb,
)
F('rgb-hex', 'red green blue', (...a) => color(a.map((x) => nat(x, 255))))
batch(
  'hex | hex',
  '#111111 | #00bbff',
  {
    'contrast-ratio': (a) => {
      const [l, h] = sorted(a.map(luminance))
      return (h + 0.05) / (l + 0.05)
    },
    'css-gradient': (a) => 'linear-gradient(90deg, ' + a.map(color).join(', ') + ')',
    'colour-blend': ([a, b]) => color(a.map((v, i) => (v + b[i]) / 2)),
    'rgb-distance': ([a, b]) => hypot(...a.map((x, i) => x - b[i])),
  },
  (s) => pair(s).map(rgb),
)
group = 'Calendar · UTC'
const day = 86400000
const iso = (d) => new Date(d).toISOString().slice(0, 10)
function date(s) {
  check(/^[1-9]\d{3}-\d\d-\d\d$/.test(s) && iso(s) === s, 'Use YYYY-MM-DD')
  return new Date(s)
}
const year = (d) => d.getUTCFullYear()
const month = (d) => d.getUTCMonth()
const start = (d) => Date.UTC(year(d), 0, 1)
const weekday = (d) => (d.getUTCDay() + 6) % 7
const monthEnd = (d) => Date.UTC(year(d), month(d) + 1, 0)
const shift = (d, n) => new Date(+d + n * day)
batch(
  'YYYY-MM-DD',
  '2028-02-29',
  {
    weekday: (d) => d.toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' }),
    'day-of-year': (d) => (d - start(d)) / day + 1,
    'days-left-year': (d) => (Date.UTC(year(d), 11, 31) - d) / day,
    'leap-year': (d) => new Date(Date.UTC(year(d), 1, 29)).getUTCMonth() === 1,
    'month-length': (d) => new Date(monthEnd(d)).getUTCDate(),
    'days-left-month': (d) => (monthEnd(d) - d) / day,
    'week-range': (d) => [iso(shift(d, -weekday(d))), iso(shift(d, 6 - weekday(d)))],
    'iso-week': (d) => {
      const t = shift(d, 3 - weekday(d))
      return { year: year(t), week: ceil(((t - start(t)) / day + 1) / 7) }
    },
    'quarter-range': (d) => {
      const m = 3 * floor(month(d) / 3)
      return [iso(Date.UTC(year(d), m, 1)), iso(Date.UTC(year(d), m + 3, 0))]
    },
    'india-fiscal-year': (d) => {
      const y = year(d) - Number(month(d) < 3)
      return y + '–' + (y + 1)
    },
    'next-weekday': (d) => iso(shift(d, weekday(d) >= 4 ? 7 - weekday(d) : 1)),
    'unix-seconds': (d) => +d / 1000,
    'revision-dates': (d) => [1, 3, 7, 14, 30].map((n) => iso(shift(d, n))),
    'month-weekends': (d) =>
      seq(new Date(monthEnd(d)).getUTCDate())
        .map((i) => new Date(Date.UTC(year(d), month(d), i)))
        .filter((t) => weekday(t) >= 5)
        .map(iso),
  },
  date,
)
batch(
  'start | end · YYYY-MM-DD',
  '2027-01-01 | 2027-01-31',
  {
    'days-between': ([a, b]) => (b - a) / day,
    'weekdays-inclusive': ([a, b]) =>
      seq(1 + (b - a) / day).filter((i) => weekday(shift(a, i - 1)) < 5).length,
    'weekly-dates': ([a, b]) => seq(1 + floor((b - a) / (day * 7))).map((i) => iso(shift(a, 7 * (i - 1)))),
    'age-years': ([a, b]) => year(b) - year(a) - Number(iso(b).slice(5) < iso(a).slice(5)),
  },
  (s) => pair(s).map(date),
)
add('add-days', 'YYYY-MM-DD | signed days', '2026-12-01 | 45', (s) => {
  const [d, n] = pair(s)
  return iso(shift(date(d), number(n)))
})
add('unix-date', 'epoch seconds', '1700000000', (s) => new Date(number(s) * 1000).toISOString())
group = 'Workflow'
function timecode(seconds) {
  const n = round(seconds * 1000)
  check(n >= 0 && n < 360000000)
  return (
    [floor(n / 3600000), floor(n / 60000) % 60, floor(n / 1000) % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':') +
    ',' +
    String(n % 1000).padStart(3, '0')
  )
}
add('srt-draft', 'seconds per line | lines', '3 | Intro\nMain idea\nSummary', (s) => {
  const [t, a] = pair(s),
    n = number(t)
  check(n >= 0.1)
  return lines(a)
    .map((x, i) => [i + 1, timecode(n * i) + ' --> ' + timecode(n * (i + 1)), x].join('\n'))
    .join('\n\n')
})
add(
  'srt-to-vtt',
  'SRT subtitles',
  '1\n00:00:00,000 --> 00:00:02,000\nWelcome',
  (s) => 'WEBVTT\n\n' + s.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2'),
)
add('subtitle-transcript', 'SRT subtitles', '1\n00:00:00,000 --> 00:00:02,000\nWelcome', (s) =>
  lines(s)
    .filter((x) => x.trim() && !/^\d+$|-->/.test(x))
    .join(' '),
)
add('chapter-markers', 'seconds | chapter titles', '30 | Intro\nDemo\nResults', (s) => {
  const [t, a] = pair(s)
  return lines(a)
    .map((x, i) => timecode(number(t) * i).slice(0, 8) + ' ' + x)
    .join('\n')
})
add('telegram-link', 'bot username | start parameter', 'DemoBot | ref_123', (s) => {
  const [bot, q] = pair(s)
  check(/^[a-z]\w{1,28}bot$/i.test(bot) && /^[\w-]{1,64}$/.test(q))
  return 'https://t.me/' + bot + '?start=' + q
})
add('telegram-commands', 'one /command description per line', '/start Open menu\n/help Show help', (s) =>
  lines(s).map((x) => {
    const m = x.match(/^\/([a-z0-9_]{1,32})\s+(.{1,256})$/)
    check(m)
    return { command: m[1], description: m[2] }
  }),
)
add('youtube-timestamp', 'video id | seconds', 'abcdefghijk | 90', (s) => {
  const [id, t] = pair(s)
  check(/^[\w-]{11}$/.test(id))
  return 'https://youtu.be/' + id + '?t=' + nat(number(t))
})
add('flashcard-import', 'one question | answer per line', 'Capital of India? | New Delhi', (s) =>
  lines(s).map((x) => {
    const [q, a] = pair(x)
    check(q && a)
    return { question: q, answer: a }
  }),
)
add('round-robin', 'groups | tasks', '2 | Maths\nChemistry\nPhysics', (s) => {
  const [n, t] = pair(s),
    a = seq(nat(number(n), 50)).map(() => [])
  check(a.length)
  lines(t).forEach((x, i) => a[i % a.length].push(x))
  return a
})
add('study-blocks', 'minutes | subjects', '90 | Maths\nChemistry\nPhysics', (s) => {
  const [n, t] = pair(s),
    a = lines(t),
    m = nat(number(n))
  return a.map((x, i) => x + ' · ' + (floor(m / a.length) + Number(i < m % a.length)) + ' min')
})
