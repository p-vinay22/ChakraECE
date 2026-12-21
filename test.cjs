// Run with Node 18+ from the repository root. No packages needed.
const assert = require("node:assert/strict");
const src = require("node:fs")
  .readFileSync("index.html", "utf8")
  .split("<script>")[1]
  .split("// UI")[0];
const { lowpass, divider, mos, simplify } = require("node:vm").runInNewContext(
  src + ";({lowpass,divider,mos,simplify})",
);
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, a + " != " + b);
}
const rc = lowpass(10000, 100e-9, 1000);
close(rc.fc, 159.154943092);
close(rc.tau, 0.001);
close(lowpass(1, 1, 1 / (2 * Math.PI)).db, -3.0102999566);
close(lowpass(1, 1, 1 / (2 * Math.PI)).phase, -45);
close(divider(5, 1e4, 1e4).out, 2.5);
close(divider(5, 1e4, 1e4, 1e4).out, 5 / 3);
close(divider(5, 1e4, 1e4, 1e4).current, 1 / 3000);
close(mos(0.6, 1, 0.6, 0.001).id, 0);
close(mos(1.8, 1, 0.6, 0.001).id, 0.0007);
close(mos(2, 1, 1, 0.001).id, 0.0005);
assert.equal(mos(2, 1, 1, 0.001).region, "Saturation");
assert.equal(simplify(0x99), "B′C′ + BC");
assert.equal(simplify(0x55), "C′");
for (let bits = 0; bits < 256; bits++) {
  const expression = simplify(bits);
  for (let i = 0; i < 8; i++) {
    const result = expression
      .split(" + ")
      .some(
        (term) =>
          term === "1" ||
          (term !== "0" &&
            term
              .match(/[ABC]′?/g)
              .every(
                (literal) =>
                  Boolean(i & (4 >> "ABC".indexOf(literal[0]))) ===
                  (literal.length === 1),
              )),
      );
    assert.equal(
      result,
      Boolean(bits & (1 << i)),
      expression + " at input " + i,
    );
  }
}
console.log("Analog checks and all 2,048 Boolean evaluations passed.");
const { timer, amplifier, gate, resistance, asInteger, inverter } =
  require("node:vm").runInNewContext(
    src + ";({timer,amplifier,gate,resistance,asInteger,inverter})",
  );
close(timer(1000, 10000, 1e-7).duty, 11 / 21);
close(timer(1000, 10000, 1e-7).f, 1 / (0.0021 * Math.log(2)));
close(amplifier(true, 0.2, 10000, 100000).out, -2);
close(amplifier(false, 0.2, 10000, 100000).out, 2.2);
close(resistance(4, 7, 2), 4700);
close(resistance(1, 5, -2), 0.15);
assert.equal(asInteger("fF", 16), 255n);
assert.equal(asInteger("123", 2), null);
assert.equal(asInteger("F".repeat(64), 16), 2n ** 256n - 1n);
for (const [name, table] of Object.entries({
  AND: "0001",
  OR: "0111",
  XOR: "0110",
  NOT: "1100",
  NAND: "1110",
  NOR: "1000",
  XNOR: "1001",
}))
  for (let i = 0; i < 4; i++)
    assert.equal(gate(name, i >> 1, i % 2), Number(table[i]));
