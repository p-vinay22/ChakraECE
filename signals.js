function fftAmplitude(y, fs) {
  const n = y.length;
  if (!(fs > 0) || n < 2 || n & (n - 1))
    throw Error(
      "Use a positive sampling rate and a power of two samples (2, 4, …, 4096).",
    );
  const re = y.slice(),
    im = Array(n).fill(0);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let m = 2; m <= n; m *= 2) {
    for (let start = 0; start < n; start += m)
      for (let k = 0; k < m / 2; k++) {
        const a = start + k,
          b = a + m / 2,
          theta = (-2 * Math.PI * k) / m,
          c = Math.cos(theta),
          s = Math.sin(theta);
        const u = re[b] * c - im[b] * s,
          v = re[b] * s + im[b] * c;
        re[b] = re[a] - u;
        im[b] = im[a] - v;
        re[a] += u;
        im[a] += v;
      }
  }
  return {
    x: Array.from({ length: n / 2 + 1 }, (_, i) => (i * fs) / n),
    y: re
      .slice(0, n / 2 + 1)
      .map(
        (r, i) => (Math.hypot(r, im[i]) * (i === 0 || i === n / 2 ? 1 : 2)) / n,
      ),
  };
}
const tau = 2 * Math.PI,
  seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)),
  fmt = (x) => String(Number(x.toPrecision(4)));
