// Staff chat + dispatch demo/test: runs the scenarios through the real HTTP API (ephemeral port), in memory,
// WITHOUT Supabase, on the demo clock. Fails loudly (node:assert). Data is MOCK (data/staff/*.json).
// Run: npm run staff:demo -w apps/server   (add --quiet to skip the full task JSON)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import express from "express";

// Force the in-memory path before anything reads the env (.env never overrides variables already set).
// Project modules are imported dynamically below so they see these values.
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.STAFF_SNAPSHOT = "0";
process.env.STAFF_BATCH_MS ??= "50";

const { env, hasSupabase } = await import("../env.ts");
const { setDemoClock, now } = await import("../clock.ts");
const { reloadCache } = await import("../data.ts");
const { insertIncident, memory } = await import("../store.ts");
const { walkingMeters } = await import("../route.ts");
const { staffChatRouter } = await import("../routes/staffchat.ts");
const dispatch = await import("../staff/dispatch.ts");
const zones = await import("../staff/zones.ts");

assert.equal(hasSupabase, false, "the demo must run without Supabase");
setDemoClock("2026-08-15T22:30:00+03:00");
await reloadCache();

const quiet = process.argv.includes("--quiet");
const app = express();
app.use(express.json());
app.use("/api", staffChatRouter);
const server = app.listen(0);
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/staff`;

// ---------- helpers ----------
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function api(method: string, path: string, body?: unknown): Promise<{ status: number; json: Json }> {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
}
async function ok(method: string, path: string, body?: unknown): Promise<Json> {
  const r = await api(method, path, body);
  assert.ok(r.status < 300, `${method} ${path} -> ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
}
const title = (s: string) => console.log(`\n${"=".repeat(90)}\n${s}\n${"=".repeat(90)}`);
const show = (label: string, t: Json) => {
  const brief = {
    id: t.id, type: t.type, priority: t.priority, zone: t.zone_id, status: t.status,
    assignees: t.assignees.map((a: Json) => `${a.role}:${a.staff_id} ${a.name} (${a.department}) ${a.distance_m ?? "-"} m score ${a.score ?? "-"}`),
    concurrency: t.concurrency, escalated: t.escalated, from_queue: t.from_queue ?? false, channel: t.channel_id ?? null,
  };
  console.log(`${label}:`, JSON.stringify(quiet ? brief : t, null, 2));
};
const workers = (t: Json) => t.assignees.filter((a: Json) => a.role === "worker");
const coordsOf = (t: Json) => t.assignees.filter((a: Json) => a.role === "coordinator");
const freePeople = async (department: string) =>
  (await ok("GET", `/people?department=${department}&on_shift=true&status=liber`)).people.filter((p: Json) => p.available);

await ok("POST", "/reset");

// ---------- a) toilet in food-corner ----------
title("a) Toaletă înfundată în Food Corner -> 1 om de la curățenie, cel mai apropiat liber");
const spotA = { x: 2700, y: 800 };
const cleanersA = await freePeople("curatenie");
const expectedA = cleanersA
  .map((p: Json) => ({ id: p.id, score: walkingMeters(p.last_gps, spotA) - (p.zone_assignment.current_zone_id === "food-corner" ? 60 : 0) }))
  .sort((a: Json, b: Json) => a.score - b.score)[0];
const taskA = await ok("POST", "/tasks", { type: "toaleta", description: "Toaleta de lângă Food Corner e înfundată", ...spotA, severity: 2, reporter_id: "fan:demo-a", source: "fan_report" });
show("task a", taskA);
assert.equal(taskA.zone_id, "food-corner");
assert.equal(taskA.priority, "normal");
assert.equal(taskA.status, "asignat");
assert.equal(workers(taskA).length, 1);
assert.equal(workers(taskA)[0].department, "curatenie");
assert.equal(workers(taskA)[0].staff_id, expectedA.id, "should pick the best-scored (nearest) free cleaner");
assert.ok(taskA.channel_id, "incident channel created on first assignee");