let prev = 1.8;
for (let i = 0; i <= 180; i++) {
  const v = i / 100,
    y = inverter(v, 1.8, 0.4);
  assert.ok(y <= prev && y >= 0);
  close(y + inverter(1.8 - v, 1.8, 0.4), 1.8);
  prev = y;
}
assert.equal(simplify(0x0505, 4), "B′D′");
const literals = { A: 0xff00, B: 0xf0f0, C: 0xcccc, D: 0xaaaa };
for (let bits = 0; bits <= 65535; bits++) {
  const expression = simplify(bits, 4);
  let output = 0;
  for (const term of expression.split(" + ")) {
    if (term === "0") continue;
    let mask = 65535;
    for (const literal of term.match(/[ABCD]′?/g) || []) {
      const truth = literals[literal[0]];
      mask &= literal.length === 1 ? truth : ~truth;
    }
    output |= mask;
  }
  assert.equal(output, bits, expression);
}
console.log(
  "Additional calculators and all 65,536 four-variable functions passed.",
);
const { resonance, power } = require("node:vm").runInNewContext(
  src + ";({resonance,power})",
);
for (const [r, l, c] of [
  [100, 0.01, 1e-7],
  [20, 1, 1e-6],
  [1000, 0.001, 1e-5],
]) {
  const peak = resonance(r, l, c);
  close((peak.low * peak.high) / peak.f0 ** 2, 1);
  close(peak.high - peak.low, peak.bw);
  close(peak.gain, 1);
  close(peak.impedance, r);
  close(peak.q, Math.sqrt(l / c) / r);
  for (const point of [-1, 1]) {
    const a = resonance(r, l, c, point);
    close(a.gain, Math.SQRT1_2);
    close(a.phase, 45 * point);
    const w = 2 * Math.PI * a.f;
    close(w * l - 1 / (w * c), point * r);
  }
}
for (const known of [
  { V: 5, I: 0.02, R: 250, P: 0.1 },
  { V: 24, I: 3, R: 8, P: 72 },
]) {
  for (const pair of ["VI", "VR", "VP", "IR", "IP", "RP"]) {
    const solution = power(pair, known[pair[0]], known[pair[1]]);
    for (const key of Object.keys(known)) close(solution[key], known[key]);
  }
}
console.log("RLC and all six DC input pairs passed.");
const { runLab, fftAmplitude } = require("node:vm").runInNewContext(
  src + ";({runLab,fftAmplitude})",
);
const sample = runLab(`Fs=1024;
t=(0:1023)/Fs;
x=sin(2*pi*50*t)+0.4*cos(2*pi*120*t);
spectrum(x,Fs)`).figures[0];
close(sample.x[50], 50);
close(sample.y[50], 1);
close(sample.y[120], 0.4);
close(fftAmplitude([1, 1, 1, 1], 10).y[0], 1);
close(fftAmplitude([1, -1, 1, -1], 10).y[2], 1);
const result = runLab(`A=[6 -2; -2 4]
V=[10;0]
I=A \\ V
check=A*I
t=linspace(0,1,5);
a=t.*t;
b=mean(a)
c=-2^2
D=A'`).env;
close(result.get("I")[0][0], 2);
close(result.get("I")[1][0], 1);
close(result.get("check")[0][0], 10);
close(result.get("b")[0][0], 0.375);
close(result.get("c")[0][0], -4);
for (const invalid of [
  "a=1/0",
  "x=0:0:4",
  "spectrum([1 2 3],4)",
  "A=[1 2;3]",
  "solve([1 2;2 4],[1;2])",
  "plot([1 2],[1 2 3])",
  "0:5000",
  "window.alert(1)",
  "constructor(1)",
  "sqrt(-1)",
])
  assert.throws(() => runLab(invalid), /Line 1/);