const tone = (f, t) => Math.cos(tau * f * t);
function spectrum(y, fs, hann = false) {
  const windowed = hann
    ? y.map((v, i) => v * (1 - Math.cos((tau * i) / y.length)))
    : y;
  return fftAmplitude(windowed, fs);
}
function filterKernel(fc, fs, n) {
  const mid = (n - 1) / 2;
  const h = seq(n, (i) => {
    const k = i - mid;
    return (
      (k ? Math.sin((tau * fc * k) / fs) / (Math.PI * k) : (2 * fc) / fs) *
      (0.54 - 0.46 * Math.cos((tau * i) / (n - 1)))
    );
  });
  const sum = h.reduce((a, b) => a + b);
  return h.map((x) => x / sum);
}
function link(eb, seed, qpsk, count = 20000) {
  // Unit bit energy, real noise variance N0/2 per axis. Fixed seed makes slider comparisons repeatable.
  let state = seed;
  const rand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  const sigma = Math.sqrt(0.5 / 10 ** (eb / 10));
  const points = [],
    errors = [];
  let bad = 0;
  for (let i = 0; i < count; i += qpsk ? 2 : 1) {
    const a = rand() < 0.5 ? -1 : 1,
      b = rand() < 0.5 ? -1 : 1;
    const r = sigma * Math.sqrt(-2 * Math.log(rand())),
      theta = tau * rand();
    const x = a + r * Math.cos(theta),
      y = (qpsk ? b : 0) + r * Math.sin(theta);
    const e = Number(x * a < 0) + (qpsk ? Number(y * b < 0) : 0);
    bad += e;
    if (points.length < 500) {
      points.push([x, y]);
      errors.push(e);
    }
  }
  return { points, errors, bad, count, ber: bad / count };
}
const experiments = {
  sample: [
    "Sampling",
    "See aliasing happen",
    ["freq", "rate"],
    "Lower the sample rate below twice the signal frequency. The same sample points then fit a lower frequency.",
    "For a cosine, the folded frequency is |f − round(f/fs) fs|. A sample rate above 2f avoids ambiguity for this single tone.",
  ],
  analog: [
    "AM & FM",
    "Carrier and sidebands",
    ["kind", "message", "carrier", "depth", "dev"],
    "Switch between AM and FM, then compare the sidebands. Try AM depth above 100%.",
    "AM uses (1 + m cos(2πfmt)) cos(2πfct). FM uses cos(2πfct + β sin(2πfmt)), where β = Δf/fm. Carson bandwidth is an estimate.",
  ],
  digital: [
    "Digital keying",
    "ASK, FSK and BPSK",
    ["key", "bits", "cycles"],
    "Edit the bits and look at what changes at each symbol boundary.",
    "On-off ASK sends a carrier for 1 and zero for 0. FSK uses one more cycle for 1. BPSK reverses the sign for 0. The bit rate is 1 kbit/s.",
  ],
  channel: [
    "Noise & BER",
    "BPSK and QPSK constellations",
    ["scheme", "eb", "seed"],
    "Lower Eb/N₀ to spread the received symbols. Orange points crossed a decision boundary.",
    "Coherent detection in additive white Gaussian noise. Each active axis carries one bit at ±1. Noise variance per axis is 1/(2 × 10^(Eb/N₀ in dB / 10)). The curve uses 20,000 bits per point and a repeatable noise sequence. Zero observed errors does not imply zero error probability.",
  ],
  fft: [
    "FFT spectrum",
    "Two tones and leakage",
    ["low", "high", "mix", "window"],
    "Change a tone by 1 Hz and compare windows. A tone between FFT bins spreads across the spectrum.",
    "The sample rate is 8192 Hz with 1024 samples. Bin spacing is 8 Hz. Single-sided peak amplitudes use coherent gain correction for the periodic Hann window.",
  ],
  fir: [
    "FIR filter",
    "Remove a high tone",
    ["low", "high", "mix", "cut", "taps"],
    "Move the cutoff between the two tones. Increase the tap count to sharpen the transition.",
    "A Hamming-windowed sinc low-pass filter is normalized for unity DC gain. The plot compensates group delay using known sine history. Attenuation at the high tone comes from the filter response. The sample rate is 8192 Hz.",
  ],
};
const settings = {
  freq: ["Input · Hz", 100, 2000, 50, 900],
  rate: ["Sampling rate · Hz", 200, 6000, 100, 1200],
  kind: ["Modulation", "AM", "FM"],
  message: ["Message · Hz", 50, 300, 25, 100],
  carrier: ["Carrier · Hz", 1000, 3000, 100, 1500],
  depth: ["Depth · %", 0, 150, 5, 75],
  dev: ["Deviation · Hz", 50, 600, 25, 300],
  key: ["Keying", "ASK", "FSK", "BPSK"],
  bits: ["Bit sequence", "10110010"],
  cycles: ["Carrier cycles per bit", 1, 5, 1, 2],
  scheme: ["Constellation", "BPSK", "QPSK"],
  eb: ["Eb/N₀ · dB", -4, 12, 1, 3],
  seed: ["Noise seed", 1, 100, 1, 7],
  low: ["First tone · Hz", 40, 800, 1, 256],
  high: ["Second tone · Hz", 900, 3000, 1, 1536],
  mix: ["Second amplitude", 0, 1, 0.05, 0.6],
  window: ["Window", "Rectangular", "Hann"],
  cut: ["Cutoff · Hz", 100, 3000, 50, 700],
  taps: ["Filter taps", 7, 101, 2, 31],
};
const defaults = (k) =>
  Object.fromEntries(
    experiments[k][2].map((id) => [
      id,
      id === "bits" ? settings.bits[1] : (settings[id][4] ?? 0),
    ]),
  );
