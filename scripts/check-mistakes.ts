// Deterministic check of the human-mistake planner (seeded random).
// Run: node_modules/.bin/tsc -p /tmp/mistake-tsconfig.json (see
// below) && node /tmp/mistake-check-out/scripts/check-mistakes.js
// — the tsconfig lives in /tmp because the check is a dev-only
// script; it maps "@/*" to src/*, and the emitted
// humanTyping.js needs its "@/lib/timeEstimates" require rewritten
// to "./timeEstimates" (tsc does not rewrite path aliases).
// Invariants:
//  1. applyHumanTypingPlan(events) === text exactly, for every seed.
//  2. While a mistake cycle is open, truncating the typed text to
//     the cycle's correctPrefixLength always yields a prefix of the
//     intended text (the rollback guarantee the save path relies on).
//  3. Whenever the typed text is NOT a prefix of the intended text,
//     a mistake cycle is open (the wrong content is always tagged).
//  4. Every cycle closes before the plan ends (no open cycle at end).
import {
  planHumanTyping,
  applyHumanTypingPlan,
  applyHumanTypingEvent,
  listMistakeCycles,
} from "../src/lib/humanTyping";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE = `import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);
  const [label, setLabel] = useState("Clicks");

  function increment() {
    setCount(count + 1);
  }

  function decrement() {
    if (count > 0) {
      setCount(count - 1);
    }
  }

  function resetCounter() {
    setCount(0);
    setLabel("Clicks");
  }

  const doubled = count * 2;
  const message = label + ": " + String(count);

  return (
    <div className="counter">
      <h1>{message}</h1>
      <p>Doubled value is {doubled}</p>
      <button onClick={increment}>Increase</button>
      <button onClick={decrement}>Decrease</button>
      <button onClick={resetCounter}>Reset</button>
    </div>
  );
}

export function formatTotal(items: number, price: number) {
  const subtotal = items * price;
  const taxAmount = subtotal * 0.2;
  const grandTotal = subtotal + taxAmount;
  return grandTotal.toFixed(2);
}

export function buildSummary(title: string, values: number[]) {
  let running = 0;
  for (const value of values) {
    running += value;
  }
  const average = values.length > 0 ? running / values.length : 0;
  return { title, total: running, average };
}
`;

let failures = 0;
const kinds = new Map<string, number>();
let totalCycles = 0;

for (let seed = 1; seed <= 12; seed += 1) {
  const random = mulberry32(seed);
  const events = planHumanTyping(SAMPLE, "fast", { random });
  const finalText = applyHumanTypingPlan(events);
  if (finalText !== SAMPLE) {
    console.log(`seed ${seed}: FINAL TEXT MISMATCH`);
    failures += 1;
  }

  const cycles = listMistakeCycles(events);
  totalCycles += cycles.length;
  for (const c of cycles) kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);

  // Replay event by event, tracking the open cycle.
  let typed = "";
  let openCycle: { id: string; correctPrefixLength: number } | null = null;
  for (const event of events) {
    if (event.mistake) {
      if (!openCycle) {
        openCycle = {
          id: event.mistake.id,
          correctPrefixLength: event.mistake.correctPrefixLength,
        };
      } else if (openCycle.id !== event.mistake.id) {
        console.log(`seed ${seed}: overlapping cycles ${openCycle.id} / ${event.mistake.id}`);
        failures += 1;
      }
    } else if (openCycle) {
      openCycle = null; // first untagged event after a cycle closes it
    }
    typed = applyHumanTypingEvent(typed, event);

    if (openCycle) {
      const rolled = typed.slice(0, openCycle.correctPrefixLength);
      if (!SAMPLE.startsWith(rolled)) {
        console.log(`seed ${seed}: rollback prefix is NOT a prefix of the intended text`);
        failures += 1;
        break;
      }
      if (rolled !== SAMPLE.slice(0, openCycle.correctPrefixLength)) {
        console.log(`seed ${seed}: rollback prefix mismatch`);
        failures += 1;
        break;
      }
    } else if (!SAMPLE.startsWith(typed)) {
      // Outside a mistake cycle the only allowed divergence is
      // the existing single-character typo: exactly one wrong
      // character at the end (fixed by the next Backspace).
      let common = 0;
      while (
        common < typed.length &&
        common < SAMPLE.length &&
        typed[common] === SAMPLE[common]
      ) {
        common += 1;
      }
      if (typed.length !== common + 1) {
        console.log(
          `seed ${seed}: typed text diverges by more than one char outside a cycle (common=${common}, typedLen=${typed.length})`
        );
        failures += 1;
        break;
      }
    }
  }
  if (openCycle) {
    console.log(`seed ${seed}: cycle ${openCycle.id} still open at plan end`);
    failures += 1;
  }
  console.log(`seed ${seed}: ${events.length} events, ${cycles.length} mistake cycles`);
}

// Mistakes off: no tagged events at all.
const clean = planHumanTyping(SAMPLE, "fast", { random: mulberry32(3), mistakes: false });
if (listMistakeCycles(clean).length !== 0) {
  console.log("mistakes:false still produced cycles");
  failures += 1;
}
if (applyHumanTypingPlan(clean) !== SAMPLE) {
  console.log("mistakes:false final text mismatch");
  failures += 1;
}

console.log(`\nTotal cycles over 12 seeds: ${totalCycles} (avg ${(totalCycles / 12).toFixed(1)} per ~95-line file)`);
console.log("Kinds:", Object.fromEntries(kinds));
if (failures === 0) {
  console.log("ALL CHECKS PASSED");
} else {
  console.log(`${failures} FAILURES`);
  throw new Error(`${failures} mistake-planner check failures`);
}