// ---------- b) medical at the Arena ----------
title("b) Urgență medicală la Arena -> 3 medici (prim_ajutor) + 1 securitate + coordonatorul zonei");
const taskB = await ok("POST", "/tasks", { type: "medical", description: "Persoană leșinată în fața scenei, respiră greu", x: 2590, y: 1590, severity: 3, reporter_id: "fan:demo-b", source: "fan_report" });
show("task b", taskB);
assert.equal(taskB.zone_id, "arena");
assert.equal(taskB.priority, "urgent");
const medB = workers(taskB).filter((a: Json) => a.department === "medical");
const secB = workers(taskB).filter((a: Json) => a.department === "securitate");
assert.equal(medB.length, 3, "urgent: top 3 medical");
assert.equal(secB.length, 1, "medical: + nearest securitate");
assert.deepEqual(coordsOf(taskB).map((a: Json) => a.staff_id), ["stf-002"], "the Arena zone coordinator is added");
for (const a of medB) {
  const p = await ok("GET", `/people/${a.staff_id}`);
  assert.ok(p.skills.includes("prim_ajutor"));
  assert.equal(p.status, "ocupat");
}
const chB = await ok("GET", `/channels/${taskB.channel_id}/messages`);
assert.ok(chB.channel.member_ids.includes("fan:demo-b") && chB.channel.member_ids.includes("stf-002"));

// ---------- c) lost child at central-stage ----------
title("c) Copil pierdut la Central Stage -> canal zonă + zone vecine + securitate notificate, securitate asignată");
const taskC = await ok("POST", "/tasks", { type: "copil_pierdut", description: "Băiețel de 6 ani, tricou roșu, se numește Matei", x: 3240, y: 640, severity: 3, reporter_id: "fan:demo-c", source: "fan_report" });
show("task c", taskC);
const neighbours = zones.neighbourZones("central-stage");
console.log("vecinii central-stage:", neighbours);
assert.ok(neighbours.length >= 1);
assert.equal(taskC.priority, "urgent");
for (const ch of ["ch-zone-central-stage", ...neighbours.map((z) => `ch-zone-${z}`), "ch-dept-securitate"]) {
  assert.ok(taskC.notified_channel_ids.includes(ch), `notified ${ch}`);
  const msgs = (await ok("GET", `/channels/${ch}/messages`)).messages;
  assert.ok(msgs.some((m: Json) => m.kind === "system" && m.text.includes("COPIL PIERDUT")), `system message in ${ch}`);
}
assert.ok(workers(taskC).length >= 1 && workers(taskC).every((a: Json) => a.department === "securitate"));

// ---------- d) concurrency ----------
title("d) CONCURENȚĂ: 3 rapoarte în același loc, în același timp, doar 2 oameni de curățenie liberi");
const spotD = { x: 2680, y: 985 }; // Fashion Street
const cleanersD = (await freePeople("curatenie"))
  .map((p: Json) => ({ id: p.id, name: p.name, m: walkingMeters(p.last_gps, spotD) }))
  .sort((a: Json, b: Json) => a.m - b.m);