// Moving the Eb/N0 cursor leaves the underlying sweep unchanged.
let cachedSweep;
function errorCurve(db, seed, scheme) {
  if (cachedSweep?.seed !== seed || cachedSweep.scheme !== scheme) {
    cachedSweep = {
      seed,
      scheme,
      values: db.map((v) => link(v, seed, scheme).ber),
    };
  }
  return cachedSweep.values.slice();
}
function run(k, p) {
  const plots = [];
  const chart = (title, xname, x, names, ys, extra = {}) =>
    plots.push({ title, xname, x, names, ys, ...extra });
  const wave = (title, fs, n, names, ys) =>
    chart(
      title,
      "ms",
      seq(n, (i) => (1000 * i) / fs),
      names,
      ys.map((a) => a.slice(0, n)),
    );
  const fft = (a, fs, hann = false, limit = Infinity) => {
    const spec = spectrum(a, fs, hann);
    const n = spec.x.filter((f) => f <= limit).length;
    chart(
      "Peak spectrum",
      "Hz",
      spec.x.slice(0, n),
      ["Amplitude"],
      [spec.y.slice(0, n)],
      { stem: true },
    );
    return spec;
  };
  let summary;
  if (k === "sample") {
    const alias = Math.abs(p.freq - Math.round(p.freq / p.rate) * p.rate);
    const t = seq(801, (i) => i / 80000);
    chart(
      "Continuous tones",
      "ms",
      t.map((s) => s * 1000),
      ["Input", "Folded"],
      [p.freq, alias].map((f) => t.map((s) => tone(f, s))),
    );
    const times = seq(Math.floor(p.rate / 100) + 1, (i) => i / p.rate);
    chart(
      "Sample values",
      "ms",
      times.map((s) => 1000 * s),
      ["Samples"],
      [times.map((s) => tone(p.freq, s))],
      { stem: true },
    );
    summary =
      (p.rate > 2 * p.freq
        ? "Above Nyquist rate"
        : p.rate === 2 * p.freq
          ? "At Nyquist limit"
          : "Aliasing") +
      " · observed " +
      alias +
      " Hz";
  } else if (k === "analog") {
    const fs = 25600,
      mod = p.depth / 100,
      beta = p.dev / p.message;
    const y = seq(1024, (i) => {
      const t = i / fs;
      return p.kind
        ? Math.cos(tau * p.carrier * t + beta * Math.sin(tau * p.message * t))
        : (1 + mod * tone(p.message, t)) * tone(p.carrier, t);
    });
    wave(
      "Modulated carrier",
      fs,
      513,
      ["Signal", "Message"],
      [y, seq(513, (i) => tone(p.message, i / fs))],
    );
    fft(y, fs, false, 4500);
    summary = p.kind
      ? "β = " +
        fmt(beta) +
        " · Carson estimate " +
        2 * (p.dev + p.message) +
        " Hz"
      : mod === 0
        ? "Unmodulated carrier"
        : (mod > 1 ? "Overmodulated" : "AM") +
          " · sidebands " +
          (p.carrier - p.message) +
          " and " +
          (p.carrier + p.message) +
          " Hz";
  } else if (k === "digital") {
    if (!/^[01]{1,16}$/.test(p.bits))
      throw Error("Enter 1 to 16 binary digits.");
    const n = p.bits.length * 80;
    const bits = seq(n, (i) => Number(p.bits[Math.floor(i / 80)]));
    const signal = bits.map(
      (b, i) =>
        tone(p.cycles + (p.key === 1 ? b : 0), i / 80) *
        (p.key === 0 ? b : p.key === 1 ? 1 : 2 * b - 1),
    );
    wave("Transmitted bits", 80000, n, ["Data"], [bits]);
    wave("Passband signal", 80000, n, [settings.key[p.key + 1]], [signal]);
    summary =
      p.bits.length +
      " bits · " +
      p.bits.length +
      " ms · " +
      p.cycles +
      " kHz carrier";
  } else if (k === "channel") {
    const r = link(p.eb, p.seed, p.scheme);
    chart(
      "Received symbols",
      "In-phase",
      r.points.map((a) => a[0]),
      ["Quadrature", "Bit errors"],
      [r.points.map((a) => a[1]), r.errors],
      { scatter: true, qpsk: p.scheme },
    );
    const db = seq(17, (i) => i - 4);
    chart(
      "Bit error rate",
      "dB",
      db,
      ["BER"],
      [errorCurve(db, p.seed, p.scheme)],
    );
    summary = r.bad + " errors / " + r.count + " bits · BER " + fmt(r.ber);
  } else {
    const fs = 8192,
      source = (i) => tone(p.low, i / fs) + p.mix * tone(p.high, i / fs);
    if (k === "fft") {
      const a = seq(1024, source);
      wave("Two-tone input", fs, 129, ["Signal"], [a]);
      const s = fft(a, fs, p.window),
        max = Math.max(...s.y);
      summary =
        "Strongest bin " +
        s.x[s.y.indexOf(max)] +
        " Hz · amplitude " +
        fmt(max);
    } else {
      const h = filterKernel(p.cut, fs, p.taps),
        delay = (p.taps - 1) / 2;
      const response = (f) =>
        Math.abs(h.reduce((s, b, i) => s + b * tone(f, (i - delay) / fs), 0));
      const filtered = seq(129, (i) =>
        h.reduce((s, b, j) => s + b * source(i + delay - j), 0),
      );
      wave(
        "Time response",
        fs,
        129,
        ["Input", "Output"],
        [seq(129, source), filtered],
      );
      const x = seq(513, (i) => i * 8);
      chart("Filter magnitude", "Hz", x, ["Gain"], [x.map(response)]);
      summary =
        "High tone " +
        fmt(20 * Math.log10(response(p.high))) +
        " dB · delay " +
        fmt((delay * 1000) / fs) +
        " ms";
    }
  }
  return { plots, summary };
}
// Browser UI
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id),
    app = $("app"),
    saved = {},
    palette = ["#6dedcf", "#ffb968"];
  function plot(canvas, p, index, exporting = false) {
    const w = exporting ? 850 : canvas.clientWidth,
      h = exporting ? 390 : 215,
      scale = exporting ? 2 : Math.min(devicePixelRatio || 1, 3);
    canvas.width = w * scale;
    canvas.height = h * scale;
    if (!exporting) canvas.style.height = h + "px";
    const c = canvas.getContext("2d");
    c.scale(scale, scale);
    c.fillStyle = "#091426";
    c.fillRect(0, 0, w, h);
    const pad = exporting ? 82 : 49,
      end = w - 16,
      top = 40,
      last = h - 33;
    const span = Math.max(
      2,
      Math.ceil(Math.max(...p.x.map(Math.abs), ...p.ys[0].map(Math.abs))),
    );
    const xmin = p.scatter ? -span : p.x[0],
      xmax = p.scatter ? span : p.x.at(-1);
    const ymin = p.scatter ? -span : Math.min(0, ...p.ys.flat()),
      ymax = p.scatter ? span : Math.max(0, ...p.ys.flat()) || 1;
    const X = (v) => pad + ((v - xmin) / (xmax - xmin)) * (end - pad),
      Y = (v) => top + ((ymax - v) / (ymax - ymin)) * (last - top);
    const label = (x, y, s, align = "left", color = "#cbd8ed") => {
      c.textAlign = align;
      c.fillStyle = color;
      c.fillText(s, x, y);
    };
    const line = (x, y, u, v, color) => {
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    };
    const dot = (x, y, r, color) => {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.fillStyle = color;
      c.fill();
    };
    c.font = (exporting ? "17" : "11") + "px system-ui";
    label(10, 22, p.scatter ? "I/Q · 500 symbols" : p.title);
    let pos = end;
    const legends = p.scatter ? ["Correct", "Error"] : p.names;
    for (let j = legends.length - 1; j >= 0; j--) {
      label(pos, 22, legends[j], "right", palette[j]);
      pos -= c.measureText(legends[j]).width + 8;
    }
    for (let i = 0; i <= 4; i++) {
      const v = ymin + ((ymax - ymin) * i) / 4,
        x = xmin + (i * (xmax - xmin)) / 4;
      line(pad, Y(v), end, Y(v), "#203550");
      line(X(x), top, X(x), last, "#203550");
      label(pad - 5, Y(v) + 4, Number(v.toPrecision(2)), "right");
      if (i % 2 === 0)
        label(
          X(x),
          last + 21,
          i === 4 ? fmt(x) + " " + p.xname : fmt(x),
          i === 4 ? "right" : "center",
        );
    }
    if (p.scatter) {
      line(X(0), top, X(0), last, "#abb5dc");
      if (p.qpsk) line(pad, Y(0), end, Y(0), "#abb5dc");
      p.x.forEach((x, i) =>
        dot(X(x), Y(p.ys[0][i]), exporting ? 2 : 1.4, palette[+!!p.ys[1][i]]),
      );
    } else
      p.ys.forEach((ys, j) => {
        c.lineWidth = exporting ? 2 : 1.35;
        c.strokeStyle = palette[j];
        c.beginPath();
        ys.forEach((v, i) => {
          const x = X(p.x[i]);
          if (p.stem) c.moveTo(x, Y(0));
          c.lineTo(x, Y(v));
        });
        c.stroke();
        if (ys.length < 70)
          ys.forEach((v, i) => dot(X(p.x[i]), Y(v), 2, palette[j]));
      });
    if (!exporting) {
      const x = X(p.x[index]);
      if (!p.scatter) line(x, top, x, last, "#ffffff88");
      dot(x, Y(p.ys[0][index]), 3, "#fff");
    }
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ChakraECE-" + name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function home() {
    $("back").textContent = "← ChakraECE";
    $("back").href = "./";
    document.title = "Signals & Communications · ChakraECE";
    const curve = (fn, n = 160) =>
      seq(n + 1, (i) => (i / n) * 320 + "," + (60 - 45 * fn(i / n))).join(" ");
    const art = (fn) =>
      '<svg viewBox="0 0 320 120" aria-hidden="true"><path stroke="#415475" d="M0 60H320"/><polyline fill="none" stroke="#6dedcf" stroke-width="4" points="' +
      curve(fn) +
      '"/></svg>';
    const preview = [
      (t) => tone(3, t),
      (t) => tone(10, t) * (0.6 + 0.4 * tone(2, t)),
      (t) => tone(6, t) * (Math.floor(t * 5) % 2 ? 1 : -1),
      (t) => 0.55 * tone(3, t) + 0.23 * tone(18, t) + 0.18 * tone(32, t),
      (t) =>
        Math.max(0, 1 - 50 * Math.abs(t - 0.32), 0.7 - 50 * Math.abs(t - 0.65)),
      (t) =>
        t < 0.5 ? 0.8 : -0.78 + 0.2 * Math.exp(-9 * (t - 0.5)) * tone(9, t),
    ];
    app.innerHTML =
      '<div class="hero"><div><span class="tag">Signal lab</span><h1>Signals &amp; Communications</h1><p>Build a waveform, send bits through noise or isolate a tone.</p></div>' +
      art(preview[1]) +
      '</div><div class="tiles">' +
      Object.entries(experiments)
        .map(
          ([k, [name, sub]], i) =>
            '<a class="tile" href="#' +
            k +
            '">' +
            art(preview[i]) +
            "<h2>" +
            name +
            "</h2><small>" +
            sub +
            "</small></a>",
        )
        .join("") +
      "</div>";
  }
  function field(id, v) {
    const [label, min, max, step] = settings[id];
    let input;
    if (id === "bits")
      input =
        '<input id="bits" type="text" inputmode="numeric" maxlength="16" value="' +
        v +
        '">';
    else if (typeof min === "string")
      input =
        '<select id="' +
        id +
        '">' +
        settings[id]
          .slice(1)
          .map(
            (s, i) =>
              "<option " +
              (i === v ? "selected" : "") +
              ' value="' +
              i +
              '">' +
              s +
              "</option>",
          )
          .join("") +
        "</select>";
    else
      input =
        '<b id="' +
        id +
        'Val">' +
        v +
        '</b><input type="range" id="' +
        id +
        '" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '" value="' +
        v +
        '">';
    return '<label id="' + id + 'Label">' + label + " · " + input + "</label>";
  }
  function tool(k) {
    const [name, sub, fields, tip, note] = experiments[k],
      p = (saved[k] ??= defaults(k));
    $("back").textContent = "← Signal Lab";
    $("back").href = "#";
    document.title = name + " · Signal Lab";
    app.innerHTML =
      "<h1>" +
      name +
      "</h1><p>" +
      tip +
      '</p><div id="summary" role="status"></div><div class="layout"><div id="graph"></div><div id="controls"><article><div class="row"><h2>Experiment</h2><button id="reset">Reset</button></div>' +
      fields.map((id) => field(id, p[id])).join("") +
      '<button class="primary" id="view">View plots ↑</button><details><summary>How it works</summary>' +
      note +
      "</details></article></div></div>";
    let plots = [],
      indices = [];
    function paint(j) {
      const s = plots[j],
        i = indices[j];
      plot($("plot" + j), s, i);
      $("value" + j).textContent =
        fmt(s.x[i]) +
        " " +
        s.xname +
        " · " +
        s.names.map((name, n) => name + " " + fmt(s.ys[n][i])).join(" · ");
    }
    function update() {
      if (k === "analog") {
        $("devLabel").hidden = !p.kind;
        $("depthLabel").hidden = !!p.kind;
      }
      let result;
      try {
        result = run(k, p);
      } catch (e) {
        $("summary").textContent = e.message;
        $("graph").replaceChildren();
        plots = [];
        return;
      }
      $("summary").textContent = result.summary;
      const init = !plots.length;
      plots = result.plots;
      if (init)
        $("graph").innerHTML = plots
          .map(
            (s, j) =>
              '<article style="margin-bottom:12px"><canvas id="plot' +
              j +
              '" aria-label="' +
              s.title +
              '"></canvas><output id="value' +
              j +
              '"></output><input type="range" id="cursor' +
              j +
              '" aria-label="Plot ' +
              (j + 1) +
              ' cursor" min="0"><div class="row"><button id="csv' +
              j +
              '">CSV ↓</button><button id="png' +
              j +
              '">PNG ↓</button><button id="adjust' +
              j +
              '">Adjust ↓</button></div></article>',
          )
          .join("");
      plots.forEach((s, j) => {
        const cursor = $("cursor" + j);
        cursor.max = s.x.length - 1;
        indices[j] = s.scatter
          ? 0
          : s.stem
            ? s.ys[0].indexOf(Math.max(...s.ys[0]))
            : s.names[0] === "BER"
              ? p.eb + 4
              : Math.round((s.x.length - 1) / 2);
        cursor.value = indices[j];
        cursor.oninput = () => {
          indices[j] = +cursor.value;
          paint(j);
        };
        $("plot" + j).onclick = (e) => {
          const canvas = $("plot" + j);
          if (!s.scatter)
            cursor.value = Math.round(
              ((e.offsetX - 49) / (canvas.clientWidth - 65)) * (s.x.length - 1),
            );
          else {
            const span = Math.max(
              2,
              Math.ceil(
                Math.max(...s.x.map(Math.abs), ...s.ys[0].map(Math.abs)),
              ),
            );
            let dist = Infinity;
            s.x.forEach((x, i) => {
              const d = Math.hypot(
                ((x / span + 1) * (canvas.clientWidth - 65)) / 2 +
                  49 -
                  e.offsetX,
                (1 - s.ys[0][i] / span) * 71 + 40 - e.offsetY,
              );
              if (d < dist) {
                dist = d;
                cursor.value = i;
              }
            });
          }
          cursor.oninput();
        };
        $("adjust" + j).onclick = () => $("controls").scrollIntoView();
        $("csv" + j).onclick = () =>
          download(
            new Blob(
              [
                [s.xname, ...s.names].join(",") +
                  "\n" +
                  s.x
                    .map((x, i) => [x, ...s.ys.map((a) => a[i])].join(","))
                    .join("\n"),
              ],
              { type: "text/csv" },
            ),
            k + "-" + (j + 1) + ".csv",
          );
        $("png" + j).onclick = () => {
          const c = document.createElement("canvas");
          plot(c, s, 0, true);
          c.toBlob((blob) => {
            if (blob) download(blob, k + "-" + (j + 1) + ".png");
          });
        };
        paint(j);
      });
    }
    fields.forEach((id) => {
      $(id).oninput = () => {
        const v = $(id).value;
        if (id === "bits" && !/^[01]{1,16}$/.test(v)) {
          $("summary").textContent = "Enter 1 to 16 binary digits.";
          $("graph").replaceChildren();
          plots = [];
          return;
        }
        p[id] = id === "bits" ? v : +v;
        if ($(id + "Val")) $(id + "Val").textContent = v;
        update();
      };
    });
    $("reset").onclick = () => {
      delete saved[k];
      tool(k);
    };
    $("view").onclick = () => $("summary").scrollIntoView();
    window.onresize = () => plots.forEach((_, j) => paint(j));
    update();
  }
  function route() {
    window.onresize = null;
    const k = location.hash.slice(1);
    if (Object.hasOwn(experiments, k)) tool(k);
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
