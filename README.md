# ChakraECE · Pocket lab

Explore basic circuit and digital logic problems on a phone or desktop. Each experiment shows the formula, intermediate results and assumptions. Version 1.3 uses no external libraries, remote services or analytics.

## [Open ChakraECE](https://p-vinay22.github.io/ChakraECE/)

On Android, open the link in Chrome. Wait for “Available offline” and use the browser menu to add the app to your home screen. Visit online again for updates. Clearing site storage removes the offline copy.

## [Numerical lab](https://p-vinay22.github.io/ChakraECE/#lab)

Edit a script and tap **Run script**. Try the signal example and change 120 to 180. The second FFT peak moves from 120 Hz to 180 Hz while its amplitude stays at 0.4. Use the plot slider and zoom to inspect samples. Download plots as paired CSV columns, variables as numeric CSV files and scripts as plain text.

The five examples cover tone analysis, capacitor charging, two-loop mesh equations, amplitude modulation and series RLC response. The latest script is saved locally when browser storage is available. It is not included in shared links. Keep a downloaded copy before clearing browser data.

This is an independent real-valued interpreter with a limited MATLAB-style syntax. Use one statement per line. The in-app guide lists functions and limits. For example, solve for mesh currents with the following script.

```matlab
A = [6 -2; -2 4]
V = [10; 0]
I = A \ V
check = A*I
```

Expected currents are 2 A and 1 A. Multiplication recovers the source vector. The solver uses partial pivoting. Ill-conditioned systems can be inaccurate. The lab supports neither general MATLAB programs nor finite-element analysis.

## Run offline from a file