const keep = cleanersD.slice(0, 2);
const paused = cleanersD.slice(2);
console.log(`setup: rămân liberi doar ${keep.map((p: Json) => `${p.name} (${p.m} m)`).join(", ")}; în pauză: ${paused.map((p: Json) => p.id).join(", ") || "-"}`);
assert.equal(keep.length, 2, "need 2 free cleaners for the scenario");
for (const p of paused) await ok("PATCH", `/people/${p.id}/status`, { status: "pauza" });
const batch: Json[] = await ok("POST", "/tasks/batch", { tasks: [
  { type: "curatenie", description: "Pahare sparte pe alee (1)", ...spotD, severity: 2, reporter_id: "fan:demo-d1", source: "fan_report" },
  { type: "curatenie", description: "Coș de gunoi răsturnat (2)", ...spotD, severity: 2, reporter_id: "fan:demo-d2", source: "fan_report" },
  { type: "curatenie", description: "Băutură vărsată pe jos (3)", ...spotD, severity: 1, reporter_id: "fan:demo-d3", source: "fan_report" },
] });
for (const t of batch) show(`task ${t.id}`, t);
const assignedD = batch.filter((t) => t.status === "asignat");
const loser = batch.find((t) => t.status !== "asignat");
assert.equal(assignedD.length, 2, "2 assigned");
assert.notEqual(workers(assignedD[0])[0].staff_id, workers(assignedD[1])[0].staff_id, "no double booking");
assert.ok(loser, "third task not assigned");
assert.equal(loser.concurrency.conflicted, true);
assert.ok(loser.concurrency.moves >= 1);
assert.equal(loser.status, "in_coada");
assert.ok(assignedD.some((t) => t.concurrency.conflicted), "the second-ranked task also lost its first choice");
const q = await ok("GET", "/queue");
assert.ok(q.tasks.some((t: Json) => t.id === loser.id));
const winner = assignedD[0];
const freed = workers(winner)[0].staff_id;
console.log(`rezolvăm ${winner.id} -> ${freed} se eliberează și ar trebui să preia ${loser.id} din coadă`);
await ok("PATCH", `/tasks/${winner.id}`, { status: "rezolvat", by: freed });
const loserAfter = await ok("GET", `/tasks/${loser.id}`);
show(`task ${loser.id} după rezolvare`, loserAfter);
assert.equal(loserAfter.status, "asignat");
assert.equal(loserAfter.from_queue, true);
assert.equal(workers(loserAfter)[0].staff_id, freed, "taken by the person who was freed");
assert.equal((await ok("GET", `/channels/${winner.channel_id}/messages`)).channel.archived, true, "resolved -> channel archived");
for (const p of paused) await ok("PATCH", `/people/${p.id}/status`, { status: "liber" });

// ---------- e) escalation ----------
title("e) Escaladare: ceasul sare peste N minute -> escalated = true, coordonator adăugat");
setDemoClock(new Date(now().getTime() + (dispatch.ESCALATE_MIN + 1) * 60_000).toISOString());
const escalated = await dispatch.runEscalation();
console.log("escaladate:", escalated.map((t) => t.id).join(", "));
const taskA2 = await ok("GET", `/tasks/${taskA.id}`);
show("task a după escaladare", taskA2);
assert.equal(taskA2.escalated, true);
assert.ok(coordsOf(taskA2).some((a: Json) => a.staff_id === "stf-003"), "Food Corner zone coordinator added");
const taskB2 = await ok("GET", `/tasks/${taskB.id}`);
assert.equal(taskB2.escalated, true);
assert.ok(coordsOf(taskB2).some((a: Json) => a.staff_id === "stf-001"), "zone coordinator already on it -> head coordinator");

// ---------- f) GPS zone change ----------
title("f) GPS: un om trece dintr-o zonă în alta -> zone_history are 2 intrări, canalele se schimbă");
const mover = (await ok("GET", "/people?on_shift=true")).people.find((p: Json) =>
  p.role === "employee" && p.zone_assignment.mode === "location" && p.zone_history.length === 1 && p.zone_assignment.current_zone_id === "berarie-parc");
assert.ok(mover, "a location-mode employee in berarie-parc");
const from = mover.zone_assignment.current_zone_id;
const g = await ok("POST", `/people/${mover.id}/gps`, { x: 2600, y: 1200 }); // Piațeta
console.log(`${mover.name}: ${from} -> ${g.person.zone_assignment.current_zone_id}`, JSON.stringify(g.person.zone_history, null, 1));
assert.equal(g.zone_changed, true);
assert.equal(g.person.zone_assignment.current_zone_id, "piateta");
assert.equal(g.person.zone_history.length, 2);
assert.ok(g.person.zone_history[0].to, "old entry closed");
assert.equal(g.person.zone_history[1].source, "gps");
const oldCh = (await ok("GET", `/channels/ch-zone-${from}/messages`)).channel;
const newCh = (await ok("GET", "/channels/ch-zone-piateta/messages")).channel;
assert.ok(!oldCh.member_ids.includes(mover.id), "left the old zone channel");
assert.ok(newCh.member_ids.includes(mover.id), "joined the new zone channel");

