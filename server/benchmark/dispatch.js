import { FIT_CHANCE, rankSupplier, travelMinutes } from "../src/services/dispatch.js";

/**
 * SIMULATION. Made-up suppliers with known reply habits, to check that ranking by expected minutes
 * behaves better than asking the nearest first. It says nothing about real suppliers.
 * Run: node benchmark/dispatch.js
 */

/** Repeatable random numbers, so everyone gets the same result. */
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WAVE = 4;
const WAIT = 5;
const GIVE_UP = 240;

/** Suppliers differ in how often they say yes and how fast they reply. History is a sample of that. */
function makeArea(rand) {
  return Array.from({ length: 12 }, () => {
    const yesRate = 0.1 + rand() * 0.8;
    const reply = 1 + rand() * 25;
    const alerts = Math.floor(rand() * 20);
    let yes = 0;
    for (let i = 0; i < alerts; i += 1) if (rand() < yesRate) yes += 1;
    return { km: 0.5 + rand() * 20, tier: 1 + Math.floor(rand() * 4), yesRate, reply, history: { alerts, yes, withdrawn: 0, replyMin: alerts ? reply * (0.8 + rand() * 0.4) : null } };
  });
}

/**
 * Minutes until a part that fits is collected, asking in the given order, WAVE at a time, WAIT minutes apart.
 * The person takes the best-placed reply in hand; if the part does not fit, they go on with the next one.
 */
function play(order, outcomes) {
  const place = new Map(order.map((s, i) => [s, i]));
  const waiting = order
    .map((s, i) => ({ s, at: Math.floor(i / WAVE) * WAIT + outcomes.get(s).reply }))
    .filter((e) => outcomes.get(e.s).yes)
    .sort((x, y) => x.at - y.at);
  let free = 0;
  let trips = 0;
  while (waiting.length) {
    const start = Math.max(free, waiting[0].at);
    const pick = waiting.filter((e) => e.at <= start).sort((x, y) => place.get(x.s) - place.get(y.s))[0];
    waiting.splice(waiting.indexOf(pick), 1);
    trips += 1;
    free = start + travelMinutes(pick.s.km);
    if (outcomes.get(pick.s).fits) return { minutes: free, trips };
  }
  return { minutes: GIVE_UP, trips };
}

export function simulate(runs = 4000, seed = 7) {
  const rand = random(seed);
  const totals = { nearest: [], ranked: [] };
  for (let i = 0; i < runs; i += 1) {
    const area = makeArea(rand);
    const outcomes = new Map(area.map((s) => [s, { yes: rand() < s.yesRate, reply: s.reply * (0.6 + rand() * 0.8), fits: rand() < FIT_CHANCE[s.tier] }]));
    totals.nearest.push(play([...area].sort((a, b) => a.km - b.km), outcomes));
    totals.ranked.push(play([...area].sort((a, b) => rankSupplier(a).expectedMin - rankSupplier(b).expectedMin), outcomes));
  }
  const summary = (list) => {
    const minutes = list.map((x) => x.minutes).sort((a, b) => a - b);
    return {
      median: Math.round(minutes[Math.floor(runs / 2)]),
      p90: Math.round(minutes[Math.floor(runs * 0.9)]),
      trips: Number((list.reduce((n, x) => n + x.trips, 0) / runs).toFixed(2)),
    };
  };
  return { nearest: summary(totals.nearest), ranked: summary(totals.ranked) };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("benchmark/dispatch.js")) {
  const r = simulate();
  console.log("SIMULATION with made-up suppliers, not measured data. Minutes until a part that fits is collected:");
  console.log(`  Nearest first          median ${r.nearest.median}, 90th percentile ${r.nearest.p90}, trips ${r.nearest.trips}`);
  console.log(`  Expected minutes first  median ${r.ranked.median}, 90th percentile ${r.ranked.p90}, trips ${r.ranked.trips}`);
}
