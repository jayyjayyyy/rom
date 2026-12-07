// Keeps classes in the same power band (see balance-sim.mjs for how power is modelled).
import { report } from "./balance-sim.mjs";
const LOW = 0.7, HIGH = 1.35;
let bad = 0;
for (const [L, rows] of Object.entries(report())) for (const r of rows) {
  if (r.rel < LOW || r.rel > HIGH) { console.error(`FAIL: ${r.c} at level ${L} is ${(r.rel * 100).toFixed(0)}% of average power`); bad++; }
}
if (bad) process.exit(1);
console.log(`balance: all classes within ${LOW * 100}-${HIGH * 100}% of average power at levels 1, 10, 20, 30`);