// ---------- g) broadcast ----------
title("g) Anunț pe broadcast de la coordonator, 3 oameni confirmă 'Am citit'; un angajat primește 403");
const msg = await ok("POST", "/channels/ch-broadcast/messages", { author_id: "stf-001", text: "Furtună estimată la 01:00. Pregătiți evacuarea zonelor deschise." });
const readers = ["stf-006", "stf-007", "stf-019"];
for (const r of readers) await ok("POST", `/messages/${msg.id}/read`, { staff_id: r });
const receipts = (await ok("GET", "/broadcast/receipts")).messages.find((m: Json) => m.message_id === msg.id);
const onShiftCount = (await ok("GET", "/people?on_shift=true")).count;
console.log(`citit: ${receipts.read.map((r: Json) => r.name).join(", ")} | NECITIT: ${receipts.not_read_count} oameni, ex. ${receipts.not_read.slice(0, 5).map((r: Json) => r.name).join(", ")}…`);
assert.equal(receipts.read_count, 3);
assert.equal(receipts.not_read_count, onShiftCount - 1 - 3);
assert.ok(!receipts.not_read.some((r: Json) => readers.includes(r.staff_id)));
const forbidden = await api("POST", "/channels/ch-broadcast/messages", { author_id: "stf-006", text: "Pot scrie și eu?" });
console.log("angajat pe broadcast ->", forbidden.status, forbidden.json.error);
assert.equal(forbidden.status, 403);

// ---------- i) incident integration ----------
title("i) Integrare: insertIncident (cum fac raportul din chat / POST /api/incidents / simulatorul) -> sarcină automată");
const inc = await insertIncident({ type: "technical", description: "Boxa din stânga scenei nu mai merge, miros de ars", x: 3300, y: 600, severity: 2, source: "staff", simulated: true });
await new Promise((r) => setTimeout(r, 400));
const taskI = (await ok("GET", "/tasks")).find((t: Json) => t.incident_id === inc.id);
show("task i", taskI);
assert.ok(taskI && taskI.type === "tehnic" && taskI.status === "asignat");
const incRow = memory.incidents.find((x) => x.id === inc.id)!;
console.log("incident:", incRow.status, "->", incRow.assigned_to);
assert.equal(incRow.status, "assigned");
assert.equal(incRow.assigned_to, workers(taskI).map((a: Json) => a.name).join(", "));

// ---------- h) night report ----------
title("h) Raportul de final de noapte");
const report = await ok("GET", "/report/night");
console.log(JSON.stringify({ ...report, tasks: quiet ? `[${report.tasks.length} sarcini]` : report.tasks }, null, 2));
assert.equal(report.totals.tasks, (await ok("GET", "/tasks")).length);
assert.ok(report.totals.resolved >= 1 && report.totals.unresolved >= 1);
assert.ok(report.totals.conflicted >= 1 && report.totals.concurrency_moves >= 1);
assert.ok(report.unresolved.length === report.totals.unresolved);
assert.ok(report.by_department.curatenie && report.by_zone["food-corner"]);
const rowA = report.tasks.find((r: Json) => r.task_id === taskA.id);
assert.ok(rowA.timeline.length >= 3 && rowA.escalated);

