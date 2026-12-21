"use strict";
const corners = ["TT", "FF", "SS"];
const sig = (x) => Number(x.toPrecision(4)).toString();
const sci = (x) => (x === 0 ? "0" : x.toExponential(3));
const sample = (max, fn, n = 300) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = (max * i) / n;
    return [x, fn(x)];
  });
// Magnitude model, with dimensions converted to SI. No body effect or subthreshold conduction.
function mos12(p, gate, drain, pmos = false, corner = 0) {
  const vt = Math.max(
    0.05,
    (pmos ? p.vp : p.vn) + [0, -0.05, 0.05][corner] - 0.001 * (p.temp - 300),
  );
  const u = gate - vt;
  const mu =
    (pmos ? 0.02 : 0.045) * (300 / p.temp) ** 1.5 * [1, 1.2, 0.8][corner];
  const beta =
    (mu * ((3.9 * 8.8541878128e-12) / (p.ox * 1e-9)) * (pmos ? p.wp : p.wn)) /
    p.l;
  const v = Math.min(drain, Math.max(0, u));
  return {
    id: beta * (Math.max(0, u) * v - (v * v) / 2) * (1 + 0.04 * drain),
    vt,
    region: u <= 0 ? "Cutoff" : drain < u ? "Linear" : "Saturation",
  };
}
function inverter12(p, x, corner = 0) {
  let low = 0,
    high = p.vdd;
  for (let i = 0; i < 36; i++) {
    const y = (low + high) / 2;
    const n = mos12(p, x, y, false, corner).id,
      up = mos12(p, p.vdd - x, p.vdd - y, true, corner).id;
    if (n > up) high = y;
    else low = y;
  }
  return (low + high) / 2;
}
function vtc12(p, corner = 0) {
  const vn = mos12(p, 0, 0, false, corner).vt,
    vp = mos12(p, 0, 0, true, corner).vt;
  if (vn + vp >= p.vdd)
    throw Error(
      "Raise VDD above the sum of both threshold magnitudes. Both devices can be off together in this model.",
    );
  const points = sample(p.vdd, (x) => inverter12(p, x, corner), 600);
  const cross = points.findIndex(([x, y]) => x >= y);
  const [a, b] = points[cross - 1],
    [c, d] = points[cross],
    vm = a + ((c - a) * (b - a)) / (b - a + c - d);
  const steep = [];
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i - 1][1] - points[i + 1][1] > (2 * p.vdd) / 600) steep.push(i);
  }
  if (!steep.length) throw Error("The transition is unresolved. Increase VDD.");
  const [vil, voh] = points[steep[0]],
    [vih, vol] = points[steep.at(-1)];
  return { points, vm, vil, vih, voh, vol, nml: vil - vol, nmh: voh - vih };
}
function carriers12(T, net) {
  const k = 8.617333262e-5;
  const ni =
    1e10 * (T / 300) ** 1.5 * Math.exp((1.12 / (2 * k)) * (1 / 300 - 1 / T));
  const majority = (Math.abs(net) + Math.hypot(net, 2 * ni)) / 2,
    minority = (ni * ni) / majority;
  return {
    ni,
    n: net >= 0 ? majority : minority,
    p: net >= 0 ? minority : majority,
  };
}
function power12(p, f) {
  const dyn = p.activity * p.cap * 1e-15 * p.vdd ** 2 * f * 1e6;
  const stat = p.leak * 1e-9 * p.vdd;
  return { dyn, stat, total: dyn + stat };
}
// Fixed 300 K, simplified forward diode input and a smooth collector knee.
function npn12(p, vbe, vce) {
  const ib = (p.is * 1e-15 * Math.expm1(vbe / 0.025852)) / p.beta;
  return {
    ib,
    ic: ib * p.beta * -Math.expm1(-vce / 0.06) * (1 + vce / p.early),
  };
}
const fields12 = {
  vdd: ["Supply VDD · V", 1, 5, 0.05, 1.8],
  wn: ["NMOS width · µm", 0.2, 20, 0.05, 1],
  wp: ["PMOS width · µm", 0.2, 20, 0.05, 2.25],
  l: ["Channel length · µm", 0.1, 3, 0.01, 0.18],
  ox: ["Oxide thickness · nm", 1, 20, 0.1, 4],
  vn: ["NMOS Vth · V", 0.2, 0.9, 0.01, 0.45],
  vp: ["PMOS |Vth| · V", 0.2, 0.9, 0.01, 0.45],
  temp: ["Temperature · K", 250, 450, 1, 300],
  bias: ["Fixed bias · V", 0, 5, 0.05, 1.2],
  beta: ["Forward gain β", 20, 400, 1, 100],
  is: ["Scale current · fA", 0.1, 10, 0.1, 1],
  early: ["Early voltage · V", 20, 200, 1, 100],
  be: ["Base voltage VBE · V", 0.4, 0.8, 0.005, 0.65],
  ce: ["Collector VCE · V", 0, 10, 0.05, 5],
  dop: ["Doping · log₁₀(cm⁻³)", 10, 17, 0.1, 15],
  cap: ["Load · fF", 1, 1000, 1, 50],
  activity: ["Rising transitions / cycle", 0, 1, 0.01, 0.2],
  leak: ["Leakage current · nA", 0, 1000, 1, 10],
  freq: ["Clock · MHz", 1, 2000, 1, 100],
  type: ["Device", "NMOS", "PMOS"],
  curve: ["Sweep", "Output · drain voltage", "Transfer · gate voltage"],
  process: ["Process", "TT · Typical", "FF · Fast", "SS · Slow"],
  junction: [
    "Characteristic",
    "Output · IC versus VCE",
    "Input · IB versus VBE",
  ],
  material: ["Silicon", "N-type", "P-type", "Intrinsic"],
};
const devices = ["vdd", "wn", "wp", "l", "vn", "vp", "ox", "temp"];
const labs12 = {
  mos: [
    "MOSFET",
    "NMOS and PMOS current curves",
    ["type", "curve", "process", "bias", ...devices],
    "Sweep from 0 to VDD. Fixed bias sets the gate for output curves and drain for transfer curves. PMOS uses positive source-referenced magnitudes.",
    "The long-channel model uses β = μCox W/L and Cox = εox/tox. For overdrive u above zero, ID = β(uv − v²/2)(1 + 0.04 VDS) where v = min(u, VDS). Mobility scales with T⁻¹·⁵. Threshold magnitude changes by −1 mV/K with a 50 mV floor.",
  ],
  cmos: [
    "CMOS inverter",
    "Switching point and noise margins",
    ["process", ...devices],
    "Change the PMOS width to shift the switching point. Pin a curve to compare sizes.",
    "Output voltage balances pull-up and pull-down currents. VM is the crossing with Vout = Vin. VIL and VIH approximate the −1 slope points on a 600-interval grid. NML = VIL − VOL and NMH = VOH − VIH, using outputs at VIH and VIL respectively.",
  ],
  bjt: [
    "BJT",
    "NPN input and output curves",
    ["junction", "be", "ce", "beta", "is", "early"],
    "Sweep collector voltage at fixed VBE or sweep base voltage at fixed VCE.",
    "At 300 K, IB = IS (exp(VBE/VT) − 1)/β. IC = βIB (1 − exp(−VCE/0.06)) (1 + VCE/VA). The knee is empirical. This input model neglects collector feedback, breakdown and high injection.",
  ],
  silicon: [
    "Silicon",
    "Carrier density and temperature",
    ["material", "dop", "temp"],
    "Compare electrons and holes across 250–450 K. The vertical axis uses log₁₀ concentration.",
    "Assumes full ionization and nondegenerate silicon. np = ni² and n − p = ND − NA. The intrinsic model uses ni(300 K) = 10¹⁰ cm⁻³, fixed Eg = 1.12 eV and a T¹·⁵ prefactor.",
  ],
  power: [
    "CMOS power",
    "Switching and leakage power",
    ["vdd", "cap", "freq", "activity", "leak"],
    "Double VDD and compare the dynamic power at the same frequency.",
    "Pdynamic = αCL VDD² f. Pstatic = Ileak VDD. Leakage is a user estimate. Short-circuit power and internal nodes are excluded.",
  ],
  corners: [
    "Process corners",
    "TT, FF and SS overlay",
    devices,
    "Compare three illustrative CMOS process conditions at the same supply and temperature.",
    "TT uses nominal mobility and thresholds. FF multiplies both mobilities by 1.2 and lowers both threshold magnitudes by 50 mV. SS uses 0.8 and raises them by 50 mV. Drive is measured at VGS = VDS = VDD. A balanced inverter can keep the same switching point even as drive changes. These are teaching assumptions, independent of any foundry.",
  ],
};
function model12(key, p) {
  let x, y, series, metrics;
  const line = (title, points) => ({ title, points });
  if (key === "mos") {
    const pm = !!p.type,
      gate = pm ? "VSG" : "VGS",
      drain = pm ? "VSD" : "VDS";
    x = (p.curve ? gate : drain) + " (V)";
    y = "|ID| (mA)";
    const run = (v) =>
      mos12(p, p.curve ? v : p.bias, p.curve ? p.bias : v, pm, p.process);
    const m = run(p.vdd);
    series = [
      line(
        (pm ? "PMOS" : "NMOS") + " " + corners[p.process],
        sample(p.vdd, (v) => run(v).id * 1000),
      ),
    ];
    metrics = [
      ["|Vth|", sig(m.vt) + " V"],
      ["At sweep end", m.region],
      ["End |ID|", sig(m.id * 1000) + " mA"],
      ["Fixed " + (p.curve ? drain : gate), sig(p.bias) + " V"],
    ];
  } else if (key === "cmos" || key === "corners") {
    x = "Vin (V)";
    y = "Vout (V)";
    const runs = (key === "corners" ? [0, 1, 2] : [p.process]).map((i) => ({
      ...vtc12(p, i),
      name: corners[i],
    }));
    series = runs.map((r) => line(r.name, r.points));
    const r = runs[0],
      v = (n) => sig(n) + " V";
    metrics =
      key === "corners"
        ? runs.map((q) => [q.name + " · VM", v(q.vm)])
        : [
            ["Switching VM", v(r.vm)],
            ["VIL / VIH", sig(r.vil) + " / " + v(r.vih)],
            ["Low margin", v(r.nml)],
            ["High margin", v(r.nmh)],
            ["VOL", v(r.vol)],
            ["VOH", v(r.voh)],
          ];
    if (key === "corners")
      metrics.push(
        ...runs.map((q, i) => [
          q.name + " · NMOS drive",
          sig(mos12(p, p.vdd, p.vdd, false, i).id * 1000) + " mA",
        ]),
      );
  } else if (key === "silicon") {
    x = "Temperature (K)";
    y = "log10 density (cm⁻³)";
    const net = [1, -1, 0][p.material] * 10 ** p.dop,
      run = (t) => carriers12(t, net);
    series = ["n", "p", "ni"].map((k) =>
      line(
        k,
        sample(200, (t) => Math.log10(run(t + 250)[k]), 200).map(([t, a]) => [
          t + 250,
          a,
        ]),
      ),
    );
    metrics = Object.entries(run(p.temp)).map(([k, n]) => [
      k + " · cm⁻³",
      sci(n),
    ]);
    metrics.push(["At", p.temp + " K"]);
  } else if (key === "power") {
    x = "Clock (MHz)";
    y = "Power (µW)";
    series = ["total", "dyn", "stat"].map((k) =>
      line(
        k,
        sample(2000, (f) => power12(p, f)[k] * 1e6),
      ),
    );
    const r = power12(p, p.freq);
    metrics = [
      ["Dynamic", sig(r.dyn * 1e6) + " µW"],
      ["Static", sig(r.stat * 1e6) + " µW"],
      ["Total", sig(r.total * 1e6) + " µW"],
      ["At", p.freq + " MHz"],
    ];
  } else {
    x = p.junction ? "VBE (V)" : "VCE (V)";
    y = p.junction ? "IB (µA)" : "IC (mA)";
    series = [
      line(
        "NPN",
        p.junction
          ? sample(0.8, (v) => npn12(p, v, p.ce).ib * 1e6)
          : sample(10, (v) => npn12(p, p.be, v).ic * 1000),
      ),
    ];
    const r = npn12(p, p.be, p.ce);
    metrics = [
      ["IB · bias", sig(r.ib * 1e6) + " µA"],
      ["IC · bias", sig(r.ic * 1000) + " mA"],
    ];
  }
  return { x, y, series, metrics };
}
// Browser interface
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id),
    app = $("app");
  const colors = ["#6dedcf", "#c0acff", "#ffb873", "#ffe391"];
  const previews = [
    "M2 37Q14 3 40 6L84 4M2 37Q13 17 27 19L84 17M2 37Q10 30 20 31L84 30",
    "M2 4H28Q40 4 42 21T55 38H84",
    "M2 39Q8 4 16 9L84 4M2 39Q6 19 13 23L84 17M2 39Q4 31 12 32L84 29",
    "M2 5H42Q63 5 84 16M2 39Q54 38 84 16",
    "M2 34L84 4M2 39L84 9M2 34H84",
    "M2 5H18Q28 5 30 21T43 38H84M2 5H38Q50 5 52 21T65 38H84",
  ];
  const defaults = (k) =>
    Object.fromEntries(
      labs12[k][2]
        .map((id) => [id, fields12[id][4] ?? 0])
        .map(([id, v]) => [id, typeof v === "number" ? v : 0]),
    );
  const sessions = {};
  function home() {
    $("back").href = "./";
    $("back").textContent = "← ChakraECE";
    document.title = "VLSI Tools · ChakraECE";
    app.innerHTML =
      '<div class="hero"><div><span class="tag">Semiconductor lab</span><h1>VLSI Tools</h1><p>Choose a device, change its parameters and compare the curves.</p></div>' +
      '<svg viewBox="0 0 300 144" role="img" aria-label="NMOS cross section with source, insulated gate, drain and p-type body"><rect x="15" y="65" width="270" height="75" rx="6" fill="#483e88"/><path fill="#287c84" d="M38 65h65v38H38zM197 65h65v38h-65z"/><path stroke="#ffe391" stroke-width="6" d="M98 62H202"/><rect x="101" y="37" width="98" height="21" rx="3" fill="#9275ed"/><path stroke="#bcd4ef" stroke-width="4" d="M70 29V65M150 29V37M230 29V65"/><g text-anchor="middle" fill="white" font-size="14"><text x="70" y="20">Source</text><text x="150" y="20">Gate</text><text x="230" y="20">Drain</text><text x="70" y="89">n+</text><text x="230" y="89">n+</text><text x="150" y="126">p-type body</text></g></svg></div>' +
      '<div class="tiles">' +
      Object.entries(labs12)
        .map(
          ([k, [title, sub]], i) =>
            '<a class="tile" href="#' +
            k +
            '"><div class="row"><svg viewBox="0 0 86 42" aria-hidden="true"><path d="' +
            previews[i] +
            '" fill="none" stroke="' +
            colors[i % 3] +
            '" stroke-width="2.4"/></svg><b>→</b></div><h2>' +
            title +
            "</h2><small>" +
            sub +
            "</small></a>",
        )
        .join("") +
      "</div><p><small>Educational equations and illustrative process assumptions. Use a validated device model for design sign-off.</small></p>";
  }
  function control(id, p) {
    const [name, min, max, step] = fields12[id];
    if (typeof min === "string")
      return (
        "<label>" +
        name +
        '<select id="' +
        id +
        '">' +
        fields12[id]
          .slice(1)
          .map(
            (s, i) =>
              '<option value="' +
              i +
              '" ' +
              (i === p[id] ? "selected" : "") +
              ">" +
              s +
              "</option>",
          )
          .join("") +
        "</select></label>"
      );
    const attrs =
      ' min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      p[id] +
      '"';
    return (
      '<div><label class="row">' +
      name +
      '<input type="number" inputmode="decimal" id="' +
      id +
      '"' +
      attrs +
      '></label><input type="range" aria-label="' +
      name +
      '" id="' +
      id +
      'Range"' +
      attrs +
      "></div>"
    );
  }
  function renderPlot(canvas, m, at, title, exporting = false) {
    const width = exporting
        ? 500
        : Math.max(260, Math.round(canvas.clientWidth) || 330),
      height = 264,
      scale = exporting ? 4 : Math.min(devicePixelRatio || 1, 3);
    canvas.width = width * scale;
    canvas.height = height * scale;
    if (!exporting) canvas.style.height = height + "px";
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = "#0b1226";
    ctx.fillRect(0, 0, width, height);
    const left = 62,
      right = width - 18,
      top = 54,
      bottom = 221;
    const series = m.series,
      ys = series.flatMap((s) => s.points.map((r) => r[1])),
      points = series[0].points;
    const xmin = points[0][0],
      xmax = points.at(-1)[0],
      min = Math.min(0, ...ys),
      max = Math.max(...ys) || 1;
    const X = (x) => left + ((x - xmin) / (xmax - xmin)) * (right - left),
      Y = (y) => bottom - ((y - min) / (max - min)) * (bottom - top);
    function line(x, y, a, b, color) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.moveTo(x, y);
      ctx.lineTo(a, b);
      ctx.stroke();
    }
    function label(x, y, t, align = "left", color = "#dbe5ff") {
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(t, x, y);
    }
    ctx.font = "600 13px system-ui";
    label(10, 17, title);
    ctx.font = "12px system-ui";
    label(10, 37, m.y);
    let offset = right;
    for (let i = series.length - 1; i >= 0; i--) {
      const t = series[i].title;
      label(offset, 17, t, "right", colors[i]);
      offset -= ctx.measureText(t).width + 10;
    }
    for (let i = 0; i <= 4; i++) {
      const x = xmin + (i * (xmax - xmin)) / 4,
        y = min + (i * (max - min)) / 4;
      line(left, Y(y), right, Y(y), "#28354f");
      line(X(x), top, X(x), bottom, "#28354f");
      label(left - 6, Y(y) + 4, Number(y.toPrecision(3)).toString(), "right");
      label(X(x), bottom + 16, sig(x), i === 4 ? "right" : "center");
    }
    label((right + left) / 2, 256, m.x, "center");
    ctx.lineWidth = 2;
    series.forEach((s, j) => {
      ctx.beginPath();
      ctx.strokeStyle = colors[j];
      ctx.setLineDash(j ? [7, 3 + j] : []);
      s.points.forEach(([x, y], i) => {
        if (i) ctx.lineTo(X(x), Y(y));
        else ctx.moveTo(X(x), Y(y));
      });
      ctx.stroke();
    });
    ctx.setLineDash([]);
    if (!exporting) {
      const x = X(points[at][0]);
      ctx.lineWidth = 1;
      line(x, top, x, bottom, "#fff9");
      series.forEach((s, j) => {
        ctx.fillStyle = colors[j];
        ctx.beginPath();
        ctx.arc(x, Y(s.points[at][1]), 3.5, 0, 2 * Math.PI);
        ctx.fill();
      });
    }
  }
  function save(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "ChakraECE-" + name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  function tool(k) {
    const [title, sub, fields, tip, explain] = labs12[k];
    const state = (sessions[k] ??= { p: defaults(k), pin: null, cursor: 0.5 });
    const p = state.p;
    $("back").href = "#";
    $("back").textContent = "← VLSI Tools";
    document.title = title + " · ChakraECE";
    app.innerHTML =
      '<div style="padding:18px 0 0"><span class="tag">' +
      sub +
      "</span><h1>" +
      title +
      "</h1><p>" +
      tip +
      '</p></div><div class="layout"><article id="graph"><div class="row"><h2>Live sweep</h2><a href="#settings" id="jump">Adjust ↓</a></div><div id="result"><canvas id="plot" aria-label="' +
      sub +
      '"></canvas><output id="reading"></output><input id="cursor" type="range" aria-label="Graph cursor" min="0" step="1"><div class="metrics" id="metrics"></div><div class="actions">' +
      (["mos", "cmos", "bjt"].includes(k)
        ? '<button id="pin" class="primary">Pin curve</button>'
        : "") +
      '<button id="png">PNG ↓</button><button id="csv">CSV ↓</button></div><small id="pinNote"></small></div><div id="status" role="alert"></div><details><summary>Equations and assumptions</summary>' +
      explain +
      '</details></article><article id="settings"><div class="row"><h2>Parameters</h2><button id="reset">Reset</button></div>' +
      '<output id="quick12"></output>' +
      fields
        .map((id) => '<div id="box' + id + '">' + control(id, p) + "</div>")
        .join("") +
      '<button class="primary" id="up">View graph ↑</button></article></div>';
    $("jump").onclick = (e) => {
      e.preventDefault();
      $("settings").scrollIntoView();
    };
    $("up").onclick = () => $("graph").scrollIntoView();
    let model;
    function paint() {
      if (!model) return;
      const i = Math.round((model.series[0].points.length - 1) * state.cursor);
      $("cursor").max = model.series[0].points.length - 1;
      $("cursor").value = i;
      renderPlot($("plot"), model, i, title);
      $("reading").textContent =
        model.x +
        "  " +
        sig(model.series[0].points[i][0]) +
        "\n" +
        model.series
          .map((s) => s.title + "  " + sig(s.points[i][1]))
          .join(" · ");
      $("quick12").textContent = $("reading").textContent + "  ·  " + model.y;
    }
    function update() {
      $("status").textContent = "";
      if (k === "mos") {
        for (const id of ["wn", "vn"]) $("box" + id).hidden = !!p.type;
        for (const id of ["wp", "vp"]) $("box" + id).hidden = !p.type;
      }
      if (k === "silicon") $("boxdop").hidden = p.material === 2;
      if (k === "power" || k === "silicon")
        state.cursor = k === "power" ? p.freq / 2000 : (p.temp - 250) / 200;
      if (k === "bjt") state.cursor = p.junction ? p.be / 0.8 : p.ce / 10;
      try {
        model = model12(k, p);
        if (state.pin) {
          if (
            state.pin.x !== model.x ||
            state.pin.y !== model.y ||
            state.pin.p.vdd !== p.vdd
          )
            state.pin = null;
          else model.series.push({ title: "Pinned", points: state.pin.points });
        }
        if ($("pin")) {
          $("pin").textContent = state.pin ? "Unpin" : "Pin curve";
          $("pinNote").textContent = state.pin
            ? "Pinned · " +
              fields
                .filter((id) => state.pin.p[id] !== p[id])
                .map(
                  (id) =>
                    fields12[id][0] +
                    " = " +
                    (typeof fields12[id][1] === "string"
                      ? fields12[id][1 + state.pin.p[id]]
                      : state.pin.p[id]),
                )
                .join(" · ") +
              (fields.every((id) => state.pin.p[id] === p[id])
                ? "Change a parameter below."
                : "")
            : "Pin a baseline to compare values. A new sweep axis or VDD clears it.";
        }
        $("metrics").innerHTML = model.metrics
          .map(
            ([key, val]) =>
              "<div><small>" + key + "</small><b>" + val + "</b></div>",
          )
          .join("");
        $("result").hidden = false;
        paint();
      } catch (e) {
        model = null;
        $("result").hidden = true;
        $("status").textContent = $("quick12").textContent = e.message;
      }
    }
    fields.forEach((id) => {
      const input = $(id),
        slider = $(id + "Range");
      if (slider) {
        slider.oninput = () => {
          p[id] = +slider.value;
          input.value = slider.value;
          update();
        };
        input.oninput = () => {
          if (input.value === "" || !input.validity.valid) {
            $("quick12").textContent = $("status").textContent =
              "Use " +
              input.min +
              " to " +
              input.max +
              " in steps of " +
              input.step +
              ".";
            $("result").hidden = true;
            return;
          }
          p[id] = +input.value;
          slider.value = input.value;
          update();
        };
        input.onblur = () => {
          if (input.value === "" || !input.validity.valid) {
            input.value = p[id];
            update();
          }
        };
      } else
        input.onchange = () => {
          p[id] = +input.value;
          update();
        };
    });
    $("cursor").oninput = (e) => {
      state.cursor = +e.target.value / +e.target.max;
      paint();
    };
    $("plot").onclick = (e) => {
      state.cursor = Math.max(
        0,
        Math.min(1, (e.offsetX - 62) / ($("plot").clientWidth - 80)),
      );
      paint();
    };
    $("reset").onclick = () => {
      delete sessions[k];
      tool(k);
    };
    if ($("pin"))
      $("pin").onclick = () => {
        state.pin = state.pin
          ? null
          : {
              x: model.x,
              y: model.y,
              p: { ...p },
              points: model.series[0].points,
            };
        update();
      };
    $("csv").onclick = () => {
      const rows = [
        [model.x, ...model.series.map((s) => s.title + " " + model.y)],
        ...model.series[0].points.map(([x], i) => [
          x,
          ...model.series.map((s) => s.points[i][1]),
        ]),
      ];
      save(
        new Blob([rows.map((r) => r.join(",")).join("\n")], {
          type: "text/csv;charset=utf-8",
        }),
        k + ".csv",
      );
    };
    $("png").onclick = () => {
      const canvas = document.createElement("canvas");
      renderPlot(canvas, model, 0, title, true);
      canvas.toBlob((blob) => {
        if (blob) save(blob, k + ".png");
        else $("status").textContent = "PNG export failed.";
      });
    };
    window.onresize = paint;
    update();
  }
  function route() {
    window.onresize = null;
    const k = location.hash.slice(1);
    if (Object.hasOwn(labs12, k)) tool(k);
    else home();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();
  if ("serviceWorker" in navigator && location.protocol !== "file:")
    navigator.serviceWorker
      .register("./sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(() => ($("offline").textContent = "Offline ready"))
      .catch(() => ($("offline").textContent = "Online only"));
}