console.log("Numerical workspace tests passed");
const { dcSolve, simulateBlocks } = require("node:vm").runInNewContext(
  src + ";({dcSolve,simulateBlocks})",
);
const sampleNet = "V1 in 0 5\nR1 in out 1k\nR2 out 0 2k";
close(dcSolve(sampleNet).volts.get("OUT"), 10 / 3);
const network = dcSolve(sampleNet + "\nR3 out 0 2k");
close(network.volts.get("OUT"), 2.5);
close(
  network.parts.reduce((s, p) => s + p.watts, 0),
  0,
);
close(dcSolve("I1 0 a 2m\nR1 a 0 1k").volts.get("A"), 2);
assert.throws(() => dcSolve("V1 a 0 5\nV2 a 0 6"));
assert.throws(() => dcSolve("R1 a b 1"));
const waves = simulateBlocks(
  [
    { type: "Sine", v: 1 },
    { type: "Gain", a: 0, v: 2 },
    { type: "Delay", a: 1, v: 1 },
    { type: "Low-pass", a: 0, v: 1 },
  ],
  8,
  8,
).signals;
close(waves[1][2], 2);
close(waves[2][3], 2);
close(waves[3][1], Math.SQRT1_2 * (1 - Math.exp(-Math.PI / 4)));
console.log("DC and block tests passed");
const { buildNetwork } = require("node:vm").runInNewContext(
  src + ";({buildNetwork})",
);
const drawing = {
  parts: [
    { id: "V1", value: 5 },
    { id: "R1", value: 1000 },
    { id: "R2", value: 1000 },
  ],
  ground: "V1b",
  wires: [
    { a: "V1a", b: "R1a" },
    { a: "R1b", b: "R2a" },
    { a: "R2b", b: "V1b" },
  ],
};
close(buildNetwork(drawing).parts[1].current, 0.0025);
assert.throws(() => buildNetwork({ ...drawing, ground: "" }), /Ground/);
assert.throws(
  () => buildNetwork({ ...drawing, wires: drawing.wires.slice(0, 2) }),
  /open/,
);
assert.throws(
  () =>
    buildNetwork({
      ...drawing,
      wires: drawing.wires.concat({ a: "R1a", b: "R1b" }),
    }),
  /bypassed/,
);
drawing.parts.push({ id: "R3", value: 1000 });
drawing.wires.push({ a: "R3a", b: "R2a" }, { a: "R3b", b: "R2b" });
close(buildNetwork(drawing).parts[2].drop, 5 / 3);
console.log("Schematic connectivity and branch tests passed");
function series7(type, steps) {
  const parts = [
    { id: "V1", value: 5 },
    { id: "R1", value: type === "rc" ? 1000 : 10 },
  ];
  if (type !== "rc") parts.push({ id: "L1", value: 0.01 });
  if (type !== "rl") parts.push({ id: "C1", value: 1e-6 });
  const wires = parts.map((p, i) => ({
    a: i ? p.id + "b" : "V1a",
    b: i === parts.length - 1 ? "V1b" : parts[i + 1].id + "a",
  }));
  return buildNetwork({
    parts,
    wires,
    ground: "V1b",
    ms: type === "rlc" ? 3 : 5,
    steps,
  });
}
for (const type of ["rc", "rl", "rlc"]) {
  const ref =
    type === "rlc"
      ? 5 * (1 + Math.exp((-Math.PI * 500) / Math.sqrt(1e8 - 500 ** 2)))
      : (type === "rl" ? 0.5 : 5) * (1 - Math.exp(-1));
  const errors = [1000, 4000].map((n) => {
    const solution = series7(type, n),
      p = solution.parts.at(-1);
    const measured =
      type === "rlc"
        ? Math.max(...p.voltage)
        : type === "rc"
          ? p.voltage[n / 5 - 1]
          : p.amps[n / 5 - 1];
    console.log(type, n, measured, "expected", ref);
    return Math.abs(ref - measured) / ref;
  });
  assert.ok(
    errors[1] < errors[0] && errors[1] < (type === "rlc" ? 0.01 : 0.001),
  );
}
const { drive8 } = require("node:vm").runInNewContext(src + ";({drive8})");
for (const wave of ["sine", "square", "triangle"]) {
  const gen = { wave, v: 2, hz: 1, offset: 1 };
  close(drive8(gen, wave === "triangle" ? 0.5 : 0.25), 3);
  close(drive8(gen, wave === "triangle" ? 0 : 0.75), -1);
}
function branch8(type, value, control = 0) {
  const parts = [
    { id: "V1", value: 5 },
    { id: "R1", value: 330 },
    { id: type + "1", value },
  ];
  const wires = [
    { a: "V1a", b: "R1a" },
    { a: "R1b", b: type + "1a" },
    { a: type + "1b", b: "V1b" },
  ];
  if ("QM".includes(type)) {
    parts.push({ id: "V2", value: control });
    wires.push({ a: "V2a", b: type + "1c" }, { a: "V2b", b: "V1b" });
  }
  const sol = buildNetwork({ parts, wires, ground: "V1b" });
  close(
    sol.parts.reduce((s, p) => s + p.watts, 0),
    0,
  );
  return sol.parts[2].current;
}
close(branch8("D", 0.7), 4.3 / 335);
close(branch8("E", 1.9), 3.1 / 350);
close(branch8("M", 2, 5), 5 / 335);
close(branch8("Q", 100, 0.705), 0.005);
close(branch8("Q", 100, 0.72), 5 / 340);
close(branch8("M", 2, 1), 0);
close(branch8("Q", 100, 0), 0);
console.log("Generator, nonlinear device and power balance tests passed.");
const { breadNetwork } = require("node:vm").runInNewContext(
  src + ";({breadNetwork})",
);
const bench = [
  { kind: "V", a: 0, b: 70, v: 5 },
  { kind: "R", a: 3, b: 33, v: 1000 },
  { kind: "W", a: 34, b: 35, v: 0 },
  { kind: "R", a: 38, b: 78, v: 1000 },
  { kind: "W", a: 74, b: 75, v: 0 },
];
const wired = breadNetwork(bench);
close(wired.volts.get(wired.node(35)), 2.5);
const split = breadNetwork(bench.filter((p) => p.a !== 34));
close(split.volts.get(split.node(33)), 5);
close(split.volts.get(split.node(35)), 0);
assert.throws(
  () => breadNetwork(bench.concat({ kind: "W", a: 0, b: 4 })),
  /empty hole/,
);
console.log("Breadboard isolation and jumper checks passed");
{
  const extra = require("node:fs")
    .readFileSync("studio.js", "utf8")
    .split("// Studio interface")[0];
  const { transfer10, op10, spectrum10, logic10, read10, breadNetwork } =
    require("node:vm").runInNewContext(
      src +
        "\n" +
        extra +
        ";({transfer10,op10,spectrum10,logic10,read10,breadNetwork})",
    );
  const board = {
    parts: ["V1", "R1", "C1"].map((id, i) => ({
      id,
      x: 100,
      y: 100,
      r: 0,
      value: [5, 1000, 1e-6][i],
    })),
    wires: [
      ["V1a", "R1a"],
      ["R1b", "C1a"],
      ["C1b", "V1b"],
    ].map(([a, b]) => ({ a, b, via: [] })),
    ground: "V1b",
  };
  const f = 1 / (0.002 * Math.PI);
  for (const id of ["C1", "R1"]) {
    const z = transfer10(board, id)(f);
    close(z.db, -3.01029995664);
    close(z.phase, id === "C1" ? -45 : 45);
  }
  const project = { version: 1, name: "AC", board, bread: [] };
  assert.equal(read10(project).board.parts.length, 3);
  assert.throws(() =>
    read10({ ...project, bread: [{ kind: "<svg>", a: 1, b: 2, v: 5 }] }),
  );
  assert.throws(() =>
    read10({ ...project, board: { ...board, ground: "bad" } }),
  );
  for (let mode = 0; mode < 4; mode++) {
    const z = op10(mode, 1000, 10000, 1e-6, f);
    close(z.gain, [10, 11, 1, 1][mode]);
    close(z.phase, [180, 0, 90, -90][mode]);
  }
  for (const hann of [0, 1]) {
    const spec = spectrum10(
      Array.from({ length: 1000 }, (_, i) => 2 * Math.sin((Math.PI * i) / 4)),
      8000,
      hann,
    );
    close(spec.y[128], 2);
    close(spec.x[128], 1000);
  }
  const blocks = [
    { type: 7, a: "A", q: 0 },
    { type: 7, a: "G1", q: 0 },
    { type: 8, a: "A", q: 15 },
  ];
  assert.equal(logic10({ A: 1 }, blocks, true).next.join(","), "1,0,0");
  const mix = [
    { kind: "V", v: 5, a: 0, b: 70 },
    { kind: "R", v: 1000, a: 1, b: 10 },
    { kind: "C", v: 1, a: 11, b: 71 },
  ];
  close(Math.round(breadNetwork(mix).parts[2].drop * 1000), 4966);
  mix[2].kind = "E";
  mix[2].v = 1.9;
  close(breadNetwork(mix).parts[2].current, 3.1 / 1020);
  mix[2].kind = "D";
  mix[2].v = 0.7;
  close(breadNetwork(mix).parts[2].current, 4.3 / 1005);
  mix.push({ kind: "S", a: 12, b: 20, v: 1 });
  assert.equal(breadNetwork(mix).node(20), breadNetwork(mix).node(10));
  console.log(
    "Studio AC, op-amp, FFT, logic, project and breadboard checks passed.",
  );
}
{
  const extra = require("node:fs")
    .readFileSync("studio.js", "utf8")
    .split("// Studio interface")[0];
  const { amp11, wave11, edges11, change11 } =
    require("node:vm").runInNewContext(
      src + "\n" + extra + ";({amp11,wave11,edges11,change11})",
    );
  for (const mode of [0, 1]) {
    const a = amp11(mode, 10000, 100000, 1e6);
    close(a.pole, 1e6 / 11);
    const p = a.response(a.pole);
    close(p.gain, (10 + mode) / Math.sqrt(2));
    close(p.phase, mode ? -45 : 135);
    const w = wave11(p, 1, 5);
    assert.ok(w.clipped);
    close(Math.min(...w.rows.map((r) => r[3])), -5);
    close(Math.max(...w.rows.map((r) => r[3])), 5);
    assert.ok(!wave11(p, 0.1, 5).clipped);
    const samples = [0, 1e4, 1e5, 1e6].map((f) => ({ f, ...a.response(f) }));
    assert.ok(Math.abs(edges11(samples, a.response)[0] - a.pole) < 0.01);
  }
  const a = { parts: [{ id: "C1", value: 1e-6 }] };
  close(change11(a, "C1", 2e-6).parts[0].value, 2e-6);
  close(a.parts[0].value, 1e-6);
  console.log(
    "Amplifier pole, phase, clipping, half-power and component comparison checks passed.",
  );
}
{
  const code = require("node:fs").readFileSync("vlsi.js", "utf8");
  const { mos12, vtc12, power12, carriers12, npn12, model12 } =
    require("node:vm").runInNewContext(
      code + "\n;({mos12,vtc12,power12,carriers12,npn12,model12})",
    );
  const p = {
    wn: 1,
    wp: 2.25,
    l: 0.18,
    ox: 4,
    vn: 0.45,
    vp: 0.45,
    temp: 300,
    vdd: 1.8,
    process: 0,
  };
  const n = mos12(p, 1.2, 1.8);
  close(
    n.id,
    ((((0.045 * 3.9 * 8.8541878128e-12) / 4e-9 / 0.18) * 0.75 ** 2) / 2) *
      1.072,
  );
  assert.equal(mos12(p, 0.4, 1).id, 0);
  assert.equal(mos12(p, 1.2, 0.1).region, "Linear");
  close(n.id, mos12(p, 1.2, 1.8, true).id);
  assert.ok(
    mos12(p, 1.2, 1.8, false, 1).id > n.id &&
      n.id > mos12(p, 1.2, 1.8, false, 2).id,
  );
  const inverter = vtc12(p);
  close(inverter.vm, 0.9);
  close(inverter.nml, inverter.nmh);
  assert.ok(inverter.nmh > 0 && inverter.nmh < 0.9);
  assert.ok(vtc12({ ...p, wp: 4 }).vm > 0.9);
  assert.throws(() => vtc12({ ...p, vdd: 0.75 }));
  for (const T of [250, 300, 450])
    for (const d of [-1e15, 0, 1e15]) {
      const r = carriers12(T, d);
      close((r.n * r.p) / r.ni ** 2, 1);
      close((r.n - r.p - d) / 1e15, 0);
    }
  close(carriers12(300, 0).ni, 1e10);
  const pow = power12({ cap: 50, activity: 0.2, vdd: 1.8, leak: 10 }, 100);
  close(pow.dyn * 1e6, 3.24);
  close(pow.stat * 1e9, 18);
  const bjt = npn12({ is: 1, beta: 100, early: 100 }, 0.65, 5);
  close(bjt.ic / bjt.ib, 105);
  console.log(
    "VLSI device, corner, noise margin, carrier and power checks passed.",
  );
}
{
  const sigsrc = require("node:fs").readFileSync("signals.js", "utf8");
  const { run, defaults, filterKernel, link } =
    require("node:vm").runInNewContext(
      sigsrc + ";({run,defaults,filterKernel,link})",
    );
  const demo = (k, p = {}) => run(k, { ...defaults(k), ...p });
  for (const k of ["sample", "analog", "digital", "channel", "fft", "fir"]) {
    const { plots } = demo(k);
    for (const s of plots)
      for (const a of s.ys) {
        assert.equal(a.length, s.x.length);
        assert.ok(a.every(Number.isFinite));
      }
  }
  for (const [i, v] of demo("sample").plots[1].ys[0].entries())
    close(v, Math.cos((2 * Math.PI * 300 * i) / 1200));
  const am = demo("analog").plots[1].ys[0];
  close(am[60], 1);
  close(am[56], 0.375);
  close(am[64], 0.375);
  const fm = demo("analog", { kind: 1 }).plots[0].ys[0];
  assert.ok(fm.every((v) => Math.abs(v) <= 1));
  assert.throws(() => demo("digital", { bits: "21" }));
  const bpsk = demo("digital", { key: 2, bits: "10" }).plots[1].ys[0];
  close(bpsk[0], 1);
  close(bpsk[80], -1);
  for (const q of [0, 1]) {
    const r = link(0, 7, q);
    assert.ok(Math.abs(r.ber - 0.07865) < 0.01);
    assert.equal(r.bad, link(0, 7, q).bad);
    assert.ok(link(6, 7, q).ber < r.ber);
  }
  for (const window of [0, 1]) {
    const bins = demo("fft", { window }).plots[1].ys[0];
    close(bins[32], 1);
    close(bins[192], 0.6);
  }
  const kernel = filterKernel(700, 8192, 31);
  close(
    kernel.reduce((a, b) => a + b),
    1,
  );
  kernel.forEach((x, i) => close(x, kernel[30 - i]));
  assert.ok(demo("fir").plots[1].ys[0][192] < 0.001);
  console.log(
    "Signal lab sample, modulation, BER, spectrum and filter checks passed.",
  );
}