// ---------- j) staffing rules ----------
title("j) Câți oameni trimitem, echipe incomplete, prim ajutor vs. urgențe medicale");
await ok("POST", "/reset");
const spotJ = { x: 2590, y: 1590 };
const cleanersJ = await freePeople("curatenie");
const held = cleanersJ[0];
await ok("PATCH", `/people/${held.id}/status`, { status: "pauza" });
const short = await ok("POST", "/tasks", { type: "curatenie", description: "Cioburi pe toată esplanada", ...spotJ, severity: 3, staff_required: cleanersJ.length });
show("echipă incompletă", short);
assert.equal(workers(short).length, cleanersJ.length - 1, "everyone free goes");
assert.equal(short.status, "asignat");
assert.equal(short.staff_still_needed, 1);
assert.ok((await ok("GET", "/queue")).tasks.some((t: Json) => t.id === short.id), "a short team keeps its place in the queue");
await ok("PATCH", `/people/${held.id}/status`, { status: "liber" }); // back from the break -> joins the team
const full = await ok("GET", `/tasks/${short.id}`);
assert.equal(full.staff_still_needed, 0);
assert.equal(workers(full).length, cleanersJ.length);
assert.ok(!(await ok("GET", "/queue")).tasks.some((t: Json) => t.id === short.id), "complete team -> out of the queue");
await ok("POST", "/reset");
const light = await ok("POST", "/tasks", { type: "medical", description: "Zgârietură la genunchi", ...spotJ, severity: 1, staff_required: 1 });
assert.deepEqual(light.required_departments, [], "first aid: any department");
for (const description of ["Sângerează la cap", "Posibilă FRACTURĂ la mână", "Persoană leșinată"]) {
  const t = await ok("POST", "/tasks", { type: "medical", description, ...spotJ, severity: description.startsWith("Persoană") ? 3 : 1, staff_required: 1 });
  assert.deepEqual(t.required_departments, ["medical"], description);
  assert.ok(workers(t)[0].department === "medical", `${description}: medical staff only`);
}
const custom = await ok("POST", "/tasks", { type: "altele", description: "Mutat bariere", ...spotJ, staff_required: 2, required_departments: ["securitate", "tehnic"], required_skills: [] });
assert.equal(workers(custom).length, 2);
assert.ok(workers(custom).every((a: Json) => ["securitate", "tehnic"].includes(a.department)));
assert.equal((await api("POST", "/tasks", { type: "altele", description: "x", staff_required: 0 })).status >= 400, true);
const incJ = await insertIncident({ type: "security", description: "Gard căzut", ...spotJ, severity: 2, source: "staff", simulated: true, staff_required: 2 });
await new Promise((r) => setTimeout(r, 400));
assert.equal(workers((await ok("GET", "/tasks")).find((t: Json) => t.incident_id === incJ.id)).length, 2, "staff_required works on incidents too");

// ---------- l) reporter self-assignment + manual assignment ----------
title("l) Raportorul primește cazul dacă e potrivit; fără om liber: preia / deleagă, apoi rezolvă");
await ok("POST", "/reset");
const cleanersL = (await freePeople("curatenie"))
  .map((p: Json) => ({ ...p, m: walkingMeters(p.last_gps, spotJ) }))
  .sort((a: Json, b: Json) => a.m - b.m);
const inReach = cleanersL.filter((p: Json) => p.m <= dispatch.QUEUE_MAX_M);
assert.ok(inReach.length >= 2, "need 2 cleaners within reach");
const reporterL = inReach[inReach.length - 1]; // not the nearest, so only the new rule picks them
const own = await ok("POST", "/tasks", { type: "curatenie", description: "Suc vărsat", ...spotJ, reporter_id: reporterL.id });
assert.deepEqual(workers(own).map((a: Json) => a.staff_id), [reporterL.id], "eligible reporter gets their own report");
assert.equal(own.reporter_name, reporterL.name);
const again = await ok("POST", "/tasks", { type: "curatenie", description: "Încă un suc", ...spotJ, reporter_id: reporterL.id });
assert.notEqual(workers(again)[0]?.staff_id, reporterL.id, "a busy reporter doesn't get a second case");
await ok("POST", "/reset");
const guard = (await freePeople("securitate"))[0];
const other = await ok("POST", "/tasks", { type: "curatenie", description: "Cioburi", ...spotJ, reporter_id: guard.id });
assert.equal(workers(other)[0].department, "curatenie", "a reporter from another department doesn't get it");
await ok("POST", "/reset");
await ok("POST", `/people/${reporterL.id}/gps`, { x: 60, y: 60 });
const farM = walkingMeters({ x: 60, y: 60 }, spotJ);
assert.ok(farM > dispatch.QUEUE_MAX_M, `the far spot is really far (${farM} m)`);
const far = await ok("POST", "/tasks", { type: "curatenie", description: "Văzut pe cameră", ...spotJ, reporter_id: reporterL.id });
assert.notEqual(workers(far)[0].staff_id, reporterL.id, "a reporter too far away doesn't get it");