[Open index.html on GitHub](https://github.com/p-vinay22/ChakraECE/blob/main/index.html). Use the file menu to download the raw file. Open the saved HTML in a JavaScript-enabled browser. If your phone shows the source, open the downloaded file from Files with Chrome. The GitHub code viewer does not execute the app.

Search for a tool by topic or name. Switching tools keeps your inputs in the current tab until reload. Reset restores the active example. Switching DC input pairs loads a fresh example. Share the page URL to link to the selected tool without sending your input values. Changing a unit reinterprets the number shown.

## New in 0.3

- [Series RLC resonance](https://p-vinay22.github.io/ChakraECE/#rlc) · With 100 Ω, 10 mH and 100 nF, expect a 5.033 kHz peak. Select Lower or Upper for 70.71% voltage gain across the resistor. Double R to see the bandwidth double. The model assumes ideal L and C and a fixed AC source.
- [DC power](https://p-vinay22.github.io/ChakraECE/#power) · Try 5 V and 20 mA. A 250 Ω resistor dissipates 100 mW. All six pairs of positive voltage, current, resistance and power magnitudes are supported.

## Try these experiments

| Tool               | Inputs                                        | Check your result                                                    |
| ------------------ | --------------------------------------------- | -------------------------------------------------------------------- |
| RC low-pass        | 10 kΩ and 100 nF                              | Cutoff ≈ 159.15 Hz. Move the slider to the centre for −3.01 dB.      |
| Divider            | 5 V with two 10 kΩ resistors and a 10 kΩ load | 2.50 V unloaded, 1.667 V loaded                                      |
| NMOS               | VGS = 1.8 V, VT = 0.6 V, k = 1 mA/V²          | At VDS = 1 V expect 0.70 mA. Saturation begins at 1.2 V and 0.72 mA. |
| Karnaugh map       | Set minterms 0, 2, 4 and 6                    | The first and last columns wrap together, giving C′.                 |
| Four-variable map  | Set 0, 2, 8 and 10                            | Tap B′D′ to see why the four corners form one group.                 |
| Gates              | XOR with A = B = 1                            | Output 0. Change B to 0 for output 1.                                |
| Four-band resistor | Yellow, violet, red, gold                     | 4.7 kΩ ±5%                                                           |
| 555 astable        | A = 1 kΩ, B = 10 kΩ, C = 100 nF               | About 687 Hz at 52.38% duty                                          |
| Op-amp             | 0.2 V, 10 kΩ input, 100 kΩ feedback           | −2 V inverting or +2.2 V non-inverting                               |
| CMOS               | 1.8 V supply, matched 0.4 V thresholds        | Switches at 0.9 V                                                    |
| Bases              | Hexadecimal FF                                | Decimal 255, binary 11111111                                         |

The op-amp accepts nonnegative inputs and assumes no output clipping. CMOS uses symmetric ideal square-law transistors. The plotted midpoint represents the ideal transition. The base converter accepts unsigned integers only.

The filter assumes a zero-impedance source and an open load. The divider assumes ideal DC components. The NMOS curve uses the long-channel square-law approximation. It cannot predict a specific foundry process. The Boolean solver supports three or four inputs without don't-care states.

## Development

Edit `index.html` and `studio.js` together. Run `node test.cjs` with Node.js 18+ to check the analog examples and all 256 three-input and 65,536 four-input Boolean functions. No package installation is required. To serve locally, run `python3 -m http.server 8000 --bind 127.0.0.1` and visit http://127.0.0.1:8000.

## Contributing

[Report a calculation or display problem](https://github.com/p-vinay22/ChakraECE/issues) with the tool, input values and units, expected result, actual result and browser. For a new calculation, include its assumptions and a test case with an independently calculated answer.

[MIT license](LICENSE)

## Simulation workspaces

[Signal blocks](https://p-vinay22.github.io/ChakraECE/#blocks) supports up to 12 feed-forward blocks. Choose inputs from earlier blocks. Select an output to inspect its waveform and spectrum or download sample pairs. Models remain in memory until reload. Feedback loops and continuous-time solvers are unsupported.

[DC circuits](https://p-vinay22.github.io/ChakraECE/#circuit) solves linear resistor networks by modified nodal analysis, with independent voltage and current sources. Ground is node 0. The solver handles up to 32 unknowns. It accepts a limited SPICE-style syntax and does not run a full SPICE engine.

## [Visual circuit editor](https://p-vinay22.github.io/ChakraECE/#draw)

Open Draw for a working 5 V example. Tap R2, enter 2000 Ω and apply the change. The output rises from 2.5 V to about 3.33 V.

- Select New, choose a component, then tap the grid. Drag a symbol to reposition it. Tap the body to rotate, edit or delete.
- Tap a terminal and another terminal to connect. Optional taps on empty space add bends. Branch from a terminal. Crossings do not form junctions.
- Choose Ground and tap a terminal. Valid circuits update automatically. Tap Simulate to check the circuit. Tap a wire to remove it. Undo keeps up to 60 prior edits in the current session.
- The browser stores the latest drawing locally when possible. Export the generated .cir netlist to preserve connections and values. It does not contain coordinates.

Supports up to 12 components combined. The netlist-only DC tool remains limited to R, V and I.

## Step response in Draw

[Open the editor](https://p-vinay22.github.io/ChakraECE/#draw) and tap RC charge, RL rise or RLC ring. Use Undo to restore your previous drawing. Adding C or L automatically starts a time sweep. Enter capacitance in µF and inductance in mH. The exported electrical netlist uses SI values.

Select a component and voltage or current. Drag the cursor to inspect samples, zoom around it or export CSV. Time is in milliseconds. The diagram reports the final sample, which need not be steady state.

All sources switch on together at zero. Capacitors start uncharged and inductor currents start at zero. The solver uses backward Euler for the first sample, then BDF2 with a constant step. Check convergence by repeating with 4000 steps or shortening the time span. Ideal discontinuities can produce step-size-dependent spikes. Device parasitics are omitted.

## Generators and devices in v0.8

In [Draw](https://p-vinay22.github.io/ChakraECE/#draw), tap **Rectify** and select D1 current to inspect half-wave conduction. Select F1 on the diagram to change the waveform, frequency, offset and peak amplitude. Use at least 20 points per cycle. Try LED, NPN and NMOS for the other examples. Undo restores the previous drawing.

- D and E use adjustable voltage knees with forward slopes of 5 Ω and 20 Ω respectively. LED highlighting is based on the last sample only.
- Q is a forward-operation NPN model with a 0.7 V knee, 100 Ω base slope, adjustable current gain and a 10 Ω saturation branch. M is an idealized NMOS switch with a 5 Ω on resistance and adjustable threshold. The side pin is base or gate. The dot marks the collector or drain.
- The solver iterates piecewise linear states and uses a small off-state conductance. It reports a failure if switching states do not settle. The models omit reverse operation, body diodes, breakdown, temperature and charge storage. Use a foundry simulator for physical design.
- The .cir export uses custom records for the new devices. F records contain waveform, peak amplitude, frequency and offset. Q and M list collector/drain, control and emitter/source followed by gain or threshold. These records require conversion for external SPICE engines.

## Using the instruments in 0.9

- In **Draw**, drag a part onto the grid or tap the part and then its destination. Use **Full screen** to hide other sections.
- Try **RC charge**. Select the capacitor voltage on A and V1 on B. Both traces share time and zoom. Check each vertical scale before comparing amplitudes.
- Use the meter for voltage between nodes, branch current, power or a resistor's nominal value. Transient readings use the last sample. Resistance mode does not calculate network resistance.
- Open **Breadboard** to experiment with DC sources, jumpers and resistors. Tap two empty holes to place a part. Each group of five holes is connected internally. The two banks are independent. Switching back preserves your schematic.
- **Saved projects** stores both workspaces in the current browser. Clearing site data deletes projects. Scope settings are temporary.
- **Lab report** downloads a printable HTML file for the current workspace. Open it in a browser to print. Transient reports include traces and measurements.

## Engineering studio · 1.0

[Open Draw](https://p-vinay22.github.io/ChakraECE/#draw) and select a workspace above the circuit.

- **AC sweep** solves a linear RLC schematic with one V or F source normalized to 1 V. Try RC charge, select C1 and check 159.155 Hz for −3.01 dB and −45°. Choose R1 for the high-pass response. The sweep uses 201 log-spaced frequencies with wrapped phase. Save CSV to compare designs.
- **Op-amp** models four ideal sine responses. Inverting and non-inverting circuits use R and Rf. Integrator and differentiator use R and C. The ideal setting assumes unlimited rails and bandwidth. See the 1.1 section for the limited model.
- **FFT** uses transient voltage or current samples from Draw. Try Rectify and compare F1 voltage with D1 current. Rectangular and Hann windows use coherent gain correction. Zero padding increases bin density. Record length determines actual resolving power.
- **Digital** connects up to eight blocks to A, B or previous outputs. Tap Clock to sample all flip-flops and enabled four-bit counters together. Downstream gates read counter bit zero. This is an ideal logic model without propagation delays.
- **Lab guide** has seven formula-based worksheets. Predict the first result, record a trial, vary one input and save all trials to CSV before leaving the worksheet. Values are calculated independently of Draw.
- **Breadboard** now supports switches, piecewise-linear LEDs and diodes, and capacitors. The first capacitor has a 5 ms trace. A switch changes connectivity and restarts simulation with uncharged capacitors.
- **Saved projects** includes digital state. Export JSON from Draw to share all three circuits. Import validates data before asking to replace working drafts. Save a named copy before importing. Instrument settings and lab trials are temporary.

Serve the complete repository including studio.js. After changing cached resources, update the version in sw.js.

## Filter comparison and amplifier limits · 1.1

1. In [Draw](https://p-vinay22.github.io/ChakraECE/#draw), load **RC charge**. Open **AC sweep**, select C1 as the probe and choose C1 under **Compare a component change**. The default 2 µF trial moves the original 1 µF cutoff from about 159.2 Hz to 79.58 Hz. Edit the trial value to test other choices. The original schematic is preserved.
2. The two curves share axes and a cursor. CSV export includes both sets of gain and phase values. Half-power crossings are relative to each curve’s highest sampled gain in the selected range. Include the passband and zoom in on narrow peaks for a useful estimate.
3. Open **Op-amp**, select **Limited bandwidth & output**, and set the input peak to 1 V. With the default inverting amplifier, the output clips at ±5 V for a 1 kHz sine. Change the sine frequency to 1 MHz to see the linear gain fall below unity. Save the two-cycle waveform CSV for the input, linear prediction and limited output.
4. The resistive amplifier model has a single closed-loop pole at GBW / (1 + Rf/R). Clipping is applied only to the output waveform. The Bode plots describe linear response. Slew rate, saturation recovery, loading and device-specific behaviour are omitted. Integrator and differentiator modes remain ideal. Trial settings are temporary.

## [VLSI Tools](https://p-vinay22.github.io/ChakraECE/vlsi.html) · 1.2

Tap **VLSI Tools** below the main header for a separate device lab. Pick a tile, move the graph cursor or tap a trace, and use **Adjust** to change parameters. The top-left link returns to the tool menu. Settings stay in memory while moving between tiles. Use PNG and CSV to keep results before reloading.

- **MOSFET** sweeps gate or drain bias for NMOS or PMOS. Pin a curve and double the width to see current double at the same bias. PMOS uses positive magnitudes.
- **CMOS inverter** solves for equal pull-up and pull-down currents. Compare the switching voltage and approximate noise margins. At the default sizing and 1.8 V supply, the crossover is 0.9 V.
- **BJT** explores NPN base and collector characteristics at 300 K. The collector knee is an empirical approximation.
- **Silicon** compares intrinsic, N-type and P-type carrier concentrations versus temperature. CSV values use the plotted log base 10 scale.
- **CMOS power** estimates load switching and leakage power. With 50 fF, 1.8 V, 100 MHz, activity 0.2 and 10 nA leakage, total power is 3.258 µW.
- **Process corners** overlays TT, FF and SS inverter curves and compares drive currents. The mobility and threshold changes are illustrative.

Pinning is available for MOSFET, CMOS and BJT sweeps. Changing the axes or supply clears the baseline. The lab uses simplified long-channel equations, full ionization for silicon and estimated leakage. It includes no foundry PDK, SPICE calibration or layout parasitics. See each tool’s equations for assumptions. Serve vlsi.html and vlsi.js alongside the main app.

## [Signals & Communications](https://p-vinay22.github.io/ChakraECE/signals.html) · 1.3

Open the separate Signal Lab from the main page. Tap a graph or drag its cursor for a reading. Each graph exports PNG and CSV. **Adjust** jumps to the experiment controls. Settings stay in memory until the page reloads.

- **Sampling** shows a 900 Hz cosine folding to 300 Hz at 1,200 samples per second. Increase the rate above 1,800 to remove aliasing.
- **AM & FM** compares time and frequency views of a sinusoidal message. The default AM carrier at 1,500 Hz has sidebands at 1,400 and 1,600 Hz.
- **Digital keying** maps up to 16 binary digits to on-off ASK, FSK or BPSK at 1 kbit/s.
- **Noise & BER** simulates coherent BPSK or QPSK in white Gaussian noise. The scatter plot shows the first 500 symbols. The BER sweep uses 20,000 bits per point with a repeatable seed. A zero count only means no errors were seen in that run.
- **FFT spectrum** compares rectangular and Hann windows with two adjustable tones. The 1,024-point FFT has 8 Hz bin spacing.
- **FIR filter** applies an adjustable Hamming-windowed low-pass filter. The waveform uses known signal history to compensate for group delay. The display is a simulation of ideal signals.

Include signals.html and signals.js in deployments. Open the site online once to update the offline cache.
