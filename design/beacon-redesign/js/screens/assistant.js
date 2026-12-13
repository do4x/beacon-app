// Tab 4, Asistent: the staff copilot. Ask about tasks, colleagues, messages and crowds, or let it act: report an
// incident, send a message, close a task, take a break. Port of AssistantScreen.js. In the app the answers come from
// Claude with tools (apps/server/src/staff/assistant.ts); here a small rule-based responder reads and changes the
// same prototype state, and its receipts keep the server's shape {tool, ok, summary, task_id?, channel_id?}.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef } = window.preactHooks;
  const { Icon, Notice, Screen, Kicker } = B;
  const A = B.actions;

  B.Screens = B.Screens || {};
  const data = () => window.BEACON_DATA || {}; // read on use: the capture can be replaced

  const COPY = {
    introTitle: 'Cu ce te pot ajuta, {firstName}?',
    placeholder: 'Întreabă sau cere ceva…',
    newConversation: 'Conversație nouă',
    openAction: 'Deschide',
    timeout: 'Asistentul a răspuns prea greu. Încearcă din nou.',
  };
  const copy = () => ({ ...COPY, ...(data().assistant?.copy || {}) });
  const UNAVAILABLE = () => data().assistant?.unavailable || 'Asistentul AI nu e disponibil';
  const UNAVAILABLE_NOTICE = () => data().assistant?.unavailableNotice || 'Asistentul nu e pornit pe server: lipsește cheia ANTHROPIC_API_KEY. Restul aplicației merge normal.';
  const OFF_REPLY = () => data().assistant?.serverReplyWhenOff || `${UNAVAILABLE()} (lipsește ANTHROPIC_API_KEY pe server).`;
  // The server's "no API key" mode, kept for the port: B.actions.setAssistantOffline(true), or open with ?ai=off.
  const offline = (s) => s.assistantOffline ?? /[?&]ai=off\b/.test(window.location?.search || '');

  // ================================================================== small helpers
  const norm = (t = '') => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[„”“"«»]/g, ' ').replace(/\s+/g, ' ').trim();
  const bare = (t = '') => ` ${norm(t).replace(/[^a-z0-9]+/g, ' ').trim()} `; // " a b c ": whole-word tests
  const cap = (t = '') => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const trunc = (t = '', n = 80) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '').replace(/[\s,.;:–-]+$/, '')}…`);
  const quote = (t = '') => `„${String(t).trim().replace(/[.\s]+$/, '')}”`;
  const joinRo = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} și ${a[a.length - 1]}`);
  // No emoji in the UI: the server's channel names and receipt summaries start with one (an alarm light, a pin).
  const clean = (t = '') => String(t).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '');
  const stripLead = (name = '') => String(name).replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const first = (name) => B.firstName(name || '');
  const fem = (p) => /a$/i.test(first(p?.name));
  // "lui Vlad", "Simonei", "Andreei", "Biancăi": who you write to, in Romanian.
  const dat = (name) => {
    const f = first(name);
    if (!/a$/i.test(f)) return `lui ${f}`;
    if (/ea$/i.test(f)) return `${f.slice(0, -1)}i`;
    if (/[cg]a$/i.test(f)) return `${f.slice(0, -1)}ăi`;
    return `${f.slice(0, -1)}ei`;
  };
  // "Simonei Stoica", "lui Vlad Lungu": the full name when the first name alone is not enough.
  const datFull = (name = '') => {
    const rest = String(name).trim().split(/\s+/).slice(1).join(' ');
    return rest ? `${dat(name)} ${rest}` : dat(name);
  };
  const sameFirst = (s, p) => (s?.ops?.people || []).some((x) => x.id !== p.id && x.id !== s.meId && norm(first(x.name)) === norm(first(p.name)));
  const dative = (s, p) => (sameFirst(s, p) ? datFull(p.name) : dat(p.name));
  const fmtM = (m) => B.dist(m).join(' ');
  const pxToM = () => data().meta?.pxToM ?? 0.338;
  const walkM = (a, b) => (a && b && a.x != null && b.x != null ? Math.round(Math.hypot(a.x - b.x, a.y - b.y) * pxToM() * 1.25) : null);
  const taskLabel = (t) => `${B.kindMeta(t.type).label} · ${t.zone_name}`;
  // Receipts are one line: "Promenada Est (Str. Emil Costinescu)" -> "Promenada Est" (the answer above has it whole).
  const shortLabel = (t) => `${B.kindMeta(t.type).label} · ${String(t.zone_name || '').replace(/\s*\([^)]*\)\s*$/, '') || t.zone_name}`;
  const person = (s, id) => B.sel.person(s, id);
  const nameOf = (s, id) => (id === 'system' ? 'Sistem' : person(s, id)?.name ?? id);

  // Task type -> the department that takes it (the dispatcher's routing).
  const DEPT_OF = { medical: 'medical', securitate: 'securitate', copil_pierdut: 'securitate', aglomeratie: 'securitate', toaleta: 'curatenie', curatenie: 'curatenie', tehnic: 'tehnic', bar_logistica: 'bar_logistica' };
  const deptName = (id) => B.deptMeta(id).name;
  // After a name the team is a plain word, as in the server's answers: "Simona Stoica (medical, 309 m)".
  const deptWord = (id) => deptName(id).toLowerCase();
  const roleName = (p) => (p?.role === 'coordinator' ? (fem(p) ? 'coordonatoare' : 'coordonator') : deptWord(p?.department));
  const DEPT_WORDS = [
    ['medical', /\bmedic|medical|paramedic|prim ajutor/],
    ['securitate', /securit|\bpaza\b|\bagent/],
    ['curatenie', /curaten|\bmenaj/],
    ['bar_logistica', /\bbar(ul)?\b|logistic/],
    ['tehnic', /tehnic|electrician|\bsunet/],
    ['coordonare', /coordonator/],
  ];
  const deptIn = (n) => DEPT_WORDS.find(([, re]) => re.test(n))?.[0] ?? null;

  function statusWord(p) {
    if (!p) return '';
    if (p.on_shift === false || p.status === 'offline') return 'în afara turei';
    const f = fem(p);
    return { liber: f ? 'liberă' : 'liber', ocupat: f ? 'ocupată' : 'ocupat', pauza: 'în pauză' }[p.status] ?? p.status;
  }
  const isFree = (p) => p.on_shift !== false && p.status === 'liber' && p.available !== false && (p.active_task_ids?.length ?? 0) < (p.capacity ?? 1);

  // ------------------------------------------------------------------ channels
  const channels = (s) => Object.values(s.channels || {});
  const dmWith = (s, id) => channels(s).find((c) => c.kind === 'dm' && c.member_ids?.length === 2 && c.member_ids.includes(s.meId) && c.member_ids.includes(id)) ?? null;
  const taskOfChannel = (s, c) => s.ops.tasks.find((t) => t.channel_id === c.id || (c.task_id && t.id === c.task_id)) ?? null;
  // "🚨 tsk-012 · medical · Central Stage" (a channel whose task is not in the capture) -> "Medical · Central Stage".
  const incName = (name) => {
    const parts = stripLead(clean(name)).split(' · ').map((x) => x.trim()).filter(Boolean);
    if (/^tsk-\d+$/i.test(parts[0] || '')) parts.shift();
    if (parts[0] && B.KIND[parts[0]]) parts[0] = B.KIND[parts[0]].label;
    return parts.join(' · ') || 'fără nume';
  };

  // How a channel reads in a sentence: "chatul incidentului", "Vlad Lungu", "zona Central Stage".
  function chLabel(s, c) {
    if (!c) return 'conversație';
    if (c.kind === 'broadcast') return 'anunțuri';
    if (c.kind === 'dm') {
      const others = (c.member_ids || []).filter((id) => id !== s.meId);
      return others.length === 1 ? nameOf(s, others[0]) : stripLead(clean(c.name)) || 'grup';
    }
    if (c.kind === 'incident') {
      // "Chatul incidentului" only for the task I am on now; any other incident by its kind and zone, so a
      // coordinator on two incidents never reads two identical lines.
      const t = taskOfChannel(s, c);
      if (t && t.id === B.sel.task(s)?.id) return 'chatul incidentului';
      return `incidentul ${t ? taskLabel(t) : incName(c.name)}`;
    }
    if (c.kind === 'department') return `echipa ${stripLead(clean(c.name))}`;
    return `zona ${stripLead(clean(c.name))}`;
  }

  // ------------------------------------------------------------------ places: zones and points of interest
  // Words too generic to name a place on their own ("Punct medical", "Toalete — Arena", "Acces Rapid Est").
  const STOP = new Set(['nibiru', 'medical', 'punct', 'principal', 'rapid', 'dinspre', 'potabila', 'toalete', 'central', 'acces', 'statia', 'stand', 'ursus']);
  function inPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const centroidOf = (poly) => (poly?.length ? { x: poly.reduce((a, p) => a + p[0], 0) / poly.length, y: poly.reduce((a, p) => a + p[1], 0) / poly.length } : null);
  function zoneOf(x, y) {
    const zones = data().zones || [];
    const hit = zones.find((z) => z.polygon?.length && inPoly(x, y, z.polygon));
    if (hit) return hit;
    let best = null;
    for (const z of zones) {
      const c = z.centroid ?? centroidOf(z.polygon);
      if (!c) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (!best || d < best.d) best = { z, d };
    }
    return best?.z ?? null;
  }
  const poiName = (name) => String(name).replace(/\s+[—–-]\s+/g, ' · ');

  // Every name a place answers to ("Food Corner", "Berăria", "Parcul Planetelor"), longest wins. Aliases shared by two
  // places are dropped, except that a zone keeps a name it shares with points inside it ("Arena").
  let index = null;
  let indexFor = null;
  function placeIndex() {
    const D = data();
    if (index && indexFor === D) return index;
    const out = [];
    // The full name ("KFC" too), its parts ("Food Corner" of "Bar — Food Corner (nord)") and its distinctive words.
    const names = (name, e, seps) => {
      const full = bare(name).trim();
      if (full.length >= 3) out.push({ ...e, alias: full });
      for (const part of name.split(seps)) {
        const a = bare(part).trim();
        if (a !== full && a.length >= 5 && !STOP.has(a)) out.push({ ...e, alias: a });
      }
      for (const w of full.split(' ')) if (w !== full && w.length >= 5 && !STOP.has(w)) out.push({ ...e, alias: w });
    };
    for (const z of D.zones || []) {
      const c = z.centroid ?? centroidOf(z.polygon);
      if (c) names(z.name, { kind: 'zone', key: `z:${z.id}`, label: z.name, x: Math.round(c.x), y: Math.round(c.y), zone_id: z.id }, /\s*(?:&|\(|\)|,|—)\s*/);
    }
    for (const p of D.pois || []) {
      if (p.x == null || p.y == null) continue;
      names(p.name, { kind: 'poi', key: `p:${p.id}`, label: poiName(p.name), x: p.x, y: p.y, zone_id: zoneOf(p.x, p.y)?.id ?? null, category: p.category, poi: p }, /\s*(?:—|–|\(|\)|,)\s*/);
    }
    const owners = {};
    for (const e of out) (owners[e.alias] ??= new Set()).add(e.key);
    index = out.filter((e) => {
      const keys = [...owners[e.alias]];
      if (keys.length === 1) return true;
      const zones = keys.filter((k) => k.startsWith('z:'));
      return zones.length === 1 && e.kind === 'zone';
    });
    indexFor = D;
    return index;
  }
  // The place a phrase names, or null. Single words also match their Romanian endings ("Berăria" ~ "berărie").
  function locate(phrase) {
    const w = bare(phrase);
    const toks = w.trim().split(' ');
    let best = null;
    for (const e of placeIndex()) {
      let hit = w.includes(` ${e.alias} `);
      if (!hit && !e.alias.includes(' ') && e.alias.length >= 5) {
        const stem = e.alias.slice(0, Math.max(5, e.alias.length - 2));
        hit = toks.some((t) => t.startsWith(stem) && t.length >= e.alias.length - 1 && t.length <= e.alias.length + 3);
      }
      if (!hit) continue;
      const score = e.alias.length + (e.kind === 'zone' ? 0.5 : 0);
      if (!best || score > best.score) best = { ...e, score };
    }
    return best;
  }
  const AT_ME = /\b(langa|la|de) mine\b|\baici\b|unde sunt\b|pozitia mea|locul meu/;

  // ------------------------------------------------------------------ people named in a phrase
  // Romanian datives: "lui Vlad", "Simonei", "Andreei", "Biancăi".
  function nameForms(part) {
    const f = new Set([part]);
    if (part.endsWith('ea')) f.add(`${part.slice(0, -1)}i`);
    else if (/[cg]a$/.test(part)) f.add(`${part.slice(0, -1)}ai`);
    else if (part.endsWith('a')) f.add(`${part.slice(0, -1)}ei`);
    return f;
  }
  // Best match first; ties go to people close to me (my incident, a direct chat, my zone, my department).
  function findPeople(s, phrase) {
    const w = bare(phrase);
    const toks = w.trim().split(' ');
    const me = B.sel.me(s);
    const task = B.sel.task(s);
    const out = [];
    for (const p of s.ops.people) {
      const parts = norm(p.name).split(/\s+/);
      const firstHit = toks.some((t) => nameForms(parts[0]).has(t));
      const lastHit = (min) => parts.slice(1).some((part) => part.length >= min && toks.some((t) => nameForms(part).has(t)));
      let score = 0;
      if (w.includes(` ${parts.join(' ')} `) || (firstHit && lastHit(3))) score = 3; // "Simona Stoica", "Simonei Stoica"
      else if (firstHit) score = 2;
      else if (lastHit(4)) score = 1;
      if (!score) continue;
      const near = task?.assignees?.some((a) => a.staff_id === p.id) ? 4 : dmWith(s, p.id) ? 3 : p.zone_name === me?.zone_name ? 2 : p.department === me?.department ? 1 : 0;
      out.push({ p, score, near });
    }
    return out.sort((a, b) => b.score - a.score || b.near - a.near);
  }
  const ambiguous = (found) => found.length > 1 && found[0].score < 3 && found[1].score === found[0].score && found[1].near === found[0].near;

  // ------------------------------------------------------------------ what a report is about
  const KINDS = [
    ['copil_pierdut', /\b(copil|copilul|fetita|baiat|baietel|minor)/, /pierd|ratac|cauta|disparut|nu (isi|si) (mai )?gas/],
    ['medical', /lesin|inconstient|nu respira|sange|sanger|taiet|ranit|accident|lovit|cazut|fractur|entorsa|criza|convulsi|alergi|deshidrat|\brau\b|\bmedic\b|ambulant|durere|arsur|vomit|insolat|infarct/],
    ['securitate', /bataie|\bbat\b|agresiv|violent|furt|\bfura|scandal|cearta|conflict|amenint|\barma\b|cutit|hartui|incendiu|\bfoc\b|\bfum\b|suspect/],
    ['aglomeratie', /aglomer|imbulzeal|inghesu|coada mare|se imping|busculad/],
    ['toaleta', /toalet|\bwc\b|cabin|infundat/],
    ['curatenie', /murdar|gunoi|mizerie|deseu|pahare sparte|varsat|alunec|\bcos(uri)?\b|\bvoma\b/],
    ['tehnic', /lumin|curent|electric|sunet|\bboxa|laser|generator|prelungitor|stalp|ecran|cablu|scurtcircuit|wi-?fi|retea/],
    ['bar_logistica', /\bbar(ul)?\b|gheata|apa plata|\bbere\b|stoc|bax|pahare|marfa|livrare/],
  ];
  const URGENT = /lesin|inconstient|nu respira|sange|convulsi|infarct|\bgrav|urgent|bataie|violent|\barma\b|cutit|incendiu|\bfoc\b|\bfum\b|lovit(ura)? la cap|nu raspunde/;
  const kindOf = (nd) => KINDS.find(([, re, also]) => re.test(nd) && (!also || also.test(nd)))?.[0] ?? 'altele';
  const reportParts = (q) => {
    // (A lookahead, not \b: "ă" is not a word character for JS regexes.)
    const desc = q.replace(/^\s*(raporteaz[ăa]|raportez|semnaleaz[ăa]|semnalez|raport)(?=[\s:,.!-]|$)\s*[:,.!-]?\s*/i, '').replace(/^(o|un|niște|niste)\s+/i, '').replace(/[.!?\s]+$/, '').trim();
    const nd = norm(desc);
    const type = kindOf(nd);
    return { desc, nd, type, urgent: type === 'copil_pierdut' || URGENT.test(nd), place: AT_ME.test(nd) ? null : locate(nd) };
  };

  // ------------------------------------------------------------------ state changes the responder needs
  // Open (or create) the direct conversation with someone without leaving the current tab (A.dm navigates).
  if (!A.dmChannel) {
    A.dmChannel = (otherId) => {
      const s = B.getState();
      const found = dmWith(s, otherId);
      if (found) return found.id;
      const id = `dm-${[s.meId, otherId].sort().join('-')}`;
      B.setState((x) => ({ channels: { ...x.channels, [id]: { id, kind: 'dm', name: '', member_ids: [x.meId, otherId], archived: false, created_at: B.nowIso() } }, messages: { ...x.messages, [id]: x.messages[id] || [] } }));
      return id;
    };
  }
  if (!A.setAssistantOffline) A.setAssistantOffline = (on = true) => B.setState({ assistantOffline: !!on });

  const patchPerson = (id, patch) => B.setState((s) => ({ ops: { ...s.ops, people: s.ops.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) } }));

  // A report "la Food Corner" is filed at that place (B.actions.report's `at`), not where I stand.
  const filing = null; // kept for the glow logic below: filing no longer moves me
  function fileReport(args, place) {
    return A.report(place ? { ...args, at: { x: place.x, y: place.y } } : args);
  }

  // An answer that waits for an action: returned at once with a pending receipt, patched in place when it settles.
  let rseq = 0;
  function patchTurn(rid, patch, tries = 0) {
    const turn = (B.getState().assistant?.turns || []).find((t) => t.rid === rid);
    if (!turn) {
      if (tries < 30) setTimeout(() => patchTurn(rid, patch, tries + 1), 100);
      return;
    }
    const next = typeof patch === 'function' ? patch(turn) : patch;
    B.setState((s) => ({ assistant: { ...s.assistant, turns: s.assistant.turns.map((t) => (t.rid === rid ? { ...t, ...next } : t)) } }));
  }
  function settle(rid, promise, done) {
    Promise.resolve(promise)
      .then((r) => done(r, null), (e) => done(null, e || new Error('eșuat')))
      .then((patch) => patch && patchTurn(rid, patch));
  }

  // ================================================================== the responder
  function ctxOf(s, q) {
    return { s, q: String(q || '').trim(), n: norm(q), me: B.sel.me(s), task: B.sel.task(s), mine: B.sel.myTasks(s) };
  }

  // ---------------------------------------------------------------- tasks
  function oneTask(c, t) {
    const role = B.sel.roleOn(t, c.s.meId);
    const urgent = t.priority === 'urgent';
    const head = role === 'coordinator'
      ? `Supervizezi un incident${urgent ? ' urgent' : ''}: **${taskLabel(t)}**, ${quote(t.description)}.`
      : `Ai o sarcină${urgent ? ' urgentă' : ' activă'}: **${taskLabel(t)}**, ${quote(t.description)}.`;
    const r = role === 'worker' ? B.sel.route(c.s, t) : null;
    const dist = r ? ` Ești la **${fmtM(r.m)}** pe jos, cam ${r.min} min.` : '';
    const others = t.assignees.filter((a) => a.staff_id !== c.s.meId);
    const workers = others.filter((a) => a.role === 'worker').map((a) => `${a.name} (${[deptWord(a.department), a.distance_m != null && fmtM(a.distance_m)].filter(Boolean).join(', ')})`);
    const coords = others.filter((a) => a.role === 'coordinator').map((a) => a.name);
    const team = [workers.length ? `${role === 'coordinator' ? 'Pe caz' : 'Cu tine'}: ${joinRo(workers)}.` : '', coords.length ? `Coordonează ${joinRo(coords)}.` : ''].filter(Boolean).join(' ');
    return `${head}${dist}${team ? `\n${team}` : ''}`;
  }

  function mine(c) {
    const { me } = c;
    if (!c.mine.length) {
      const tail = me.on_shift === false || me.status === 'offline'
        ? 'Ești în afara turei.'
        : me.status === 'pauza'
          ? 'Ești în pauză, așa că dispecerul te sare până revii.'
          : `Ești ${statusWord(me)} în ${me.zone_name}; dispecerul îți trimite automat cea mai apropiată sarcină.`;
      return { text: `Nu ai nicio sarcină acum. ${tail}` };
    }
    if (c.mine.length === 1) return { text: oneTask(c, c.mine[0]), refs: [{ icon: 'task', label: 'Deschide sarcina', task_id: c.mine[0].id }] };
    const rows = c.mine.slice(0, 5).map((t) => {
      const role = B.sel.roleOn(t, c.s.meId);
      const r = role === 'worker' ? B.sel.route(c.s, t) : null;
      return `- **${taskLabel(t)}**${t.priority === 'urgent' ? ', urgentă' : ''}${t.escalated ? ', escaladată' : ''} · ${role === 'coordinator' ? 'supervizezi' : r ? fmtM(r.m) : 'pe jos'}`;
    });
    return { text: `Ai ${B.deN(c.mine.length, 'sarcină deschisă', 'sarcini deschise')}:\n${rows.join('\n')}`, refs: [{ icon: 'task', label: 'Deschide prima', task_id: c.mine[0].id }] };
  }

  function done(c) {
    const n = c.me.stats?.tasks_done ?? 0;
    const open = c.mine.filter((t) => B.sel.roleOn(t, c.s.meId) === 'worker').length;
    const head = n ? `Ai rezolvat **${B.deN(n, 'sarcină', 'sarcini')}** în tura asta.` : 'N-ai rezolvat încă nicio sarcină în tura asta.';
    return { text: `${head}${open ? ` Mai ai ${open === 1 ? 'una deschisă' : `${open} deschise`}.` : ''}` };
  }

  function active(c) {
    const open = c.s.ops.tasks
      .filter((t) => t.status !== 'rezolvat')
      .sort((a, b) => (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) || b.created_at.localeCompare(a.created_at));
    if (!open.length) return { text: 'Nu e nicio sarcină activă acum.' };
    const urg = open.filter((t) => t.priority === 'urgent').length;
    const esc = open.filter((t) => t.escalated).length;
    const queued = open.filter((t) => t.status === 'in_coada').length;
    const rows = open.slice(0, 5).map((t) => {
      const w = t.assignees.filter((a) => a.role === 'worker').length;
      const flags = [t.priority === 'urgent' && 'urgentă', t.escalated && 'escaladată'].filter(Boolean).join(', ');
      return `- **${taskLabel(t)}**${flags ? `, ${flags}` : ''} · ${t.status === 'in_coada' ? 'în coadă' : B.deN(w, 'om', 'oameni')}`;
    });
    const more = open.length > 5 ? `\nȘi încă ${open.length - 5}.` : '';
    return { text: `Sunt **${B.deN(open.length, 'sarcină activă', 'sarcini active')}**: ${urg} ${urg === 1 ? 'urgentă' : 'urgente'}, ${esc} ${esc === 1 ? 'escaladată' : 'escaladate'}, ${queued ? `${queued} în coadă` : 'niciuna în coadă'}.\n${rows.join('\n')}${more}` };
  }

  function queue(c) {
    const list = (c.s.ops.queue || []).map((id) => c.s.ops.tasks.find((t) => t.id === id)).filter(Boolean);
    if (!list.length) return { text: 'Coada e goală: fiecare sarcină deschisă are pe cineva asignat.' };
    const waits = (t) => {
      const ago = B.ago(t.created_at);
      return ago === 'acum' ? 'abia a intrat' : `așteaptă de ${ago.replace(/^acum /, '')}`;
    };
    const rows = list.slice(0, 5).map((t) => `- **${taskLabel(t)}**${t.priority === 'urgent' ? ', urgentă' : ''} · ${waits(t)}`);
    return { text: `În coadă ${list.length === 1 ? 'e o sarcină' : `sunt ${list.length} sarcini`}: nu e nimeni liber în echipa potrivită. O ia primul care se eliberează.\n${rows.join('\n')}` };
  }

  function night(c) {
    const tasks = c.s.ops.tasks;
    const done = tasks.filter((t) => t.status === 'rezolvat');
    const open = tasks.filter((t) => t.status !== 'rezolvat');
    const esc = tasks.filter((t) => t.escalated).length;
    const mins = done.map((t) => (t.resolved_at ? (new Date(t.resolved_at) - new Date(t.created_at)) / 60000 : 0)).filter((m) => m > 0);
    const avg = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null;
    const by = {};
    for (const t of open) {
      const d = DEPT_OF[t.type] ?? 'altele';
      by[d] ??= { open: 0, urgent: 0 };
      by[d].open += 1;
      if (t.priority === 'urgent') by[d].urgent += 1;
    }
    const rows = Object.entries(by)
      .sort((a, b) => b[1].urgent - a[1].urgent || b[1].open - a[1].open)
      .map(([d, v]) => `- ${d === 'altele' ? 'Altele' : deptName(d)}: ${B.deN(v.open, 'deschisă', 'deschise')}${v.urgent ? `, ${v.urgent} ${v.urgent === 1 ? 'urgentă' : 'urgente'}` : ''}`);
    const queued = c.s.ops.queue?.length ?? 0;
    const head = `Pe scurt: **${B.deN(tasks.length, 'sarcină', 'sarcini')}** în seara asta, ${done.length} ${done.length === 1 ? 'rezolvată' : 'rezolvate'}, ${open.length} ${open.length === 1 ? 'deschisă' : 'deschise'}, ${esc} ${esc === 1 ? 'escaladată' : 'escaladate'}.${avg ? ` O rezolvare durează în medie **${avg} min**.` : ''}`;
    return { text: `${head}${rows.length ? `\nDeschise pe echipe:\n${rows.join('\n')}` : ''}\n${queued ? `În coadă: ${queued}.` : 'Coada e goală.'}` };
  }

  function route(c) {
    const { s, me } = c;
    const place = /sarcin|incident|\bcaz/.test(c.n) ? null : locate(c.n);
    if (place && me?.last_gps) {
      const m = walkM(me.last_gps, place);
      return { text: `Până la **${place.label}** ai cam **${fmtM(m)}** pe jos, ${B.walkMin(m)} min.`, refs: [{ icon: 'map', label: 'Vezi pe hartă', tab: 'map' }] };
    }
    const t = c.task;
    if (!t) return { text: 'Spune-mi unde vrei să ajungi, de exemplu „Cum ajung la NIBIRU Arena?”.' };
    const r = B.sel.route(s, t);
    if (!r) return { text: `Sarcina de la ${t.zone_name} nu are o locație exactă. Întreabă în chatul incidentului.`, refs: [{ icon: 'chat', label: 'Deschide chatul', channel_id: t.channel_id }] };
    return { text: `Până la **${t.zone_name}** ai **${fmtM(r.m)}** pe jos, cam ${r.min} min. Traseul merge pe alei și ocolește zonele aglomerate.`, refs: [{ icon: 'navigate', label: 'Vezi traseul', tab: 'map' }] };
  }

  function team(c) {
    const t = c.task;
    if (!t) return { text: 'Nu ești pe niciun incident acum.' };
    const rows = t.assignees
      .filter((a) => a.staff_id !== c.s.meId)
      .map((a) => {
        const p = person(c.s, a.staff_id);
        return `- **${a.name}**, ${a.role === 'coordinator' ? roleName(p ?? { role: 'coordinator', name: a.name }) : deptWord(a.department)}${a.role === 'worker' && a.distance_m != null ? ` · ${fmtM(a.distance_m)}` : ''}`;
      });
    if (!rows.length) return { text: `Pe **${taskLabel(t)}** ești singur deocamdată.` };
    return { text: `Pe **${taskLabel(t)}** mai sunt:\n${rows.join('\n')}`, refs: t.channel_id ? [{ icon: 'chat', label: 'Deschide chatul', channel_id: t.channel_id }] : [] };
  }

  // ---------------------------------------------------------------- actions (they change state)
  function report(c) {
    const { desc, nd, type, urgent, place } = reportParts(c.q);
    if (desc.length < 3) return { text: 'Ce s-a întâmplat și unde? De exemplu: „Raportează: toaletă înfundată la Food Corner”.' };
    const dept = DEPT_OF[type];
    const label = B.kindMeta(type).label;
    const rid = `as${++rseq}`;
    // "Trimit" while the task is being created, "Am trimis" once it exists.
    const introOf = (verb) => `${verb} raportul: **${label}${urgent ? ', urgent' : ''}**, ${place ? `la ${place.label}` : 'la poziția ta'}.`;
    const intro = introOf('Am trimis');
    const how = dept ? ` Dispecerul îl dă celui mai apropiat coleg liber de la ${deptName(dept)}.` : ' Dispecerul îl dă celui mai apropiat coleg liber.';
    const sos = urgent && (type === 'medical' || /incendiu|\bfoc\b|\bfum\b|\barma\b|cutit/.test(nd)) ? '\nDacă e pericol de viață, sună la **112**.' : '';
    settle(rid, fileReport({ type, description: cap(desc), urgent }, place), (t, err) => {
      if (err || !t) return { actions: [{ tool: 'create_task', ok: false, summary: 'Sarcina nu s-a creat: încearcă din nou' }] };
      const w = t.assignees?.find((a) => a.role === 'worker');
      const co = t.assignees?.find((a) => a.role === 'coordinator');
      const other = w && dept && w.department !== dept ? `De la ${deptName(dept)} nu e nimeni liber, așa că merge ` : 'Merge ';
      const who = !w
        ? 'Nu e nimeni liber acum, așa că sarcina așteaptă în coadă: o ia primul coleg care se eliberează.'
        : w.staff_id === B.getState().meId
          ? `Ți-a fost asignată ție, la ${fmtM(w.distance_m)} pe jos.`
          : `${other}**${w.name}** (${deptWord(w.department)}), ${fmtM(w.distance_m)} pe jos, cam ${B.walkMin(w.distance_m)} min.${co ? ` Coordonează ${co.name}.` : ''}`;
      return { text: `${intro}\n${who}${sos}`, actions: [{ tool: 'create_task', ok: true, summary: `Sarcină creată: ${shortLabel(t)}`, task_id: t.id, channel_id: t.channel_id }] };
    });
    return { rid, text: `${introOf('Trimit')}${how}${sos}`, actions: [{ tool: 'create_task', ok: true, pending: true, summary: 'Se creează sarcina…' }] };
  }

  function resolve(c) {
    const t = c.mine.find((x) => B.sel.roleOn(x, c.s.meId) === 'worker') ?? c.task;
    if (!t) return { text: 'Nu ai nicio sarcină deschisă de închis.' };
    const lead = B.sel.roleOn(t, c.s.meId) === 'coordinator';
    const rid = `as${++rseq}`;
    settle(rid, A.resolve(t), (r, err) => {
      if (err) return { text: `N-am putut închide **${taskLabel(t)}**. Încearcă din nou.`, actions: [{ tool: 'resolve_task', ok: false, summary: 'Sarcina nu s-a închis: încearcă din nou' }] };
      const me = B.sel.me(B.getState());
      const after = !lead && me?.status === 'liber' ? `\nEști din nou ${statusWord(me)}: dispecerul îți poate trimite altă sarcină.` : '';
      const text = lead
        ? `Gata, am închis incidentul **${taskLabel(t)}**. Echipa e liberă din nou, iar chatul e arhivat.`
        : `Gata, am închis **${taskLabel(t)}**. Coordonatorul e anunțat, iar chatul incidentului e arhivat.${after}`;
      return { text, actions: [{ tool: 'resolve_task', ok: true, summary: `Sarcină rezolvată: ${shortLabel(t)}`, task_id: t.id }] };
    });
    return { rid, text: lead ? `Închid incidentul **${taskLabel(t)}** și eliberez echipa.` : `Închid **${taskLabel(t)}** și anunț coordonatorul.`, actions: [{ tool: 'resolve_task', ok: true, pending: true, summary: 'Se închide sarcina…' }] };
  }

  function setStatus(c, want) {
    const { me } = c;
    const worker = c.mine.find((t) => B.sel.roleOn(t, c.s.meId) === 'worker');
    if (want === 'pauza') {
      if (me.status === 'pauza') return { text: 'Ești deja în pauză. Când revii, spune-mi „Revin la lucru”.' };
      A.setStatus('pauza');
      const co = worker?.assignees.find((a) => a.role === 'coordinator');
      const keep = worker ? `\nSarcina **${taskLabel(worker)}** rămâne a ta: spune-i ${co ? dat(co.name) : 'coordonatorului'} dacă n-o mai poți duce.` : '';
      return { text: `Gata, ești în pauză. Dispecerul nu-ți mai trimite sarcini până revii.${keep}`, actions: [{ tool: 'set_my_status', ok: true, summary: `Stare schimbată: ${B.STATUS.pauza.label}` }] };
    }
    const next = (me.active_task_ids?.length ?? 0) >= (me.capacity ?? 1) ? 'ocupat' : 'liber';
    if (me.status === next) return { text: next === 'liber' ? `Ești deja ${statusWord(me)}. Dispecerul îți trimite automat cea mai apropiată sarcină.` : 'Ai încă o sarcină deschisă, așa că rămâi ocupat până o închizi.' };
    A.setStatus(next);
    const f = fem(me);
    return {
      text: next === 'liber' ? `Bine ai revenit! Ești ${f ? 'liberă' : 'liber'} și primești din nou sarcini.` : `Ai revenit, dar ai încă o sarcină deschisă, așa că ești ${f ? 'ocupată' : 'ocupat'} până o închizi.`,
      actions: [{ tool: 'set_my_status', ok: true, summary: `Stare schimbată: ${B.STATUS[next].label}` }],
    };
  }

  // "Trimite-i lui Vlad că întârzii", "Scrie pe canalul sarcinii: am ajuns", "Anunță echipa că …".
  // The direct conversation with someone, opened (or created) without leaving this tab.
  const dmTarget = (s, p) => {
    const id = A.dmChannel(p.id);
    return { ch: B.getState().channels[id], verb: `i-am scris ${dative(s, p)}`, sum: `Mesaj trimis: ${p.name}` };
  };
  // Two or three people answer to the name: list them, offer each as a tap, remember what was asked.
  const pickOne = (found, ask) => ({
    names: joinRo(found.slice(0, 3).map((r) => `${r.p.name} (${roleName(r.p)})`)),
    refs: found.slice(0, 3).map((r) => ({ icon: 'person', label: r.p.name, ask: ask(r.p) })),
    ids: found.slice(0, 3).map((r) => r.p.id),
  });

  function sendTarget(c, head) {
    const { s, me, task } = c;
    const dm = (p) => dmTarget(s, p);
    if (/\banunt(uri|ul)?\b|toata lumea|tuturor|\btoti\b/.test(head)) {
      const ch = s.channels[B.BROADCAST_ID] ?? channels(s).find((x) => x.kind === 'broadcast');
      return ch ? { ch, verb: 'am trimis anunțul', sum: 'Anunț trimis: toată echipa' } : { say: 'Nu găsesc canalul de anunțuri.' };
    }
    if (/sarcin|incident|\bcaz/.test(head) || (/echip/.test(head) && task && !deptIn(head))) {
      const ch = task?.channel_id ? s.channels[task.channel_id] : null;
      return ch ? { ch, verb: 'am scris în chatul incidentului', sum: 'Mesaj trimis: chatul incidentului' } : { say: 'Nu ești pe niciun incident deschis, deci n-am unde scrie.' };
    }
    if (/\bzon/.test(head)) {
      const zid = me.zone_assignment?.current_zone_id;
      const ch = channels(s).find((x) => x.kind === 'zone' && (x.zone_id === zid || stripLead(x.name) === me.zone_name));
      return ch ? { ch, verb: `am scris pe canalul zonei ${me.zone_name}`, sum: `Mesaj trimis: zona ${me.zone_name}` } : { say: `Nu găsesc canalul zonei ${me.zone_name}.` };
    }
    const dept = deptIn(head);
    if (dept && dept !== 'coordonare' && /echip|departament|colegilor|canal/.test(head)) {
      const ch = channels(s).find((x) => x.kind === 'department' && x.department === dept);
      return ch ? { ch, verb: `am scris echipei ${deptName(dept)}`, sum: `Mesaj trimis: echipa ${deptName(dept)}` } : { say: `Nu găsesc canalul echipei ${deptName(dept)}.` };
    }
    if (/coordonator/.test(head)) {
      if (/coordonatorilor/.test(head) && me.role === 'coordinator') {
        const ch = channels(s).find((x) => x.kind === 'dm' && (x.member_ids?.length ?? 0) > 2 && /coordonator/.test(norm(x.name)));
        if (ch) return { ch, verb: 'am scris coordonatorilor', sum: 'Mesaj trimis: coordonatorii' };
      }
      const a = task?.assignees?.find((x) => x.role === 'coordinator' && x.staff_id !== me.id);
      const p = (a && person(s, a.staff_id)) || s.ops.people.find((x) => x.role === 'coordinator' && x.id !== me.id && (x.coordinator_zone_ids || []).includes(me.zone_assignment?.current_zone_id));
      if (p) return dm(p);
    }
    const found = findPeople(s, head).filter((r) => r.p.id !== me.id);
    if (!found.length) return { say: 'Nu găsesc pe nimeni cu numele ăsta. Spune-mi numele complet sau canalul: chatul incidentului, zona, echipa.' };
    if (ambiguous(found)) return { choose: found };
    return dm(found[0].p);
  }

  function send(c) {
    const m = c.q.match(/^([\s\S]*?)(?::|\s(?:că|ca)\s)([\s\S]+)$/i);
    if (!m) return null;
    let body = m[2].trim().replace(/^[„"“]+|[”"“]+$/g, '').trim();
    if (!body) return { text: 'Ce să scriu?' };
    body = cap(body);
    if (/[\p{L}\p{N}]$/u.test(body)) body += '.';
    const tgt = sendTarget(c, norm(m[1]));
    if (tgt.say) return { text: tgt.say };
    if (tgt.choose) {
      const one = pickOne(tgt.choose, (p) => p.name);
      return { text: `Am găsit mai mulți: ${one.names}. Cui îi scriu?`, refs: one.refs, followUp: { kind: 'send', body, ids: one.ids } };
    }
    return deliver(c, tgt, body);
  }

  // Post the message where the target says, with the server's rules (broadcast for coordinators, no archived
  // chats, members only), and return its receipt.
  function deliver(c, tgt, body) {
    const { s, me } = c;
    const { ch } = tgt;
    const fail = (why, text) => ({ text, actions: [{ tool: 'send_message', ok: false, summary: `Mesaj netrimis: ${why}` }] });
    if (ch.kind === 'broadcast' && me.role !== 'coordinator') return fail('doar coordonatorii scriu anunțuri', 'Pe anunțuri scriu doar coordonatorii. Pot să-i trimit mesajul coordonatorului tău, dacă vrei.');
    if (ch.archived) return fail('chatul e arhivat', 'Incidentul e închis, iar chatul lui e arhivat. Scrie-i direct cuiva din echipă.');
    if (!B.sel.isMember(ch, me.id)) return fail('nu ești în canal', `Nu ești în ${chLabel(s, ch)}, așa că nu pot scrie acolo.`);
    A.send(ch.id, body);
    return { text: `Gata, ${tgt.verb}: „${body}”`, actions: [{ tool: 'send_message', ok: true, summary: tgt.sum, channel_id: ch.id }] };
  }

  // ---------------------------------------------------------------- messages
  const KIND_RANK = { incident: 0, broadcast: 1, dm: 2, zone: 3, department: 4 };
  function unread(c) {
    const { s } = c;
    const mineCh = c.task?.channel_id;
    const rank = (x) => (x.id === mineCh ? -1 : KIND_RANK[x.kind] ?? 9); // my incident first, then announcements, DMs…
    const list = B.sel.myChannels(s)
      .filter((x) => x.unread > 0 && !x.archived)
      .sort((a, b) => rank(a) - rank(b) || (b.last_message?.created_at ?? '').localeCompare(a.last_message?.created_at ?? ''));
    if (!list.length) return { text: 'Nu ai mesaje necitite. Ești la zi.' };
    const total = list.reduce((n, x) => n + x.unread, 0);
    const group = (x) => x.kind !== 'dm' || (x.member_ids?.length ?? 0) > 2; // a group DM names who wrote
    const rows = list.slice(0, 5).map((x) => {
      const last = (s.messages[x.id] || []).filter((m) => m.author_id !== s.meId && m.kind !== 'system').pop() ?? x.last_message;
      const who = last && group(x) && last.author_id !== 'system' ? `${first(nameOf(s, last.author_id))}: ` : '';
      return `- **${cap(chLabel(s, x))}**${x.unread > 1 ? ` (${x.unread})` : ''}${last ? ` · ${who}${quote(trunc(clean(last.text), 54))}` : ''}`;
    });
    const more = list.length > 5 ? `\nȘi încă ${list.length - 5}.` : '';
    const top = list[0];
    const open = top.id === mineCh
      ? 'Deschide chatul incidentului'
      : top.kind === 'broadcast'
        ? 'Deschide anunțurile'
        : top.kind === 'dm' && !group(top)
          ? `Deschide conversația cu ${first(chLabel(s, top))}`
          : `Deschide ${top.kind === 'incident' ? 'incidentul' : 'conversația'}`;
    return { text: `Ai **${B.deN(total, 'mesaj necitit', 'mesaje necitite')}** în ${list.length === 1 ? 'o conversație' : `${list.length} conversații`}:\n${rows.join('\n')}${more}`, refs: [{ icon: 'chat', label: open, channel_id: top.id }] };
  }

  function summary(c) {
    const { s, me } = c;
    let ch = c.task?.channel_id ? s.channels[c.task.channel_id] : null;
    if (!ch) ch = B.sel.myChannels(s).find((x) => x.kind === 'incident' && !x.archived) ?? null;
    if (!ch) return { text: 'Nu ești pe niciun incident deschis, deci nu am ce chat să rezum.' };
    const t = taskOfChannel(s, ch);
    const label = t ? `**${taskLabel(t)}** (${quote(t.description)})` : `**${stripLead(clean(ch.name))}**`;
    const msgs = (s.messages[ch.id] || []).filter((m) => m.kind !== 'system');
    const refs = [{ icon: 'chat', label: 'Deschide chatul', channel_id: ch.id }];
    if (!msgs.length) return { text: `Pe ${label} n-a scris nimeni încă, sunt doar mesajele sistemului.`, refs };
    const span = Math.max(0, B.minsBetween(msgs[0].created_at, msgs[msgs.length - 1].created_at));
    const latest = new Map();
    for (const m of msgs) if (m.author_id !== me.id) latest.set(m.author_id, m);
    const rows = [...latest.values()]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 4)
      .map((m) => `- **${first(nameOf(s, m.author_id))}**, ${B.clockTime(m.created_at)}: ${quote(trunc(clean(m.text), 96))}`);
    const n = B.sel.unreadIn(s, ch.id);
    const head = `Pe scurt, pe ${label}: ${B.deN(msgs.length, 'mesaj', 'mesaje')}${span ? ` în ${span} min` : ''}. Cel mai nou de la fiecare:`;
    return { text: `${head}\n${rows.join('\n')}${n ? `\nAi ${B.deN(n, 'mesaj necitit', 'mesaje necitite')} acolo.` : ''}`, refs };
  }

  function announcements(c) {
    const { s, me } = c;
    const list = (s.messages[B.BROADCAST_ID] || []).filter((m) => m.kind !== 'system');
    if (!list.length) return { text: 'Nu e niciun anunț în seara asta.' };
    const open = list.filter((m) => m.author_id !== me.id && !m.read_by?.[me.id]);
    const members = s.channels[B.BROADCAST_ID]?.member_ids?.length ?? 0;
    const rows = list.slice(-3).reverse().map((m) => {
      const seen = Object.keys(m.read_by || {}).length;
      const tail = me.role === 'coordinator' && members ? ` · citit de ${seen} din ${members}` : !m.read_by?.[me.id] && m.author_id !== me.id ? ' · neconfirmat' : '';
      return `- **${first(nameOf(s, m.author_id))}**, ${B.clockTime(m.created_at)}: ${quote(trunc(clean(m.text), 96))}${tail}`;
    });
    const head = open.length ? `Ai ${open.length === 1 ? 'un anunț neconfirmat' : `${open.length} anunțuri neconfirmate`}. Ultimele:` : 'Le-ai confirmat pe toate. Ultimele:';
    return { text: `${head}\n${rows.join('\n')}`, refs: [{ icon: 'megaphone', label: 'Deschide anunțurile', channel_id: B.BROADCAST_ID }] };
  }

  // ---------------------------------------------------------------- people and places
  function free(c) {
    const { s, me } = c;
    const dept = deptIn(c.n);
    const place = AT_ME.test(c.n) ? null : locate(c.n);
    const origin = place ?? me?.last_gps;
    const near = place ? `lângă ${place.label}` : 'lângă tine';
    const from = place ? `de ${place.label}` : 'de tine';
    const pool = s.ops.people.filter((p) => p.id !== me.id && (dept === 'coordonare' ? p.role === 'coordinator' : p.role !== 'coordinator') && (!dept || p.department === dept));
    const ranked = pool.filter(isFree).map((p) => ({ p, m: walkM(p.last_gps, origin) })).sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9));
    if (!ranked.length) {
      const busy = pool.filter((p) => p.on_shift !== false).map((p) => ({ p, m: walkM(p.last_gps, origin) })).sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9));
      const b0 = busy[0];
      const t = b0 && (b0.p.active_task_ids || []).map((id) => s.ops.tasks.find((x) => x.id === id)).find(Boolean);
      const closest = b0 ? `\nCel mai aproape ${from} e ${b0.p.name}, ${statusWord(b0.p)}${t ? ` pe ${taskLabel(t)}` : ''}, la ${fmtM(b0.m)}.` : '';
      return { text: `Nimeni${dept ? ` de la ${deptName(dept)}` : ''} nu e liber acum. Ce raportezi intră în coadă și o ia primul care se eliberează.${closest}` };
    }
    const top = ranked.slice(0, 3);
    const rows = top.map(({ p, m }) => `- **${p.name}**${dept ? '' : `, ${deptWord(p.department)}`} · ${fmtM(m)}, ${B.walkMin(m)} min`);
    const lead = top.length === 1 ? `Singurul liber${dept ? ` de la ${deptName(dept)}` : ''}, ${near}:` : `${dept ? `De la ${deptName(dept)}, cei` : 'Cei'} mai aproape ${from}, liberi acum:`;
    const mineDept = !dept && !place && me?.department && me.role !== 'coordinator' && !ranked.some((r) => r.p.department === me.department) ? `\nDe la ${deptName(me.department)} nu e nimeni liber acum.` : '';
    return { text: `${lead}\n${rows.join('\n')}${mineDept}`, refs: [{ icon: 'chat', label: `Scrie-i ${dative(s, top[0].p)}`, dm: top[0].p.id }] };
  }

  const HEAT_LABEL = { risc: 'risc de aglomerare', monitor: 'de monitorizat', plin: 'plin', aerisit: 'aerisit', liber: 'liber' };
  function hotZones() {
    const by = new Map();
    for (const h of data().heat?.hotspots || []) {
      if (h?.x == null || h.max == null) continue;
      const z = zoneOf(h.x, h.y);
      const key = z?.id ?? `${h.x},${h.y}`;
      if (!by.has(key) || by.get(key).max < h.max) by.set(key, { ...h, zone: z });
    }
    return [...by.values()].sort((a, b) => b.max - a.max);
  }
  function crowd(c) {
    const { me } = c;
    const zs = hotZones();
    if (!zs.length) return { text: 'Nu am date de densitate acum.' };
    const top = zs[0];
    const name = top.zone?.name ?? 'centrul festivalului';
    // A landmark people know ("lângă KFC"), unless it only repeats the zone's name.
    const poi = (data().pois || [])
      .filter((p) => p.x != null && ['venue', 'experience', 'music_spot', 'food', 'entrance'].includes(p.category) && !bare(p.name).includes(bare(name)))
      .map((p) => ({ p, d: Math.hypot(p.x - top.x, p.y - top.y) }))
      .filter((x) => x.d < 160)
      .sort((a, b) => a.d - b.d)[0]?.p;
    const label = HEAT_LABEL[B.heatClass(top.max)];
    let text = `Cel mai aglomerat e la **${name}**${poi ? `, lângă ${poiName(poi.name)}` : ''}: **${B.num(top.max, 1)} pers/m²**, ${label}.`;
    const next = zs.slice(1, 4).map((z) => `${z.zone?.name ?? 'o zonă'} (${B.num(z.max, 1)})`);
    if (next.length) text += `\nUrmează ${joinRo(next)}.`;
    const t = c.task;
    const dTask = t && t.x != null ? walkM(t, top) : null;
    const dMe = walkM(me?.last_gps, top);
    if (dTask != null && dTask < 120) text += `\nSarcina ta e chiar acolo, la ${fmtM(dTask)} de vârf: intră pe la margine, nu prin mulțime.`;
    else if (dMe != null) text += `\nE la ${fmtM(dMe)} de tine.`;
    return { text, refs: [{ icon: 'map', label: 'Vezi pe hartă', tab: 'map', heat: true }] };
  }

  function personInfo(c, p) {
    const t = (p.active_task_ids || []).map((id) => c.s.ops.tasks.find((x) => x.id === id)).find(Boolean);
    const d = walkM(c.me?.last_gps, p.last_gps);
    return {
      text: `**${p.name}** (${roleName(p)}) e ${statusWord(p)}${t ? `, pe **${taskLabel(t)}**` : ''}. E în ${p.zone_name}${d != null ? `, la ${fmtM(d)} de tine` : ''}.`,
      refs: [{ icon: 'chat', label: `Scrie-i ${dative(c.s, p)}`, dm: p.id }],
    };
  }
  const POI_CATS = [
    ['facility_toilet', /toalet|\bwc\b/],
    ['facility_water', /\bapa\b|sa bea/],
    ['facility_medical', /spital|punct(ul)? medical|cort(ul)? medical|prim ajutor/],
    ['facility_bar', /\bbar(ul)?\b/],
    ['entrance', /intrare|iesire|\bacces|poarta/],
    ['facility_info', /\binfo|help ?desk|informati|politi|jandarm/],
    ['transport', /autobuz|transport/],
  ];
  function where(c) {
    const { s, me } = c;
    const m = c.n.match(/(?:unde (?:e|este|gasesc|se afla)|ce face|e liber[a]?|este liber[a]?|cel mai apropiat|cea mai apropiata)\s+(.*)$/);
    const tail = (m?.[1] ?? c.n).replace(/\?/g, ' ').trim();
    const found = findPeople(s, tail).filter((r) => r.p.id !== me.id);
    if (found.length && found[0].score >= 2) {
      if (ambiguous(found)) {
        const one = pickOne(found, (p) => `Unde e ${p.name}?`);
        return { text: `Am găsit mai mulți: ${one.names}. Pe cine cauți?`, refs: one.refs };
      }
      return personInfo(c, found[0].p);
    }
    const cat = POI_CATS.find(([, re]) => re.test(tail))?.[0];
    if (cat && me?.last_gps) {
      const best = (data().pois || []).filter((p) => p.category === cat && p.x != null).map((p) => ({ p, m: walkM(me.last_gps, p) })).sort((a, b) => a.m - b.m)[0];
      if (best) return { text: `Cel mai aproape: **${poiName(best.p.name)}**, la ${fmtM(best.m)} pe jos, cam ${B.walkMin(best.m)} min.`, refs: [{ icon: 'map', label: 'Vezi pe hartă', tab: 'map' }] };
    }
    const place = locate(tail);
    if (place && me?.last_gps) {
      const d = walkM(me.last_gps, place);
      const z = place.kind === 'poi' && place.zone_id ? (data().zones || []).find((x) => x.id === place.zone_id) : null;
      return { text: `**${place.label}** e la ${fmtM(d)} de tine, cam ${B.walkMin(d)} min pe jos${z ? `, în ${z.name}` : ''}.`, refs: [{ icon: 'map', label: 'Vezi pe hartă', tab: 'map' }] };
    }
    // "Unde e Gigel?": nobody and nothing by that name. Examples from the night itself.
    if (m && tail) {
      const mate = c.task?.assignees?.find((a) => a.staff_id !== me.id)?.name ?? s.ops.people.find((p) => p.id !== me.id && p.zone_name === me.zone_name)?.name;
      const zone = (data().zones || []).find((z) => z.name && z.name !== me.zone_name)?.name;
      const eg = [mate, zone].filter(Boolean).map((x) => `„${x}”`);
      return { text: `Nu găsesc pe nimeni cu numele ăsta și niciun loc pe hartă.${eg.length ? ` Încearcă numele complet, de exemplu ${eg.join(' sau ')}.` : ' Încearcă numele complet.'}` };
    }
    return null;
  }

  function schedule(c) {
    const ev = (data().schedule?.events || []).filter((e) => e.starts_at && e.ends_at);
    if (!ev.length) return { text: 'Nu am programul la îndemână acum.' };
    const now = B.now();
    const at = (e, k) => new Date(e[k]).getTime();
    const place = locate(c.n);
    const venueZone = (e) => {
      const p = (data().pois || []).find((x) => x.id === e.venue_poi_id);
      return p?.x != null ? zoneOf(p.x, p.y)?.id : null;
    };
    const pick = place ? ev.filter((e) => venueZone(e) === place.zone_id || bare(e.venue).includes(bare(place.label).replace(/^ nibiru /, ' '))) : ev;
    const main = (e) => (/arena|central stage/i.test(e.venue) ? 0 : 1);
    const live = pick.filter((e) => at(e, 'starts_at') <= now && now < at(e, 'ends_at')).sort((a, b) => main(a) - main(b));
    const next = pick.filter((e) => at(e, 'starts_at') > now).sort((a, b) => at(a, 'starts_at') - at(b, 'starts_at')).slice(0, 3);
    const venue = (e) => String(e.venue).replace(/^NIBIRU\s+/, '');
    const who = (e) => (!e.artist || bare(e.venue).includes(bare(e.artist)) ? e.title : e.artist); // "Laser show", not the venue
    const on = (e) => `${/stage|arena/i.test(e.venue) ? 'pe' : 'la'} ${venue(e)}`;
    let text = live.length
      ? `Acum: ${joinRo(live.slice(0, 3).map((e) => `**${who(e)}** ${place ? '' : `${on(e)} `}(până la ${B.clockTime(e.ends_at)})`))}.`
      : `Acum nu e nimic în program${place ? ` la ${place.label}` : ''}.`;
    if (next.length) text += `\nUrmează: ${joinRo(next.map((e) => `${who(e)} (${B.clockTime(e.starts_at)}${place ? '' : `, ${venue(e)}`})`))}.`;
    // The printed programme can be stale: an announcement wins ("Delia urcă la 23:45, nu la 23:30").
    const bc = (c.s.messages[B.BROADCAST_ID] || []).filter((m) => m.kind !== 'system').reverse();
    const changed = [...live, ...next].map((e) => bc.find((m) => bare(m.text).includes(bare(e.artist)))).find(Boolean);
    if (changed) {
      const q = quote(trunc(clean(changed.text), 110));
      text += `\nAtenție, din anunțuri: ${q}${q.endsWith('…”') ? '' : '.'}`;
    }
    return { text };
  }

  // ---------------------------------------------------------------- small talk
  // A message to someone close to me (a teammate on my incident, else my latest direct chat), by a name that
  // finds exactly them.
  const example = (c) => {
    const t = c.task?.assignees?.find((a) => a.staff_id !== c.s.meId && a.role === 'worker');
    const d = channels(c.s).find((x) => x.kind === 'dm' && x.member_ids?.length === 2 && x.member_ids.includes(c.s.meId));
    const id = t?.staff_id ?? d?.member_ids.find((x) => x !== c.s.meId);
    const p = id ? person(c.s, id) : null;
    if (p) return `„Trimite-i ${dative(c.s, p)} că ajung în 5 minute”`;
    const zone = (data().zones || []).find((z) => z.name && z.name !== c.me?.zone_name)?.name;
    return zone ? `„Raportează: toaletă înfundată la ${zone}”` : '„Raportează: toaletă înfundată lângă mine”';
  };
  const help = (c) => ({
    text: `Te pot ajuta cu:\n- **Sarcini**: ce ai de făcut, cine e pe caz, traseul\n- **Colegi**: cine e liber lângă tine, unde e cineva\n- **Mesaje**: ce n-ai citit, rezumatul chatului de incident, anunțurile\n- **Acțiuni**: raportez un incident, trimit un mesaj, închid sarcina, te pun în pauză\nÎncearcă: ${example(c)}.`,
  });
  const hello = (c) => ({ text: /ce (mai )?faci/.test(c.n) ? `Bine, mersi! Sunt aici, ${first(c.me?.name)}. Cu ce te ajut?` : `Salut, ${first(c.me?.name)}! Cu ce te ajut?` });
  const thanks = (c) => ({ text: /^(mersi|multumesc|ms|merci)/.test(c.n) ? 'Cu plăcere. Sunt aici dacă mai ai nevoie.' : 'Bine. Sunt aici dacă mai ai nevoie.' });
  const fallback = (c) => ({
    text: `Nu sunt sigur ce vrei să fac. Întreabă-mă de sarcini, colegi liberi, mesaje necitite sau aglomerație, ori cere-mi să acționez, de exemplu: ${example(c)}.`,
  });

  // Order matters: actions with free text first (a message may mention anything), then the narrow questions.
  const INTENTS = [
    { id: 'send', status: 'Trimit mesajul…', run: send, test: (n) => /^(trimite|trimit|scrie|spune|zi|transmite|anunta|posteaza|da-i|mesaj (catre|pentru|lui)|fa un anunt)/.test(n) && /(:|\sca\s)/.test(n) },
    { id: 'night', status: 'Adun cifrele nopții…', run: night, test: (n) => /raport(ul)? (de|pe|din) (noapte|tura|seara)|raportul de noapte|bilant|statistic/.test(n) },
    { id: 'report', status: 'Creez sarcina…', run: report, test: (n) => /^(raporteaza|raportez|semnaleaza|semnalez)\b|^raport\s*:/.test(n) },
    { id: 'back', status: 'Îți schimb starea…', run: (c) => setStatus(c, 'liber'), test: (n) => /\b(revin|ma intorc|m-am intors|gata (cu )?pauza|(ies|am iesit) din pauza|termin(at)? pauza|sunt (din nou |iar )?(liber|libera|disponibil)|pune-ma (pe )?liber|scoate-ma din pauza)\b/.test(n) },
    { id: 'pause', status: 'Îți schimb starea…', run: (c) => setStatus(c, 'pauza'), test: (n) => /\b(intru|merg|plec|iau|ma duc|trec|pune-ma)\b.*\bpauz|^pauza\b/.test(n) },
    { id: 'resolve', status: 'Închid sarcina…', run: resolve, test: (n) => !/^(ce|cate|cine|cand|cum)\b/.test(n) && /\b(am rezolvat|am terminat|am inchis|gata cu|rezolvat[aă]?)\b/.test(n) },
    { id: 'summary', status: 'Citesc chatul incidentului…', run: summary, test: (n) => /\b(rezum|rezumat|pe scurt|ce s-a (scris|zis|vorbit|intamplat))/.test(n) && /(chat|incident|canal|\bcaz|conversat|echip)/.test(n) },
    { id: 'unread', status: 'Citesc mesajele…', run: unread, test: (n) => /necitit|mesaje noi|am mesaje|ce mesaje|cine mi-a scris|mi-a scris cineva/.test(n) },
    { id: 'free', status: 'Caut colegi liberi…', run: free, test: (n) => /cine (e|este|mai e|sunt) (liber|disponibil)|colegi liberi|oameni liberi|cine poate (veni|ajuta|prelua)|cine e (cel mai )?aproape/.test(n) },
    { id: 'crowd', status: 'Verific densitatea…', run: crowd, test: (n) => /aglomer|densitat|inghesu|imbulzeal|multime|cel mai plin/.test(n) },
    { id: 'queue', status: 'Verific coada…', run: queue, test: (n) => /\bcoad/.test(n) },
    { id: 'route', status: 'Calculez traseul…', run: route, test: (n) => /cum ajung|traseu|drumul|cat (am )?de mers|cat de departe/.test(n) },
    { id: 'team', status: 'Mă uit în echipă…', run: team, test: (n) => /cine (e|mai e|este|mai vine|vine) (cu mine|pe caz|pe incident|pe sarcin)|echipa mea|cine mai vine/.test(n) },
    { id: 'done', status: 'Mă uit în sarcinile tale…', run: done, test: (n) => /(cate|cite) sarcini (am|ai) (rezolvat|terminat|inchis)|ce am rezolvat/.test(n) },
    { id: 'active', status: 'Mă uit în sarcinile active…', run: active, test: (n) => /sarcini(le)? active|ce sarcini avem|toate sarcinile|incidente(le)? (active|deschise)|ce incidente/.test(n) },
    { id: 'mine', status: 'Mă uit în sarcinile tale…', run: mine, test: (n) => /sarcin|ce am de facut|ce trebuie sa fac|\btask/.test(n) },
    { id: 'announce', status: 'Citesc anunțurile…', run: announcements, test: (n) => /\banunt/.test(n) },
    { id: 'schedule', status: 'Verific programul…', run: schedule, test: (n) => /cine canta|ce canta|program|concert|line-?up|cand (urca|canta|incepe)|ce urmeaza pe/.test(n) },
    { id: 'where', status: 'Caut pe hartă…', run: where, test: (n) => /\b(unde (e|este|gasesc|se afla)|ce face|e liber[a]?|cel mai apropiat|cea mai apropiata)\b/.test(n) },
    { id: 'help', status: 'Mă gândesc…', run: help, test: (n) => /ce (poti|stii) (face|sa faci)|\bajutor\b|\bhelp\b|cum functionezi/.test(n) },
    { id: 'hello', status: 'Mă gândesc…', run: hello, test: (n) => /^(salut|buna|hei|hey|neata|servus|ziua buna|ce (mai )?faci)\b/.test(n) && n.length < 30 },
    { id: 'thanks', status: 'Mă gândesc…', run: thanks, test: (n) => /^(mersi|multumesc|ms|merci|super|perfect|ok|bine)\b/.test(n) && n.length < 28 },
  ];
  const detect = (n) => INTENTS.find((i) => i.test(n)) ?? null;
  const statusFor = (q) => detect(norm(q))?.status ?? 'Mă gândesc…';

  // The responder (store.js calls it from B.actions.ask): { text, actions, refs? }. Actions are the server's
  // receipts; refs are links to the screens the answer is about (open the task, the chat, the map).
  B.assistantAnswer = function assistantAnswer(q, state) {
    const s = state || B.getState();
    // The conversation was cleared (another account, a new conversation) while this answer was on its way: the
    // store still appends it, so it comes back marked and the screen drops it.
    const turns = s.assistant?.turns || [];
    const asked = turns[turns.length - 1];
    if (state && (asked?.role !== 'user' || asked.text !== String(q).trim())) {
      setTimeout(dropStale, 0);
      return { text: '', actions: [], stale: true };
    }
    return respond(s, q);
  };
  function dropStale() {
    if (!(B.getState().assistant?.turns || []).some((t) => t.stale)) return;
    B.setState((x) => ({ assistant: { ...x.assistant, turns: x.assistant.turns.filter((t) => !t.stale) } }));
  }

  function respond(s, q) {
    if (offline(s)) return { text: OFF_REPLY(), actions: [] };
    const c = ctxOf(s, q);
    if (!c.me) return { text: 'Nu știu cine ești: alege un cont din profil.', actions: [] };
    try {
      const f = followUp(c, s.assistant?.turns || []);
      if (f) return { actions: [], ...f };
      for (const intent of INTENTS) {
        if (!intent.test(c.n)) continue;
        const a = intent.run(c);
        if (a) return { actions: [], ...a };
      }
      return { actions: [], ...fallback(c) };
    } catch (e) {
      return { text: 'Ceva n-a mers la asistent. Încearcă din nou.', actions: [], error: true };
    }
  }

  // A short reply to my own question ("Cui îi scriu?" -> "Simona Stoica") finishes what was asked. Anything that
  // reads as a new question is answered as one.
  function followUp(c, turns) {
    const prev = turns[turns.length - 1]?.role === 'user' ? turns[turns.length - 2] : null;
    const f = prev?.role === 'assistant' ? prev.followUp : null;
    if (!f || detect(c.n)) return null;
    if (f.kind === 'send') {
      const found = findPeople(c.s, c.q).filter((r) => f.ids.includes(r.p.id));
      if (!found.length || ambiguous(found)) return null;
      return deliver(c, dmTarget(c.s, found[0].p), f.body);
    }
    return null;
  }

  // Scenario "Asistent": open on a conversation. The capture's hand-written sample when it is mine, else two
  // read-only exchanges from the responder (nothing gets sent or created).
  B.preloadAssistant = function preloadAssistant() {
    const s = B.getState();
    const sample = data().assistant?.sample;
    let turns = [];
    if (sample?.turns?.length && (!sample.staff_id || sample.staff_id === s.meId)) {
      turns = sample.turns
        .filter((t) => t?.text)
        .map((t, i) => (t.role === 'me' || t.role === 'user'
          ? { id: `pre-u${i}-${t.id ?? ''}`, role: 'user', text: t.text }
          : { id: `pre-a${i}-${t.id ?? ''}`, role: 'assistant', text: humanize(s, t.text), actions: (t.actions || []).map((a) => sampleAction(s, a)) }));
    } else {
      const qs = B.sel.task(s) ? ['Ce sarcini am?', 'Rezumă chatul incidentului'] : ['Am mesaje necitite?', 'Cine e liber lângă mine?'];
      qs.forEach((q, i) => {
        turns.push({ id: `pre-u${i}`, role: 'user', text: q }, { id: `pre-a${i}`, role: 'assistant', ...respond(s, q) });
      });
    }
    B.setState({ assistant: { turns, busy: false } });
  };
  // The sample is written in the server's style ("tsk-012 · Medical …", "(sev. 3)", "pe canalul tsk-012"). The
  // redesign names a task by its kind and zone everywhere (Sarcină, Chat), so the ids and the severity code go.
  function humanize(s, text) {
    const label = (id) => {
      const t = s.ops.tasks.find((x) => x.id === id.toLowerCase());
      return t ? taskLabel(t) : null;
    };
    const now = B.sel.task(s)?.id;
    return String(text || '')
      .replace(/\s*\(sev\.?\s*\d\)/gi, '')
      .replace(/(?<!\p{L})(?:pe|în) (?:canalul|chatul)(?: sarcinii| incidentului)? (tsk-\d+)\b/giu, (all, id) => (id.toLowerCase() === now ? 'în chatul incidentului' : label(id) ? `în chatul ${label(id)}` : all))
      .replace(/\btsk-\d+\s*·\s*/gi, '')
      .replace(/\btsk-\d+\b/gi, (id) => label(id) ?? id);
  }
  function sampleAction(s, a) {
    const out = { tool: a.tool, ok: a.ok !== false, summary: clean(a.summary || '') };
    if (a.task_id) out.task_id = a.task_id;
    if (a.channel_id) out.channel_id = a.channel_id;
    const ch = a.channel_id ? s.channels[a.channel_id] : null;
    if (a.tool === 'send_message' && ch && out.ok) out.summary = `Mesaj trimis: ${chLabel(s, ch)}`;
    return out;
  }

  // ================================================================== UI
  const SUGGEST = {
    employee: ['Ce sarcini am?', 'Am mesaje necitite?', 'Am rezolvat sarcina', 'Intru în pauză', 'Raportează: cineva a leșinat lângă mine'],
    coordinator: ['Ce sarcini active avem?', 'Cine e liber la Medical lângă Arena?', 'Raportează: toaletă înfundată la Food Corner', 'Ce e în coadă?', 'Raportul de noapte, pe scurt'],
  };
  const EXTRA = ['Revin la lucru', 'Cine e liber lângă mine?', 'Unde e cel mai aglomerat?', 'Rezumă chatul incidentului'];
  const CARD_ICON = { mine: 'task', unread: 'chat', resolve: 'check', pause: 'coffee', back: 'walk', report: 'megaphone', active: 'queue', free: 'users', queue: 'clock', night: 'moon', crowd: 'flame', summary: 'chat' };

  // Four suggestions: the original ones for my role, minus those that make no sense right now (closing a task I do
  // not have, a break in the middle of one, an empty queue), topped up with the new questions.
  function suggestions(c) {
    const coord = c.me?.role === 'coordinator';
    const base = (coord ? data().assistant?.suggestions?.coordinator : data().assistant?.suggestions?.employee) || (coord ? SUGGEST.coordinator : SUGGEST.employee);
    const worker = c.mine.some((t) => B.sel.roleOn(t, c.s.meId) === 'worker');
    const fits = (id) => {
      if (id === 'resolve') return c.mine.length > 0;
      if (id === 'pause') return !worker && c.me?.status !== 'pauza';
      if (id === 'back') return c.me?.status === 'pauza';
      if (id === 'queue') return (c.s.ops.queue?.length ?? 0) > 0;
      if (id === 'summary') return !!c.task?.channel_id;
      return true;
    };
    const out = [];
    for (const q of [...base, ...EXTRA]) {
      if (out.length === 4) break;
      const id = detect(norm(q))?.id;
      if (!out.some((x) => x.q === q) && fits(id)) out.push({ q, id });
    }
    return out;
  }

  // One grey line of live context under each suggestion.
  // A short proper name stays on one line ("Central Stage"), so a narrow card breaks after the separator.
  const keep = (t = '') => (t.length <= 22 ? t.replace(/ /g, '\u00a0') : t);
  function hint(id, q, c) {
    const { s } = c;
    if (id === 'mine') return c.task ? `${B.kindMeta(c.task.type).label} · ${keep(c.task.zone_name)}` : 'Nicio sarcină acum';
    if (id === 'unread') {
      const list = B.sel.myChannels(s).filter((x) => x.unread > 0 && !x.archived);
      const n = list.reduce((a, x) => a + x.unread, 0);
      return n ? `${n} în ${list.length === 1 ? 'o conversație' : `${list.length} conversații`}` : 'Ești la zi';
    }
    if (id === 'resolve') return 'Anunță coordonatorul';
    if (id === 'pause') return B.STATUS.pauza.hint;
    if (id === 'back') return B.STATUS.liber.hint;
    if (id === 'report') {
      const r = reportParts(q);
      return `${r.urgent ? 'Urgent' : B.kindMeta(r.type).label} · ${r.place ? keep(r.place.label) : 'la tine'}`;
    }
    if (id === 'active') {
      const open = s.ops.tasks.filter((t) => t.status !== 'rezolvat');
      const u = open.filter((t) => t.priority === 'urgent').length;
      return `${open.length} active · ${u} ${u === 1 ? 'urgentă' : 'urgente'}`;
    }
    if (id === 'free') {
      const n = norm(q);
      const dept = deptIn(n);
      const k = s.ops.people.filter((p) => p.id !== s.meId && p.role !== 'coordinator' && (!dept || p.department === dept) && isFree(p)).length;
      return k ? `${k} ${k === 1 ? 'liber' : 'liberi'} acum` : 'Nimeni liber acum';
    }
    if (id === 'queue') return `${s.ops.queue?.length ?? 0} în așteptare`;
    if (id === 'night') {
      const done = s.ops.tasks.filter((t) => t.status === 'rezolvat').length;
      return `${s.ops.tasks.length} sarcini, ${done} rezolvate`;
    }
    if (id === 'crowd') {
      const top = hotZones()[0];
      return top ? `Vârf de ${B.num(top.max, 1)} pers/m²` : 'Densitate pe zone';
    }
    if (id === 'summary') {
      const ch = c.task?.channel_id;
      const n = ch ? B.sel.unreadIn(s, ch) : 0;
      return n ? `${B.deN(n, 'mesaj necitit', 'mesaje necitite')}` : 'Echipa și coordonatorul';
    }
    return null;
  }

  // **bold**, "- " bullets and line breaks, built as elements (never innerHTML).
  function inline(text) {
    const out = [];
    const re = /\*\*(.+?)\*\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      out.push(html`<strong key=${m.index}>${m[1]}</strong>`);
      last = re.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }
  function Rich({ text }) {
    const blocks = [];
    let list = null;
    // Keep figures with their units on one line ("152 m", "6,2 pers/m²", "3 min").
    const glued = clean(text).replace(/(\d) (?=(?:m|km|min|h|pers\/m²)(?![\p{L}\d]))/gu, '$1\u00a0');
    for (const raw of glued.split('\n')) {
      const line = raw.trim();
      const li = line.match(/^[-•*]\s+(.*)$/);
      if (li) {
        (list ??= []).push(li[1]);
        continue;
      }
      if (list) blocks.push({ list }), (list = null);
      if (line) blocks.push({ p: line });
    }
    if (list) blocks.push({ list });
    return blocks.map((b, i) => (b.list
      ? html`<ul key=${i}>${b.list.map((x, j) => html`<li key=${j}>${inline(x)}</li>`)}</ul>`
      : html`<p key=${i}>${inline(b.p)}</p>`));
  }

  function openChannel(id) {
    A.goToChannel(id);
    if (B.getState().tab !== 'chat') A.setTab('chat');
  }
  // A receipt opens what it is about: my task in Sarcină, anything else in its chat.
  function follow(a) {
    const s = B.getState();
    if (a.task_id && B.sel.myTasks(s).some((t) => t.id === a.task_id)) return A.focus(a.task_id);
    if (a.channel_id) return openChannel(a.channel_id);
    if (a.dm) return A.dm(a.dm);
    if (a.tab === 'map') {
      if (a.heat) A.setMap({ heat: true });
      return A.setTab('map');
    }
    if (a.tab) return A.setTab(a.tab);
    return null;
  }

  function Receipt({ a }) {
    const summary = clean(a.summary || '');
    const cut = summary.indexOf(': ');
    const title = cut > 0 ? summary.slice(0, cut) : summary;
    const sub = cut > 0 ? cap(summary.slice(cut + 2)).split(' · ').map(keep).join(' · ') : null; // "Promenada Est" on one line
    const k = a.pending ? 'neutral' : a.ok ? 'ok' : 'crit';
    const open = a.task_id && B.getState().ops.tasks.some((t) => t.id === a.task_id && t.status !== 'rezolvat');
    const go = !a.pending && (open || a.channel_id);
    const inner = html`
      <span class=${`as-act-ic k-${k}`} aria-hidden="true">
        ${a.pending ? html`<span class="as-spin"></span>` : html`<${Icon} name=${a.ok ? 'check' : 'alert'} size=${17} stroke=${2.4} />`}
      </span>
      <span class="grow">
        <span class="as-act-t">${title}</span>
        ${sub ? html`<span class="as-act-s">${sub}</span>` : null}
      </span>
      ${go ? html`<span class="as-act-go">${copy().openAction}<${Icon} name="right" size=${16} stroke=${2.2} /></span>` : null}`;
    return go
      ? html`<button type="button" class=${B.cx('as-act', !a.ok && 'is-fail')} onClick=${() => follow(a)} aria-label=${`${summary}. ${copy().openAction}`}>${inner}</button>`
      : html`<div class=${B.cx('as-act', !a.ok && 'is-fail', a.pending && 'is-pending')} aria-busy=${a.pending ? 'true' : undefined}>${inner}</div>`;
  }

  function Mark() {
    return html`<span class="orb as-mark" aria-hidden="true"><${Icon} name="spark" size=${14} stroke=${1.6} /></span>`;
  }

  // latest: the newest turn of the conversation, the only one whose quick replies ("Simona Stoica") stay up.
  function Turn({ t, latest, busy, onAsk }) {
    if (t.role === 'user') return html`<div class="as-turn as-me selectable"><span class="as-sr">Tu: </span>${t.text}</div>`;
    if (t.error) return html`<div class="as-turn"><${Notice} kind="crit" icon="alert" text=${t.text || copy().timeout} /></div>`;
    if (t.text?.startsWith(UNAVAILABLE())) return html`<div class="as-turn"><${Notice} kind="warn" icon="server" text=${UNAVAILABLE_NOTICE()} /></div>`;
    const refs = (t.refs || []).filter((r) => !r.ask || latest);
    return html`<div class="as-turn as-ai">
      <${Mark} />
      <div class="as-body">
        <div class="as-text selectable"><span class="as-sr">Asistentul: </span><${Rich} text=${t.text || ''} /></div>
        ${t.actions?.length ? html`<div class="as-acts">${t.actions.map((a, i) => html`<${Receipt} key=${i} a=${a} />`)}</div>` : null}
        ${refs.length ? html`<div class="as-refs">${refs.map((r, i) => html`<button key=${i} type="button" class=${B.cx('as-ref', r.ask && 'is-reply')} disabled=${!!r.ask && busy} onClick=${() => (r.ask ? onAsk?.(r.ask) : follow(r))}><${Icon} name=${r.icon || 'right'} size=${16} stroke=${2} />${r.label}</button>`)}</div>` : null}
      </div>
    </div>`;
  }

  // While it works: the orb breathes and a shimmering line says what it is looking at.
  function Typing({ q }) {
    const label = statusFor(q);
    // No live region of its own: the log around it announces it once.
    return html`<div class="as-turn as-ai as-typing">
      <${Mark} />
      <div class="as-body"><span class="as-sr">Asistentul scrie. </span><span class="as-shimmer">${label}</span></div>
    </div>`;
  }

  function Empty({ onPick, off }) {
    const s = B.useStore((x) => x);
    const c = ctxOf(s, '');
    const cards = suggestions(c);
    return html`<div class="as-empty">
      <span class="orb lg as-hero" aria-hidden="true"><${Icon} name="spark" size=${30} stroke=${1.5} /></span>
      <h2 class="t-title1 as-hello">${c.me ? copy().introTitle.replace('{firstName}', first(c.me.name)) : 'Cu ce te pot ajuta?'}</h2>
      <p class="t-callout c-2 as-lead">Întreabă de sarcini, colegi sau mesaje. Raportez și scriu în locul tău.</p>
      ${off ? html`<${Notice} kind="warn" icon="server" text=${UNAVAILABLE_NOTICE()} style="margin-top:24px;width:100%;text-align:left" />` : html`<div class="as-sugg">
        ${cards.map((x) => {
          const h = hint(x.id, x.q, c);
          return html`<button key=${x.q} type="button" class="as-card" onClick=${(e) => onPick(x.q, e)}>
            <span class="as-card-ic"><${Icon} name=${CARD_ICON[x.id] || 'spark'} size=${18} stroke=${2} /></span>
            <span class="as-card-txt">
              <span class="as-card-t">${x.q}</span>
              ${h ? html`<span class="as-card-s">${h}</span>` : null}
            </span>
          </button>`;
        })}
      </div>`}
    </div>`;
  }

  // Glass pill above the tab bar: grows to five lines, Enter sends, Shift+Enter breaks the line.
  // maxHeight: how tall the box may grow (the web page gives it more room than the phone).
  function Composer({ busy, onSend, boxRef, inputRef, maxHeight = 124 }) {
    const [text, setText] = useState('');
    const fit = () => {
      const el = inputRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(maxHeight, el.scrollHeight)}px`;
    };
    useEffect(fit, [text]);
    const disabled = !text.trim() || busy;
    const submit = () => {
      if (disabled) return;
      onSend(text);
      setText('');
    };
    return html`<form class="as-composer" ref=${boxRef} onSubmit=${(e) => { e.preventDefault(); submit(); }}>
      <textarea ref=${inputRef} class="as-input" rows="1" maxlength="2000" value=${text} placeholder=${copy().placeholder} aria-label="Mesaj pentru asistent"
        enterkeyhint="send" onInput=${(e) => setText(e.currentTarget.value)}
        onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } }}></textarea>
      <button type="submit" class="as-send" disabled=${disabled} aria-label="Trimite"><${Icon} name="send" size=${20} stroke=${2.3} /></button>
    </form>`;
  }

  // The app's buzz(): a tap when I ask, a double pulse when an action went through, a tick for a new conversation.
  // Where the browser cannot vibrate (iOS Safari, desktop) nothing happens.
  const BUZZ = { tap: 10, success: [14, 50, 14], select: 6 };
  const buzz = (kind) => {
    try { navigator.vibrate?.(BUZZ[kind] ?? 10); } catch (e) { /* not allowed in this frame */ }
  };

  // The same state glow as the Sarcină tab.
  const glowOf = (x) => {
    const me = B.sel.me(x);
    const t = B.sel.task(x);
    const status = filing?.id === me?.id ? filing.status : me?.status;
    return !me ? 'neutral' : t ? B.kind(t.type) : status === 'liber' && me.on_shift ? 'ok' : status === 'ocupat' ? 'warn' : 'neutral';
  };

  // The conversation's behaviour, shared by the phone screen and the web page (js/web/assistant.js): what to show,
  // following the newest turn, the buzz when an action went through, asking and starting over.
  //   sc: the scrolling element, input: the composer's textarea, dep: re-run the follow when this changes (the
  //   composer's height on the phone), focusOnAsk: put the caret back in the composer after every question (web).
  function useConversation({ sc, input, dep, focusOnAsk }) {
    const s = B.useStore((x) => ({ turns: x.assistant.turns, busy: x.assistant.busy, visible: x.tab === 'assistant', off: offline(x), glow: glowOf(x) }));
    const stick = useRef(true);
    const shown = useRef('');
    const cheer = useRef(false); // I asked here: buzz once the action in the answer has gone through

    // An answer that arrived after its conversation was cleared is dropped (see B.assistantAnswer).
    const turns = s.turns.filter((t) => !t.stale);
    // Follow the conversation while the reader is at the bottom; a new question always scrolls.
    const last = turns[turns.length - 1];
    const sig = `${turns.length}|${s.busy}|${last?.text?.length ?? 0}|${(last?.actions || []).map((a) => (a.pending ? 'p' : 'd')).join('')}`;
    useEffect(() => {
      const el = sc.current;
      if (!el || !s.visible || !el.clientHeight) return;
      if (!turns.length) {
        shown.current = '';
        return; // the greeting reads from the top
      }
      if (!stick.current && last?.role !== 'user') return;
      const first = !shown.current;
      shown.current = sig;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: first || reduce ? 'auto' : 'smooth' }));
    }, [sig, s.visible, dep]);
    // A report settles a moment after its answer: wait for the receipt to stop spinning.
    useEffect(() => {
      if (!turns.length) cheer.current = false;
      if (!cheer.current || s.busy || last?.role !== 'assistant') return;
      const acts = last.actions || [];
      if (acts.some((a) => a.pending)) return;
      cheer.current = false;
      if (acts.some((a) => a.ok)) buzz('success');
    }, [sig]);
    const onScroll = (e) => {
      const el = e.currentTarget;
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    };

    const ask = (q, e) => {
      if (B.getState().assistant?.busy) return; // one question at a time, as in the app
      buzz('tap');
      cheer.current = true;
      stick.current = true;
      A.ask(q);
      if (focusOnAsk || (e && e.detail === 0)) input.current?.focus(); // keyboard users keep typing; a tap does not pop the keyboard
    };
    const reset = () => {
      buzz('select');
      cheer.current = false;
      shown.current = '';
      stick.current = true;
      A.resetAssistant();
      if (sc.current) sc.current.scrollTop = 0;
    };
    const lastUser = [...turns].reverse().find((t) => t.role === 'user');
    return { s, turns, last, lastUser, has: turns.length > 0, ask, reset, onScroll };
  }

  // The parts the web page composes (js/web/assistant.js). The phone screen below uses the same ones.
  B.AssistantParts = { useConversation, Empty, Turn, Typing, Composer, Mark, copy, suggestions, hint, ctxOf, isFree, walkM, fmtM, hotZones, zoneOf, taskLabel, first, HEAT_LABEL };

  B.Screens.assistant = function AssistantScreen() {
    const sc = useRef(null);
    const box = useRef(null);
    const input = useRef(null);
    const [boxH, setBoxH] = useState(56);

    // Room for the composer, whatever its height.
    useEffect(() => {
      const el = box.current;
      if (!el || !window.ResizeObserver) return undefined;
      const ro = new ResizeObserver(() => setBoxH(Math.round(el.offsetHeight) || 56));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const { s, turns, last, lastUser, has, ask, reset, onScroll } = useConversation({ sc, input, dep: boxH });
    // B.IconButton's look, plus disabled: clearing the conversation while an answer is on its way would orphan it.
    const newChat = (bar) => html`<button type="button" class=${B.cx('ibtn', !bar && 'ibtn-card', 'as-new')} style=${{ width: bar ? 36 : 40, height: bar ? 36 : 40 }}
        aria-label=${copy().newConversation} disabled=${s.busy} onClick=${reset}>
      <${Icon} name="compose" size=${bar ? 18 : 20} stroke=${1.9} />
    </button>`;

    return html`<div class="scr-assistant" style=${{ '--as-h': `${boxH}px` }}>
      <${Screen} title="Asistent" kicker=${html`<${Kicker} />`} glow=${s.glow} scrollRef=${sc} onScroll=${onScroll}
        actions=${has ? newChat(false) : null} barTrailing=${has ? newChat(true) : null}
        padBottom=${`calc(var(--safe-bottom) + ${84 + boxH + 28}px)`}>
        ${has
          ? html`<div class="as-log" role="log" aria-live="polite" aria-label="Conversația cu asistentul">
              ${turns.map((t) => html`<${Turn} key=${t.id} t=${t} latest=${t === last} busy=${s.busy} onAsk=${ask} />`)}
              ${s.busy ? html`<${Typing} q=${lastUser?.text ?? ''} />` : null}
            </div>`
          : html`<${Empty} onPick=${ask} off=${s.off} />`}
      </${Screen}>
      <div class="as-fade" aria-hidden="true"></div>
      <${Composer} busy=${s.busy} onSend=${ask} boxRef=${box} inputRef=${input} />
    </div>`;
  };
})();