await ok("POST", "/reset");
for (const p of await freePeople("curatenie")) await ok("PATCH", `/people/${p.id}/status`, { status: "pauza" });
const assignInc = async (incidentId: string, body: Json) => {
  const r = await fetch(`${base.replace("/staff", "")}/incidents/${incidentId}/assign`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, json: (await r.json()) as Json };
};
const incL = await insertIncident({ type: "cleanliness", description: "Gunoi răsturnat", ...spotJ, severity: 1, source: "staff", simulated: true, reporter_id: guard.id });
await new Promise((r) => setTimeout(r, 400));
const waiting = (await ok("GET", "/tasks")).find((t: Json) => t.incident_id === incL.id);
assert.equal(waiting.status, "in_coada");
assert.equal(waiting.reporter_name, guard.name);
const [g1, g2] = await freePeople("securitate");
const onBreak = await assignInc(incL.id, { staff_id: cleanersL[0].id, by: "stf-001" });
assert.equal(onBreak.status, 409, "someone on a break can't be picked");
const race = await Promise.all([g1, g2].map((p: Json) => assignInc(incL.id, { staff_id: p.id, by: p.id })));
console.log("două preluări simultane ->", race.map((r) => `${r.status} ${r.json.error ?? ""}`).join(" | "));
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409], "one place, one winner");
const taken = race.find((r) => r.status === 200)!.json;
assert.equal(workers(taken).length, 1);
assert.equal(taken.staff_still_needed, 0);
assert.ok(!(await ok("GET", "/queue")).tasks.some((t: Json) => t.id === taken.id), "out of the queue");
assert.equal(memory.incidents.find((i) => i.id === incL.id)!.status, "assigned");
assert.equal((await ok("GET", `/people/${workers(taken)[0].staff_id}`)).active_task_ids.length, 1);
await dispatch.resolveTaskByIncident(incL.id, workers(taken)[0].staff_id);
const doneL = await ok("GET", `/tasks/${taken.id}`);
assert.equal(doneL.resolved_by_name, workers(taken)[0].name);

// Delegating to the coordinator who already supervises the case turns them into a worker.
for (const p of (await ok("GET", "/people?on_shift=true&status=liber")).people.filter((q: Json) => q.role === "employee")) await ok("PATCH", `/people/${p.id}/status`, { status: "pauza" });
const incU = await insertIncident({ type: "lost_person", description: "Fetiță pierdută", ...spotJ, severity: 3, source: "staff", simulated: true });
await new Promise((r) => setTimeout(r, 400));
const urgent = (await ok("GET", "/tasks")).find((t: Json) => t.incident_id === incU.id);
assert.equal(urgent.status, "in_coada");
const coordL = coordsOf(urgent)[0];
const delegated = (await assignInc(incU.id, { staff_id: coordL.staff_id, by: "stf-001" })).json;
assert.equal(delegated.assignees.filter((a: Json) => a.staff_id === coordL.staff_id).length, 1);
assert.deepEqual(workers(delegated).map((a: Json) => a.staff_id), [coordL.staff_id]);
assert.equal(delegated.staff_still_needed, 2, "the rest of the urgent team is still missing");
assert.ok((await ok("GET", "/queue")).tasks.some((t: Json) => t.id === delegated.id));

