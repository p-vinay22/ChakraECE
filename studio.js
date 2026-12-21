"use strict";
// Linear AC analysis. Real and imaginary blocks share the same node order.
function transfer10(circuit, probe) {
  const parts = circuit.parts,
    src = parts.filter((p) => /^[VF]/.test(p.id));
  if (src.length !== 1 || parts.some((p) => !/^[VFRCL]/.test(p.id)))
    throw Error(
      "Use one voltage source and only R, L and C parts. Try Draw → RC charge.",
    );
  const { nodes } = buildNetwork(circuit, true),
    names = [...new Set(nodes.values())].filter((n) => n !== "0"),
    n = names.length + 1;
  const pin = (id, end) => names.indexOf(nodes.get(id + end));
  return (f) => {
    const a = Array.from({ length: 2 * n }, () => Array(2 * n).fill(0)),
      b = a.map(() => [0]);
    b[n - 1][0] = 1;
    function add(i, j, g, h = 0) {
      if (i < 0 || j < 0) return;
      a[i][j] += g;
      a[i + n][j + n] += g;
      a[i + n][j] += h;
      a[i][j + n] -= h;
    }
    for (const p of parts) {
      const i = pin(p.id, "a"),
        j = pin(p.id, "b"),
        w = 2 * Math.PI * f;
      if (p === src[0]) {
        add(i, n - 1, 1);
        add(j, n - 1, -1);
        add(n - 1, i, 1);
        add(n - 1, j, -1);
        continue;
      }
      const g = p.id.startsWith("R") ? 1 / p.value : 0,
        h = p.id.startsWith("C")
          ? w * p.value
          : p.id.startsWith("L")
            ? -1 / (w * p.value)
            : 0;
      for (const [u, v] of [
        [i, j],
        [j, i],
      ]) {
        add(u, u, g, h);
        add(u, v, -g, -h);
      }
    }
    const x = solveSystem(a, b).flat();
    const diff = (k) =>
      ["a", "b"]
        .map((e) => pin(probe, e))
        .reduce((sum, i, j) => sum + (i < 0 ? 0 : x[i + k]) * (j ? -1 : 1), 0);
    return polar10(diff(0), diff(n));
  };
}
function polar10(re, im) {
  const gain = Math.hypot(re, im);
  if (!Number.isFinite(gain) || !gain)
    throw Error("Zero or invalid gain. Check the probe and component values.");
  return {
    gain,
    db: 20 * Math.log10(gain),
    phase: (Math.atan2(im, re) * 180) / Math.PI,
  };
}
function op10(mode, r, rf, c, f) {
  const z = 2 * Math.PI * f * r * c;
  return [
    () => polar10(-rf / r, 0),
    () => polar10(1 + rf / r, 0),
    () => polar10(0, 1 / z),
    () => polar10(0, -z),
  ][mode]();
}
function spectrum10(samples, fs, hann) {
  const n = samples.length,
    N = 2 ** Math.ceil(Math.log2(n)),
    w = samples.map((_, i) =>
      hann ? 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n) : 1,
    );
  const y = Array(N).fill(0);
  samples.forEach((v, i) => (y[i] = v * w[i]));
  const bins = fftAmplitude(y, fs),
    scale = N / w.reduce((a, b) => a + b);
  bins.y = bins.y.map((v) => v * scale);
  return bins;
}
const kinds10 = [
  "AND",
  "OR",
  "XOR",
  "NOT",
  "NAND",
  "NOR",
  "XNOR",
  "D flip-flop",
  "Counter",
];
function logic10(inputs, gates, tick = false) {
  const signals = { ...inputs },
    next = [];
  for (const [i, g] of gates.entries()) {
    const a = signals[g.a],
      b = signals[g.b],
      q = g.q;
    const value = [
      a & b,
      a | b,
      a ^ b,
      1 - a,
      1 - (a & b),
      1 - (a | b),
      1 - (a ^ b),
      q,
      q & 1,
    ][g.type];
    signals["G" + (i + 1)] = value;
    next.push(tick ? (g.type === 7 ? a : g.type === 8 ? (q + a) % 16 : 0) : q);
  }
  return { signals, next };
}
// Rebuild shared data from whitelisted primitives before handing it to SVG rendering.
function validLogic10(data) {
  if (!data) return null;
  const { inputs, gates, ticks } = data;
  if (
    ![0, 1].includes(inputs.A) ||
    ![0, 1].includes(inputs.B) ||
    !Number.isSafeInteger(ticks) ||
    ticks < 0 ||
    !Array.isArray(gates) ||
    gates.length > 8
  )
    throw Error("Invalid digital project");
  const keys = ["A", "B"];
  return {
    inputs: { A: inputs.A, B: inputs.B },
    ticks,
    gates: gates.map(({ a, b, type, q }, i) => {
      if (
        !keys.includes(a) ||
        !keys.includes(b) ||
        !Number.isInteger(type) ||
        type < 0 ||
        type > 8 ||
        !Number.isInteger(q) ||
        q < 0 ||
        q > (type === 8 ? 15 : 1)
      )
        throw Error("Invalid logic block");
      keys.push("G" + (i + 1));
      return { a, b, type, q };
    }),
  };
}
function read10(data) {
  function check(ok) {
    if (!ok) throw Error("Invalid or unsupported ChakraECE project.");
  }
  const number = Number.isFinite,
    arr = (v, n) => {
      check(Array.isArray(v) && v.length <= n);
      return v;
    };
  check(
    data.version === 1 &&
      typeof data.name === "string" &&
      data.name.length <= 60,
  );
  const { parts, wires, ground, steps = 1000, ms = 5 } = data.board,
    pins = new Set();
  const ps = arr(parts, 12).map(({ id, x, y, r, value, hz, wave, offset }) => {
    check(
      typeof id === "string" &&
        /^[VIFRCLDEQM][1-9]\d?$/.test(id) &&
        !pins.has(id + "a") &&
        [x, y, r, value].every(number) &&
        x >= 0 &&
        x <= 360 &&
        y >= 0 &&
        y <= 400 &&
        [0, 1, 2, 3].includes(r) &&
        ("VI".includes(id[0]) || value > 0),
    );
    for (const e of /^[QM]/.test(id) ? "abc" : "ab") pins.add(id + e);
    const p = { id, x, y, r, value };
    if (id[0] === "F") {
      check(
        ["sine", "square", "triangle"].includes(wave) &&
          number(hz) &&
          hz > 0 &&
          number(offset),
      );
      Object.assign(p, { hz, wave, offset });
    }
    return p;
  });
  check(
    (ground === "" || pins.has(ground)) &&
      [1000, 4000].includes(steps) &&
      number(ms) &&
      ms >= 1e-6 &&
      ms <= 1e6,
  );
  const ws = arr(wires, 120).map(({ a, b, via }) => {
    check(pins.has(a) && pins.has(b));
    return {
      a,
      b,
      via: arr(via, 128).map(([x, y]) => {
        check(number(x) && number(y));
        return [x, y];
      }),
    };
  });
  const holes = new Set();
  const layout = arr(data.bread, 40).map(({ kind, a, b, v }) => {
    check(
      ["R", "C", "D", "E", "S", "W", "V"].includes(kind) &&
        number(v) &&
        ("SWV".includes(kind) || v > 0) &&
        (kind !== "S" || [0, 1].includes(v)),
    );
    for (const h of [a, b]) {
      check(Number.isInteger(h) && h >= 0 && h < 80 && !holes.has(h));
      holes.add(h);
    }
    return { kind, a, b, v };
  });
  return {
    name: data.name,
    board: { parts: ps, wires: ws, ground, steps, ms },
    bread: layout,
    view: !!data.view,
    logic: validLogic10(data.logic),
  };
}
// Dominant-pole closed-loop response. Both resistive amplifiers have
// noise gain 1 + Rf/R, even when the signed signal gain is -Rf/R.
function amp11(mode, r, rf, gbw) {
  if (mode !== 0 && mode !== 1) throw Error("Select a resistive amplifier.");
  const pole = gbw / (1 + rf / r),
    dc = mode === 0 ? -rf / r : 1 + rf / r;
  return {
    pole,
    response: (f) => {
      const x = f / pole,
        a = dc / (1 + x * x);
      return polar10(a, -x * a);
    },
  };
}
function wave11(response, vin, limit) {
  const amplitude = response.gain * vin,
    phase = (response.phase * Math.PI) / 180;
  const rows = Array.from({ length: 401 }, (_, i) => {
    const t = i / 200,
      linear = amplitude * Math.sin(2 * Math.PI * t + phase);
    return [
      t,
      vin * Math.sin(2 * Math.PI * t),
      linear,
      Math.min(limit, Math.max(-limit, linear)),
    ];
  });
  return {
    rows,
    clipped: amplitude > limit,
    peak: Math.min(limit, amplitude),
    threshold: limit / response.gain,
  };
}
function change11(board, id, value) {
  return {
    ...board,
    parts: board.parts.map((p) => (p.id === id ? { ...p, value } : p)),
  };
}
// Find half-power crossings relative to the maximum sampled gain inside this sweep.
function edges11(data, calc) {
  const target = Math.max(...data.map((p) => p.db)) - 10 * Math.log10(2),
    edges = [];
  for (let i = 1; i < data.length; i++) {
    let a = data[i - 1],
      b = data[i];
    if (a.db >= target === b.db >= target) continue;
    for (let k = 0; k < 24; k++) {
      const f = Math.sqrt(a.f * b.f),
        m = { f, ...calc(f) };
      if (m.db >= target === a.db >= target) a = m;
      else b = m;
    }
    edges.push(Math.sqrt(a.f * b.f));
  }
  return edges;
}

