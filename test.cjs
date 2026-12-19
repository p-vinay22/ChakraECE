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