// Server restart: the incident is still there, its task is not.
await ok("POST", "/reset");
const rebuilt = await assignInc(incU.id, { staff_id: g1.id, by: g1.id });
assert.equal(rebuilt.status, 200, JSON.stringify(rebuilt.json));
assert.equal(rebuilt.json.incident_id, incU.id);
assert.equal((await assignInc(incL.id, { staff_id: g2.id, by: g2.id })).status, 409, "a resolved incident can't be taken");

// ---------- k) crowd watch ----------
title("k) Aglomerație: măsurată de camere -> incident asignat automat; prezisă -> alertă cu 'Trimite echipa'");
await ok("POST", "/reset");
const { runCrowdWatch, dispatchForecastAlert } = await import("../signals/crowd.ts");
const { alertsMemory } = await import("../signals/engine.ts");
// Stand-in for the Python prediction server: people per m² on two 3 × 3 cell blocks, per horizon.
const snapFile = JSON.parse(readFileSync(new URL("../../../../data/cameras/snapshot.json", import.meta.url), "utf8"));
const ids = Object.keys(snapFile.densitate_celule_m2);
const block = (id: string) => { const [r, c] = id.slice(1).split("c").map(Number); return [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => `r${r + i}c${c + j}`)); };
const solid = ids.filter((id) => block(id).every((b) => b in snapFile.densitate_celule_m2));
const A = block(solid[0]), B = block(solid[solid.length - 1]);
let scene: Record<string, { a: number; b: number; sursa: string }> = {};
const fake = createServer((req, res) => {
  const s = scene[new URL(req.url!, "http://x").searchParams.get("plus")!];
  res.end(JSON.stringify({ ...snapFile, camere: [], predictie: { sursa: s.sursa }, densitate_celule_m2: Object.fromEntries(ids.map((id) => [id, A.includes(id) ? s.a : B.includes(id) ? s.b : 1])) }));
});
await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
env.forecastUrl = `http://127.0.0.1:${(fake.address() as { port: number }).port}`;
const crowd = () => memory.incidents.filter((i) => i.type === "crowd" && i.source === "ai_alert");
const openAlerts = () => alertsMemory.filter((a) => a.kind === "crowd_forecast" && a.status !== "resolved");
const all = (a: number, b: number, sursa = "live") => ({ a, b, sursa });

scene = { 0: all(6, 2, "plan"), 10: all(2, 2), 20: all(2, 2), 30: all(2, 2) };
await runCrowdWatch();
assert.equal(crowd().length, 0, "without a camera reading nobody is sent automatically");
scene = { 0: all(6, 2), 10: all(6, 3), 20: all(6, 5.5), 30: all(6, 6) };
await runCrowdWatch();
await runCrowdWatch();
await new Promise((r) => setTimeout(r, 400));
assert.equal(crowd().length, 1, "one incident per place, not one per run");
const crowdTask = (await ok("GET", "/tasks")).find((t: Json) => t.incident_id === crowd()[0].id);
show("sarcină din camere", crowdTask);
assert.equal(crowdTask.type, "aglomeratie");
assert.equal(workers(crowdTask).filter((w: Json) => w.department === "securitate").length, 3);
assert.equal(openAlerts().length, 1, "the predicted place is only an alert");
assert.match(openAlerts()[0].message, /~20 min/);
const alertId = openAlerts()[0].id;
const sent = await Promise.all([dispatchForecastAlert(alertId), dispatchForecastAlert(alertId)]);
assert.equal(sent.filter(Boolean).length, 1, "pressing twice sends one team");
await new Promise((r) => setTimeout(r, 400));
assert.equal(workers((await ok("GET", "/tasks")).find((t: Json) => t.incident_id === sent.find(Boolean)!.id)).length, 3);
scene[0] = all(6, 6);
await runCrowdWatch();
assert.equal(crowd().length, 2, "the forecast came true, but a team is already there");
assert.equal(openAlerts().length, 0);
fake.close();

server.close();
console.log("\n✅ staff demo: all scenarios passed");
process.exit(0);