// Studio interface
(() => {
  const panel = $("#studio"),
    tabs = ["Draw", "AC sweep", "Op-amp", "FFT", "Digital", "Lab guide"];
  const pair = (a, b) => '<div class="pair10">' + a + b + "</div>";
  const field = (label, id, value) =>
    "<label>" +
    label +
    '<input id="' +
    id +
    '" type="number" step="any" value="' +
    value +
    '"></label>';
  const menu = (label, id, list) =>
    "<label>" +
    label +
    '<select id="' +
    id +
    '">' +
    list
      .map((x, i) => '<option value="' + i + '">' + x + "</option>")
      .join("") +
    "</select></label>";
  const card = (title, body) =>
    "<article><h2>" + title + "</h2>" + body + "</article>";
  const num = (id) => {
    const v = $("#" + id).valueAsNumber;
    if (!(v >= 1e-12 && v <= 1e12))
      throw Error("Enter a positive number between 10⁻¹² and 10¹².");
    return v;
  };
  const svg = (h, body) =>
    '<svg viewBox="0 0 320 ' +
    h +
    '" font-family="monospace" font-size="12" fill="#d3e5f6">' +
    body +
    "</svg>";
  const label = (x, y, s, align = "start") =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    align +
    '">' +
    s +
    "</text>";
  function plot(values, unit, left, right, color = "#60efc1", comparison) {
    const combined = comparison ? values.concat(comparison) : values;
    let lo = Math.min(...combined),
      hi = Math.max(...combined);
    if (hi - lo < 1e-8) {
      hi += 1;
      lo -= 1;
    }
    const y = (v) => 18 + (110 * (hi - v)) / (hi - lo);
    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const x = 56 + 63 * i,
        v = hi - ((hi - lo) * i) / 4;
      grid +=
        '<path stroke="#203954" d="M56 ' +
        y(v) +
        "H308 M" +
        x +
        ' 18V128"/>' +
        label(51, y(v) + 4, Number(v.toPrecision(3)), "end");
    }
    return svg(
      155,
      grid +
        label(4, 11, unit) +
        label(56, 147, left) +
        label(308, 147, right, "end") +
        '<polyline stroke="' +
        color +
        '" fill="none" stroke-width="2" points="' +
        values
          .map(
            (v, i) =>
              (56 + (252 * i) / (values.length - 1)).toFixed(2) +
              "," +
              y(v).toFixed(2),
          )
          .join(" ") +
        '"/>' +
        (comparison
          ? '<polyline stroke="#ffb768" fill="none" stroke-width="1.7" stroke-dasharray="5 4" points="' +
            comparison
              .map(
                (v, i) =>
                  (56 + (252 * i) / (comparison.length - 1)).toFixed(2) +
                  "," +
                  y(v).toFixed(2),
              )
              .join(" ") +
            '"/>'
          : "") +
        '<path class="cursor10" stroke="#ffcf71" stroke-dasharray="4 3" d="M0 14V130"/>',
    );
  }
  function inspect(n, fn, start) {
    const range = $("#cursor10");
    range.max = n - 1;
    range.value = start;
    range.oninput = () => {
      const i = +range.value;
      panel
        .querySelectorAll("article:not(#wave11 article) .cursor10")
        .forEach((p) =>
          p.setAttribute(
            "transform",
            "translate(" + (56 + (i * 252) / (n - 1)) + " 0)",
          ),
        );
      $("#reading10").textContent = fn(i);
    };
    range.oninput();
  }
  function instrument(title, controls, run) {
    panel.innerHTML =
      card(
        title,
        controls + '<button class="active10" id="run10">Run analysis</button>',
      ) + '<div id="result10"></div>';
    const update = () => {
      const out = $("#result10");
      try {
        out.className = "";
        run(out);
      } catch (e) {
        out.textContent = e.message;
        out.className = "error10";
      }
    };
    $("#run10").onclick = update;
    panel.querySelector("article").onchange = update;
    update();
  }
  const cursor =
    '<output id="reading10"></output><input type="range" min="0" id="cursor10" aria-label="Measurement cursor">';
  function ac(op) {
    const passives = board.parts.filter((p) => /^[RLC]/.test(p.id)),
      ids = passives.map((p) => p.id);
    const controls = op
      ? menu("Circuit", "amp10", [
          "Inverting",
          "Non-inverting",
          "Integrator",
          "Differentiator",
        ]) +
        pair(field("R · kΩ", "r10", 10), field("Feedback · kΩ", "rf10", 100)) +
        pair(
          field("C · nF", "c10", 10),
          field("Input peak · V", "vin10", 0.1),
        ) +
        menu("Amplifier model", "model11", [
          "Ideal",
          "Limited bandwidth & output",
        ]) +
        '<div id="limits11" hidden>' +
        pair(
          field("Gain bandwidth · MHz", "gb11", 1),
          field("Output limit · ±V", "rail11", 5),
        ) +
        '<small>One dominant pole. Bode plots show the linear response. The waveform applies a hard output limit. Slew rate and loading are omitted.</small></div><small id="note11">R sets the ground leg in non-inverting mode. Integrator and differentiator use the ideal model only.</small>'
      : menu("Voltage across part · a to b", "part10", ids) +
        menu("Compare a component change", "vary11", [
          "Original only",
          ...passives.map(
            (p) =>
              p.id + " · " + eng(p.value, { R: "Ω", L: "H", C: "F" }[p.id[0]]),
          ),
        ]) +
        '<div id="edit11" hidden></div><small>Uses a 1 V AC source. Comparisons leave your Draw schematic unchanged.</small>';
    let exactF = op ? 1000 : 159.155,
      position = 100,
      lastPart;
    instrument(
      op ? "Op-amp response" : "Bode plot",
      controls +
        pair(
          field("Start · Hz", "lo10", op ? 10 : 0.1),
          field("Stop · Hz", "hi10", 100000),
        ),
      (out) => {
        const mode = op ? +$("#amp10").value : 0;
        let base,
          other,
          pole,
          caption = "",
          limit,
          changed;
        if (op) {
          $("#rf10").disabled = mode >= 2;
          $("#c10").disabled = mode < 2;
          $("#model11").disabled = mode >= 2;
          if (mode >= 2) $("#model11").value = "0";
          const practical = $("#model11").value === "1";
          $("#limits11").hidden = !practical;
          const r = num("r10") * 1000,
            rf = mode < 2 ? num("rf10") * 1000 : 1,
            c = mode >= 2 ? num("c10") * 1e-9 : 1;
          base = (f) => op10(mode, r, rf, c, f);
          if (practical) {
            const amp = amp11(mode, r, rf, num("gb11") * 1e6);
            pole = amp.pole;
            other = amp.response;
            limit = num("rail11");
            caption = "Limited · " + eng(pole, "Hz") + " bandwidth";
          }
        } else {
          const part = passives[+$("#vary11").value - 1];
          $("#edit11").hidden = !part;
          if (part && lastPart !== part) {
            const [factor, unit] = {
              C: [1e6, "µF"],
              R: [1, "Ω"],
              L: [1000, "mH"],
            }[part.id[0]];
            $("#edit11").innerHTML = field(
              "Trial " + part.id + " · " + unit,
              "trial11",
              +(part.value * factor * 2).toPrecision(10),
            );
            $("#trial11").dataset.factor = factor;
          }
          lastPart = part;
          const id = ids[+$("#part10").value];
          base = transfer10(board, id);
          if (part) {
            changed = num("trial11") / Number($("#trial11").dataset.factor);
            other = transfer10(change11(board, part.id, changed), id);
            caption =
              part.id +
              " · " +
              eng(changed, { R: "Ω", L: "H", C: "F" }[part.id[0]]);
          }
        }
        const l = num("lo10"),
          h = num("hi10"),
          peak = op ? num("vin10") : 1;
        if (h <= l) throw Error("Stop frequency must exceed start.");
        const sweep = (fn) =>
          Array.from({ length: 201 }, (_, i) => {
            const f = l * (h / l) ** (i / 200);
            return { f, ...fn(f) };
          });
        const data = sweep(base),
          trial = other ? sweep(other) : null;
        const chart = (key, u) =>
          plot(
            data.map((p) => p[key]),
            u,
            eng(l, "Hz"),
            eng(h, "Hz"),
            "#60efc1",
            trial?.map((p) => p[key]),
          );
        const first = op ? "Ideal" : "Original";
        const limits = (samples, fn) =>
          edges11(samples, fn)
            .map((f) => eng(f, "Hz"))
            .join(", ") || "None in range";
        const crossings = op
          ? ""
          : '<details id="edges11" open><summary>Half-power frequencies</summary><p>Original · ' +
            limits(data, base) +
            (other ? "<br>Trial · " + limits(trial, other) : "") +
            "</p><small>3.01 dB below each curve’s highest sampled gain. Widen the sweep to include the passband. Narrow peaks may fall between samples.</small></details>";
        const legend =
          '<div class="legend11"><span>● ' +
          first +
          "</span>" +
          (other ? "<span>● " + caption + "</span>" : "") +
          "</div>";
        out.innerHTML =
          (limit ? '<div id="wave11"></div>' : "") +
          card(
            "Gain & phase",
            legend +
              "<small>201 points · log frequency · wrapped phase</small>" +
              chart("db", "dB") +
              chart("phase", "°") +
              cursor +
              crossings +
              '<button id="csv10">Save Bode CSV</button>',
          );
        const reading = (p) =>
          fmt(p.db) +
          " dB · " +
          fmt(p.phase) +
          "° · " +
          eng(peak * p.gain, "V") +
          " peak";
        inspect(
          201,
          (i) => {
            position = i;
            return (
              eng(data[i].f, "Hz") +
              " · " +
              reading(data[i]) +
              (other
                ? "\n" + (op ? "Limited" : "Trial") + " · " + reading(trial[i])
                : "")
            );
          },
          position,
        );
        const box = document.createElement("div");
        box.innerHTML =
          field(
            limit ? "Sine frequency · Hz" : "Check exact frequency · Hz",
            "exact10",
            exactF,
          ) + '<output id="exactout"></output>';
        if (limit)
          $("#wave11").innerHTML = card(
            "Output waveform",
            '<div id="osc11"></div>',
          );
        if (limit) $("#osc11").before(box);
        else out.querySelector("article").append(box);
        $("#exact10").oninput = () => {
          try {
            exactF = num("exact10");
            const q = other?.(exactF);
            $("#exactout").textContent =
              first +
              " · " +
              reading(base(exactF)) +
              (q
                ? "\n" + (op ? "Before clipping" : "Trial") + " · " + reading(q)
                : "");
            if (limit) {
              const w = wave11(q, peak, limit);
              $("#osc11").innerHTML =
                '<div class="legend11"><span>● Output</span><span>● Linear prediction</span></div>' +
                plot(
                  w.rows.map((r) => r[3]),
                  "V",
                  "0 s",
                  eng(2 / exactF, "s"),
                  "#60efc1",
                  w.rows.map((r) => r[2]),
                ) +
                '<output id="clip11" class="' +
                (w.clipped ? "error10" : "") +
                '">' +
                (w.clipped ? "Clipping" : "Within limits") +
                " · " +
                eng(w.peak, "V") +
                " peak</output><small>Clipping begins above " +
                eng(w.threshold, "V") +
                " input peak at this frequency.</small><br><button id='wavecsv11'>Save waveform CSV</button>";
              const f = exactF;
              $("#wavecsv11").onclick = () =>
                downloadLab(
                  "waveform.csv",
                  "time_s,input_V,linear_V,output_V\n" +
                    w.rows
                      .map(([t, ...rest]) => [t / f, ...rest].join(","))
                      .join("\n"),
                );
            }
          } catch (e) {
            $("#exactout").textContent = e.message;
            if (limit) $("#osc11").replaceChildren();
          }
        };
        $("#exact10").oninput();
        $("#csv10").onclick = () =>
          downloadLab(
            "bode.csv",
            "Hz,gain,dB,phase_deg" +
              (other
                ? ",comparison_gain,comparison_dB,comparison_phase_deg"
                : "") +
              "\n" +
              data
                .map((p, i) =>
                  [
                    p.f,
                    p.gain,
                    p.db,
                    p.phase,
                    ...(other
                      ? [trial[i].gain, trial[i].db, trial[i].phase]
                      : []),
                  ].join(","),
                )
                .join("\n"),
          );
      },
    );
  }
  function fft() {
    const parts = answer?.time ? answer.parts : [];
    if (!parts.length) {
      panel.innerHTML = card(
        "Spectrum",
        "Open a transient circuit in Draw. Try Rectify, then choose F1 or D1 here.",
      );
      return;
    }
    instrument(
      "Spectrum",
      pair(
        menu(
          "Probe",
          "fftpart",
          parts.map((p) => p.id),
        ),
        menu("Quantity", "fftq", ["Voltage", "Current"]),
      ) + menu("Window", "window10", ["Rectangular", "Hann"]),
      (out) => {
        const q = +$("#fftq").value,
          p = parts[+$("#fftpart").value],
          u = q ? "A" : "V",
          fs = 1000 / answer.time[0],
          samples = q ? p.amps : p.voltage;
        const { x, y } = spectrum10(samples, fs, +$("#window10").value);
        const peak = y.indexOf(Math.max(...y.slice(1)), 1);
        out.innerHTML = card(
          "Single-sided amplitude",
          "<small>Record resolution " +
            eng(fs / samples.length, "Hz") +
            " · zero-padded FFT · DC included</small>" +
            plot(y, u, "0 Hz", eng(fs / 2, "Hz")) +
            cursor +
            '<button id="fftCSV">Save CSV</button>',
        );
        inspect(y.length, (i) => eng(x[i], "Hz") + " · " + eng(y[i], u), peak);
        $("#fftCSV").onclick = () =>
          downloadLab(
            "spectrum.csv",
            "Hz," + u + "\n" + x.map((v, i) => v + "," + y[i]).join("\n"),
          );
      },
    );
    $("#fftpart").value = parts.findIndex((p) => p.id === $("#probe7").value);
    $("#fftq").value = $("#quantity7").value === "amps" ? 1 : 0;
    $("#run10").click();
  }
  let inputs = { A: 0, B: 1 },
    gates = [
      { type: 2, a: "A", b: "B", q: 0 },
      { type: 7, a: "G1", b: "B", q: 0 },
    ],
    ticks = 0;
  const key = "chakraece.digital.v1";
  const snapshot = () => ({ inputs, gates, ticks });
  function persistDigital() {
    try {
      localStorage.setItem(key, JSON.stringify(snapshot()));
    } catch {}
  }
  function restore(data) {
    if (data) {
      ({ inputs, gates, ticks } = validLogic10(data));
      persistDigital();
    }
  }
  window.logicProject10 = { snapshot, restore };
  try {
    restore(memory9(key, null));
  } catch {}
  function digital() {
    persistDigital();
    const { signals } = logic10(inputs, gates);
    const keys = Object.keys(signals);
    const gateHTML = gates
      .map((g, i) => {
        const options = keys.slice(0, i + 2),
          id = "G" + (i + 1),
          output =
            g.type === 8 ? g.q.toString(2).padStart(4, "0") : signals[id];
        return card(
          id + " · " + kinds10[g.type] + " → " + output,
          menu("Block", "type" + i, kinds10) +
            pair(
              menu(
                g.type === 7 ? "Data" : g.type === 8 ? "Enable" : "Input 1",
                "a" + i,
                options,
              ),
              [3, 7, 8].includes(g.type)
                ? ""
                : menu("Input 2", "b" + i, options),
            ) +
            (g.type === 8
              ? "<small>4-bit rising-edge counter. G" +
                (i + 1) +
                " feeds bit 0 to later blocks.</small>"
              : ""),
        );
      })
      .join("");
    const points = [...keys]
      .map((key, i) => {
        const y = 18 + i * 32;
        return (
          '<rect x="88" y="' +
          (y - 14) +
          '" width="218" height="27" rx="6" fill="' +
          (signals[key] ? "#176350" : "#20334a") +
          '"/>' +
          label(
            98,
            y + 4,
            key + "   " + (i < 2 ? "Input" : kinds10[gates[i - 2].type]),
          ) +
          label(290, y + 4, signals[key], "end")
        );
      })
      .join("");
    const wires = gates
      .map((g, i) =>
        ([3, 7, 8].includes(g.type) ? [g.a] : [g.a, g.b])
          .map(
            (k, j) =>
              '<path fill="none" stroke="' +
              (signals[k] ? "#60efc1" : "#7795ba") +
              '" d="M88 ' +
              (18 + 32 * keys.indexOf(k)) +
              " H" +
              (10 + 8 * keys.indexOf(k)) +
              " V" +
              (77 + 32 * i + 10 * j) +
              ' H88"/>',
          )
          .join(""),
      )
      .join("");
    panel.innerHTML =
      card(
        "Logic editor",
        "<small>Select earlier outputs to connect blocks. All sequential blocks share a rising clock edge.</small><p>" +
          Object.entries(inputs)
            .map(
              ([k, v]) =>
                '<button data-signal="' +
                k +
                '" class="' +
                (v ? "active10" : "") +
                '">' +
                k +
                " " +
                v +
                "</button>",
            )
            .join("") +
          '<button id="tick10">Clock ↑ ' +
          ticks +
          '</button><button id="reset10">Reset</button></p>' +
          svg(keys.length * 32 + 4, wires + points) +
          '<button id="add10">+ Block</button><button id="pop10">Remove last</button>',
      ) + gateHTML;
    panel.querySelectorAll("[data-signal]").forEach(
      (b) =>
        (b.onclick = () => {
          inputs[b.dataset.signal] ^= 1;
          digital();
        }),
    );
    $("#tick10").onclick = () => {
      const { next } = logic10(inputs, gates, true);
      gates.forEach((g, i) => (g.q = next[i]));
      ticks++;
      digital();
    };
    $("#reset10").onclick = () => {
      ticks = 0;
      gates.forEach((g) => (g.q = 0));
      digital();
    };
    $("#add10").disabled = gates.length >= 8;
    $("#pop10").disabled = !gates.length;
    $("#add10").onclick = () => {
      gates.push({ type: 0, a: "A", b: "B", q: 0 });
      digital();
    };
    $("#pop10").onclick = () => {
      gates.pop();
      digital();
    };
    gates.forEach((g, i) => {
      for (const k of ["type", "a", "b"]) {
        const el = $("#" + k + i);
        if (!el) continue;
        el.selectedIndex = k === "type" ? g.type : keys.indexOf(g[k]);
        el.onchange = () => {
          g[k] = k === "type" ? el.selectedIndex : keys[el.selectedIndex];
          g.q = 0;
          digital();
        };
      }
    });
  }
  function guide() {
    const labs = [
      [
        "Kirchhoff’s laws",
        "Use a 5 V source with 1 kΩ and 2 kΩ in series. Change the source and check that both drops add to the supply. The current is equal through both parts.",
        "Supply · V",
        5,
        "I = Vs / 3 kΩ",
        (v) => [
          ["Current · mA", v / 3],
          ["First drop · V", v / 3],
          ["Second drop · V", (2 * v) / 3],
        ],
      ],
      [
        "Thévenin & Norton",
        "A 6 V supply drives two 1 kΩ resistors in series. Connect a load across the lower one. Compare the two equivalent circuits as you change the load.",
        "Load · kΩ",
        1,
        "Vth = 3 V, Rth = 0.5 kΩ, In = 6 mA",
        (r) => [
          ["Thévenin load · V", (3 * r) / (r + 0.5)],
          ["Norton load · V", (6 * 0.5 * r) / (r + 0.5)],
          ["Load · mA", 3 / (r + 0.5)],
        ],
      ],
      [
        "RC and RL steps",
        "Try RC charge and RL rise in Draw. Both examples have τ = 1 ms. Compare their readings at one and five time constants.",
        "Time · ms",
        1,
        "τ = RC or L/R. Fraction = 1 − exp(−t/τ)",
        (t) => [
          ["Capacitor · V", 5 * (1 - Math.exp(-t))],
          ["Inductor current · A", 0.5 * (1 - Math.exp(-t))],
        ],
      ],
      [
        "Half-wave & full-wave",
        "Use a 50 Hz sine wave with ideal diodes and a resistive load. Change the peak and compare average output. The Draw rectifier includes a forward drop.",
        "Peak · V",
        5,
        "Mean = Vp/π or 2Vp/π",
        (v) => [
          ["Half-wave mean · V", v / Math.PI],
          ["Full-wave mean · V", (2 * v) / Math.PI],
          ["Full-wave ripple · Hz", 100],
        ],
      ],
      [
        "RC filters",
        "Use RC charge in Draw and sweep C1 then R1. Compare their gain at 159.155 Hz for 1 kΩ and 1 µF.",
        "Frequency · Hz",
        159.155,
        "x = 2πfRC. Gains = 1/√(1+x²) and x/√(1+x²)",
        (f) => {
          const x = 2 * Math.PI * f * 0.001;
          return [
            ["Low-pass · V/V", 1 / Math.hypot(1, x)],
            ["High-pass · V/V", x / Math.hypot(1, x)],
          ];
        },
      ],
      [
        "Op-amp gain",
        "Set R = 10 kΩ and feedback = 100 kΩ in Op-amp. Compare signed outputs for a positive input with ideal rails.",
        "Input · V",
        0.1,
        "Av = −Rf/R or 1 + Rf/R",
        (v) => [
          ["Inverting · V", -10 * v],
          ["Non-inverting · V", 11 * v],
        ],
      ],
      [
        "Logic verification",
        "Connect A and B to XOR and AND in Digital. Toggle each input to check a half-adder. Enter 1, 2, 3 or 4 for 00, 01, 10 or 11.",
        "Truth table row",
        3,
        "Sum = A XOR B. Carry = A AND B",
        (n) => {
          if (![1, 2, 3, 4].includes(n)) throw Error("Choose row 1–4.");
          const a = (n - 1) >> 1,
            b = (n - 1) & 1;
          return [
            ["Sum", a ^ b],
            ["Carry", a & b],
          ];
        },
      ],
    ];
    panel.innerHTML =
      card(
        "Virtual lab",
        menu(
          "Experiment",
          "lab10",
          labs.map((l) => l[0]),
        ),
      ) + '<div id="lesson10"></div>';
    function lesson() {
      const [title, intro, input, initial, eq, calc] = labs[+$("#lab10").value],
        rows = [];
      $("#lesson10").innerHTML = card(
        title,
        "<p>" +
          intro +
          "</p><em>" +
          eq +
          "</em>" +
          field(input, "trial10", initial) +
          field("Your prediction · " + calc(initial)[0][0], "guess10", "") +
          '<button class="active10" id="record10">Record trial</button><output id="feedback10"></output><div id="observations"></div><button id="labcsv" disabled>Save trials CSV</button>',
      );
      $("#record10").onclick = () => {
        try {
          const n = num("trial10"),
            results = calc(n),
            prediction = $("#guess10").valueAsNumber;
          const header = [input, ...results.map((r) => r[0])];
          rows.push([n, ...results.map((r) => r[1])]);
          $("#feedback10").textContent =
            (Number.isFinite(prediction)
              ? "Absolute error " +
                fmt(Math.abs(prediction - results[0][1])) +
                " · "
              : "") +
            "Calculated trial " +
            rows.length;
          $("#observations").innerHTML =
            "<table><tr><th>Quantity</th><th>Previous</th><th>Latest</th></tr>" +
            header
              .map(
                (k, i) =>
                  "<tr><td>" +
                  k +
                  "</td><td>" +
                  (rows.length > 1 ? fmt(rows.at(-2)[i]) : "—") +
                  "</td><td>" +
                  fmt(rows.at(-1)[i]) +
                  "</td></tr>",
              )
              .join("") +
            "</table>";
          $("#labcsv").disabled = false;
          $("#labcsv").onclick = () =>
            downloadLab(
              "trials.csv",
              [header, ...rows].map((r) => r.join(",")).join("\n"),
            );
        } catch (e) {
          $("#feedback10").textContent = e.message;
        }
      };
    }
    $("#lab10").onchange = lesson;
    lesson();
  }
  function show(i) {
    $("#work10").hidden = !!i;
    panel.hidden = !i;
    $("#new6").hidden = !!i || !$("#bread9").hidden;
    $("#schematic h1").textContent = i
      ? "Engineering studio"
      : $("#bread9").hidden
        ? "Circuit editor"
        : "Breadboard";
    $("#studioTabs")
      .querySelectorAll("button")
      .forEach((b, j) => b.setAttribute("aria-pressed", i === j));
    if (i) [null, () => ac(false), () => ac(true), fft, digital, guide][i]();
  }
  tabs.forEach((t, i) => {
    const b = document.createElement("button");
    b.textContent = t;
    b.onclick = () => show(i);
    b.setAttribute("aria-pressed", !i);
    $("#studioTabs").append(b);
  });
  $("#export10").onclick = () =>
    downloadLab(
      "ChakraECE.json",
      JSON.stringify({
        version: 1,
        logic: snapshot(),
        name: $("#title9").value.trim() || "Shared project",
        board,
        bread,
        view: !$("#bread9").hidden,
      }),
    );
  $("#import10").onclick = () => $("#file10").click();
  $("#file10").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 256000) throw Error();
      const p = read10(JSON.parse(await file.text()));
      if (
        !confirm(
          "Open " +
            p.name +
            " and replace the included working drafts? Saved projects stay unchanged.",
        )
      )
        return;
      checkpoint();
      clearTool();
      restore(p.logic);
      board = p.board;
      setBread(p.bread);
      view9(p.view);
      refresh6();
      $("#title9").value = p.name;
      $("#feedback9").textContent = "Imported. Tap Save to keep a named copy.";
    } catch {
      $("#feedback9").textContent =
        "Cannot open this project. Use a valid ChakraECE JSON file up to 256 KB.";
    } finally {
      e.target.value = "";
    }
  };
})();
