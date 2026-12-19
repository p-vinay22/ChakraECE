# ChakraECE · Pocket lab

Explore basic circuit and digital logic problems on a phone or desktop. Each experiment shows the formula, intermediate results and assumptions. Version 0.1 uses no external libraries, remote services or analytics.

## Run offline

[Open index.html on GitHub](https://github.com/p-vinay22/ChakraECE/blob/main/index.html). Use the file menu to download the raw file. Open the saved HTML in a JavaScript-enabled browser. If your phone shows the source, open the downloaded file from Files with Chrome. The GitHub code viewer does not execute the app.

Switching experiments restores the example values. Reset restores the current experiment. Changing a unit reinterprets the number shown.

## Try these experiments

| Tool | Inputs | Check your result |
| --- | --- | --- |
| RC low-pass | 10 kΩ and 100 nF | Cutoff ≈ 159.15 Hz. Move the slider to the centre for −3.01 dB. |
| Divider | 5 V with two 10 kΩ resistors and a 10 kΩ load | 2.50 V unloaded, 1.667 V loaded |
| NMOS | VGS = 1.8 V, VT = 0.6 V, k = 1 mA/V² | At VDS = 1 V expect 0.70 mA. Saturation begins at 1.2 V and 0.72 mA. |
| Karnaugh map | Set minterms 0, 2, 4 and 6 | The first and last columns wrap together, giving C′. |

The filter assumes a zero-impedance source and an open load. The divider assumes ideal DC components. The NMOS curve uses the long-channel square-law approximation. It cannot predict a specific foundry process. The Boolean solver supports three inputs without don't-care states.

## Development

Edit `index.html` directly. Run `node test.cjs` with Node.js 18+ to check the analog examples and all 256 Boolean functions. No package installation is required. To serve locally, run `python3 -m http.server 8000 --bind 127.0.0.1` and visit http://127.0.0.1:8000.

## Contributing

[Report a calculation or display problem](https://github.com/p-vinay22/ChakraECE/issues) with the tool, input values and units, expected result, actual result and browser. For a new calculation, include its assumptions and a test case with an independently calculated answer.

[MIT license](LICENSE)
