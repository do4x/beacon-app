// Tab 1, Sarcină: what I should be doing right now. One task, one next step, one action; around it the route,
// why I was picked, the team and the history. Without a task: my shift, my state and the shortcuts.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useMemo } = window.preactHooks;
  const { Icon, Button, Chip, KindBadge, Avatar, Ring, Steps, Fig, Tile, Section, List, Row, Insight, Notice, Slide, Screen, Kicker } = B;
  const A = B.actions;

  B.Screens = B.Screens || {};

  function ProfileButton({ me }) {
    const st = me?.on_shift === false ? 'offline' : me?.status ?? 'offline';
    return html`<button type="button" class="me-btn" aria-label=${me ? `Profil: ${me.name}, ${B.STATUS[st]?.label}` : 'Profil'} onClick=${() => A.openSheet('profile')}>
      <${Avatar} name=${me?.name ?? '?'} dept=${me?.department} size=${40} status=${st} ring />
    </button>`;
  }

  B.Screens.task = function TaskScreen() {
    const s = B.useStore((x) => x);
    B.useTick(20000);
    const me = B.sel.me(s);
    const task = B.sel.task(s);
    const urgent = task?.priority === 'urgent';
    const glow = !me ? 'neutral' : task ? B.kind(task.type) : me.status === 'liber' && me.on_shift ? 'ok' : me.status === 'ocupat' ? 'warn' : 'neutral';

    return html`<${Screen} title="Sarcină" kicker=${html`<${Kicker} />`} actions=${html`<${ProfileButton} me=${me} />`} glow=${glow} barTrailing=${html`<${ProfileButton} me=${me} />`}>
      ${s.notice ? html`<${Notice} kind=${s.notice.kind} icon=${s.notice.icon} text=${s.notice.text} style="margin-bottom:12px" />` : null}
      ${!me
        ? html`<${Notice} text="Contul ales nu mai există pe server. Alege altul din profil." action=${html`<${Button} title="Profil" variant="secondary" size="xs" onClick=${() => A.openSheet('profile')} />`} />`
        : task
          ? html`<${TaskView} key=${task.id} s=${s} me=${me} task=${task} urgent=${urgent} />`
          : html`<${IdleView} s=${s} me=${me} />`}
    </${Screen}>`;
  };

  // ------------------------------------------------------------------ active task
  function TaskView({ s, me, task }) {
    const role = B.sel.roleOn(task, s.meId);
    const coordinator = role === 'coordinator';
    const step = B.sel.step(s, task);
    const route = B.sel.route(s, task);
    const mine = task.assignees.find((a) => a.staff_id === s.meId);
    const myTasks = B.sel.myTasks(s);
    const why = mine?.reason ? B.reasonSentence(mine.reason, role) : null;
    return html`<div class="task-view">
      <${Hero} s=${s} task=${task} step=${step} route=${route} coordinator=${coordinator} mine=${mine} />
      <${RouteCard} s=${s} me=${me} task=${task} />
      ${why ? html`<div class="mt12"><${Insight} title=${coordinator ? 'Supervizezi acest incident' : 'De ce tu'} body=${why} /></div>` : null}
      <${Links} s=${s} task=${task} coordinator=${coordinator} />
      ${myTasks.length > 1 ? html`<${OtherTasks} s=${s} task=${task} myTasks=${myTasks} />` : null}
      <${Team} s=${s} task=${task} />
      <${History} task=${task} />
    </div>`;
  }

  const capital = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

  function Hero({ s, task, step, route, coordinator, mine }) {
    const k = B.kind(task.type);
    const meta = B.kindMeta(task.type);
    const urgent = task.priority === 'urgent';
    const workers = task.assignees.filter((a) => a.role === 'worker');
    const [dv, du] = B.dist(route?.m ?? mine?.distance_m);
    const walk = route?.min ?? B.walkMin(mine?.distance_m);

    let action;
    if (coordinator)
      action = html`<div class="stack">
        <${Button} title="Chatul incidentului" icon="chat" variant="secondary" onClick=${() => A.goToChannel(task.channel_id)} />
        <${Slide} label="Glisează ca să închizi" busyLabel="Se închide…" kind=${k} onConfirm=${() => A.resolve(task)} />
      </div>`;
    else if (step === 0) action = html`<${Button} title="Pornesc spre loc" icon="walk" onClick=${() => A.advance(task)} />`;
    else if (step === 1) action = html`<${Button} title="Am ajuns" icon="pin" onClick=${() => A.advance(task)} />`;
    else action = html`<${Slide} label="Glisează când e rezolvat" busyLabel="Se trimite…" kind=${k} onConfirm=${() => A.resolve(task)} />`;

    return html`<section class=${B.cx('card hero task-hero', `k-${k}`, urgent && 'urgent')} aria-label="Sarcina curentă">
      <div class="hero-top">
        <${KindBadge} type=${task.type} size=${46} solid />
        <div class="grow">
          <div class="t-headline">${meta.label}</div>
          <div class="t-foot c-2 tnum">${B.clockTime(task.created_at)} · ${B.ago(task.created_at)}</div>
        </div>
        ${urgent ? html`<${Chip} label="Urgent" kind="crit" dot live />` : null}
      </div>
      <h2 class="t-title1 mt20">${task.zone_name}</h2>
      <p class="t-body c-2" style="margin-top:4px">${task.description}</p>
      <div class="stats mt20">
        <div><div class="stat-v"><${Fig} v=${dv} u=${du} /></div><div class="stat-l">distanță</div></div>
        <div><div class="stat-v"><${Fig} v=${walk ?? '–'} u=${walk ? 'min' : ''} /></div><div class="stat-l">pe jos</div></div>
        <div><div class="stat-v"><${Fig} v=${workers.length} /></div><div class="stat-l">în echipă</div></div>
      </div>
      ${coordinator ? null : html`<div class="mt24"><${Steps} step=${step} kind=${k} /></div>`}
      ${coordinator || task.escalated || task.from_queue || task.concurrency?.conflicted
        ? html`<div class="row-flex mt16" style="flex-wrap:wrap;gap:6px">
            ${coordinator ? html`<${Chip} label="Supervizezi incidentul" icon="eye" kind="brand" />` : null}
            ${task.escalated ? html`<${Chip} label=${`Escaladat · nivel ${task.escalation_level}`} icon="up" kind="warn" />` : null}
            ${task.from_queue ? html`<${Chip} label="Preluat din coadă" icon="clock" tone="plain" />` : null}
            ${task.concurrency?.conflicted ? html`<${Chip} label=${`Reasignat de ${task.concurrency.moves} ori`} icon="refresh" tone="plain" />` : null}
          </div>`
        : null}
      <div class="mt24">${action}</div>
    </section>`;
  }

  // The walking route on the real map: the "picture" of the task. Opens the Hartă tab.
  function RouteCard({ s, me, task }) {
    const scheme = B.useScheme();
    const route = B.sel.route(s, task);
    if (task.x == null)
      return html`<div class="mt12"><${List}><${Row} icon="pin" neutral title="Fără locație exactă" sub="Întreabă coordonatorul în chatul incidentului" chevron=${false} static /></${List}></div>`;
    const k = B.kind(task.type);
    return html`<button type="button" class="card flush tap route-card mt12" onClick=${() => A.setTab('map')} aria-label=${`Traseul pe hartă până la ${task.zone_name}`}>
      <div class="route-map">
        <${B.MapView} interactive=${false} night=${scheme === 'dark'} me=${me?.last_gps} target=${{ x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent' }} route=${route?.points} routeDashed=${!!route?.points && !s.routes?.[task.id]?.[s.meId]?.points?.length} untitled pad=${{ top: 30, bottom: 30, side: 34 }} maxFit=${0.95} minBox=${[520, 300]} label=${`Traseul spre ${task.zone_name}`} />
      </div>
      <div class="route-foot">
        <span class="row-ic k-me"><${Icon} name="navigate" size=${19} stroke=${2} /></span>
        <div class="grow">
          <div class="t-headline">Traseul pe jos</div>
          <div class="t-foot c-2 ellipsis">Pe alei, ocolind zonele aglomerate</div>
        </div>
        <span class="route-open">Hartă<${Icon} name="openout" size=${16} stroke=${2.1} /></span>
      </div>
    </button>`;
  }

  // chat=false leaves the incident chat row out (the web page shows the conversation in its own card).
  function Links({ s, task, coordinator, chat: withChat = true }) {
    const [opening, setOpening] = useState(false);
    const chat = task.channel_id ? s.channels[task.channel_id] : null;
    const last = task.channel_id ? B.sel.lastMessage(s, task.channel_id) : null;
    const unread = task.channel_id ? B.sel.unreadIn(s, task.channel_id) : 0;
    const coord = task.assignees.find((a) => a.role === 'coordinator' && a.staff_id !== s.meId);
    const preview = last ? (last.kind === 'system' ? last.text : `${B.firstName(B.sel.person(s, last.author_id)?.name ?? last.author_id)}: ${last.text}`) : 'Echipa și coordonatorul';
    return html`<div class="mt12"><${List}>
      ${chat && !coordinator && withChat ? html`<${Row} icon="chat" kind=${B.kind(task.type)} title="Chatul incidentului" sub=${preview} badge=${unread} onClick=${() => A.goToChannel(task.channel_id)} />` : null}
      ${coord ? html`<${Row} icon="person" kind="brand" title=${`Scrie-i lui ${B.firstName(coord.name)}`} sub=${coordinator ? 'Coordonator pe același incident' : 'Coordonatorul tău pe acest incident'} busy=${opening} onClick=${() => { setOpening(true); setTimeout(() => { setOpening(false); A.dm(coord.staff_id); }, 250); }} />` : null}
      <${Row} icon="megaphone" neutral title="Raportează altceva" sub="Devine sarcină pentru cel mai apropiat coleg" onClick=${() => A.openSheet('report')} />
    </${List}></div>`;
  }

  function OtherTasks({ s, task, myTasks }) {
    const rest = myTasks.filter((t) => t.id !== task.id);
    return html`<${Section} title=${`Alte sarcini · ${rest.length}`}>
      <${List}>
        ${rest.map((t) => {
          const meta = B.kindMeta(t.type);
          const role = B.sel.roleOn(t, s.meId);
          return html`<${Row} key=${t.id} lead=${html`<${KindBadge} type=${t.type} size=${40} />`} title=${`${meta.label} · ${t.zone_name}`} sub=${t.description}
            end=${t.priority === 'urgent' ? html`<${Chip} label="Urgent" kind="crit" dot />` : role === 'coordinator' ? html`<span class="t-foot c-2">Supervizezi</span>` : null}
            onClick=${() => A.focus(t.id)} />`;
        })}
      </${List}>
    </${Section}>`;
  }

  function Team({ s, task }) {
    return html`<${Section} title="Echipa pe incident">
      <${List}>
        ${task.assignees.map((a) => {
          const p = B.sel.person(s, a.staff_id);
          const me = a.staff_id === s.meId;
          const reason = B.reasonText(a.reason);
          return html`<${Row} key=${a.staff_id} static lead=${html`<${Avatar} name=${a.name} dept=${a.department} size=${42} status=${p?.status} />`}
            title=${html`<span class="row-flex" style="gap:6px"><span class="ellipsis">${a.name}</span>${me ? html`<${Chip} label="Tu" kind="brand" style="height:22px;padding:0 8px;font-size:12px" />` : null}</span>`}
            sub=${a.role === 'coordinator' ? `Coordonator${reason ? ` · ${reason}` : ` · ${B.deptMeta(a.department).name}`}` : capital(reason) || B.deptMeta(a.department).name}
            end=${a.distance_m != null ? html`<span class="tnum t-callout c-2">${B.dist(a.distance_m).join(' ')}</span>` : null} />`;
        })}
      </${List}>
    </${Section}>`;
  }

  // fmt: how an event's text is shown (the web page shortens the server's wording); limit: events before "Tot".
  function History({ task, fmt = B.noEmoji, limit = 4 }) {
    const [all, setAll] = useState(false);
    const events = useMemo(() => [...(task.events ?? [])].reverse(), [task.events]);
    if (!events.length) return null;
    const shown = all ? events : events.slice(0, limit);
    return html`<${Section} title="Istoric" action=${events.length > limit ? (all ? 'Mai puțin' : `Tot (${events.length})`) : null} onAction=${() => setAll((v) => !v)}>
      <div class=${B.cx('card timeline', `k-${B.kind(task.type)}`)}>
        ${shown.map((e, i) => html`<div key=${`${e.at}${i}`} class=${B.cx('tl', i === 0 && 'first')}>
          <span class="tl-time tnum">${B.clockTime(e.at)}</span>
          <span class="tl-rail"><span class="tl-dot"></span></span>
          <span class="tl-text">${fmt(e.text)}</span>
        </div>`)}
      </div>
    </${Section}>`;
  }

  // ------------------------------------------------------------------ idle
  // Everything the idle view says, worked out once: the phone's IdleView and the web page both read it.
  function idleInfo(s, me) {
    const paused = me.status === 'pauza';
    const off = !me.on_shift || me.status === 'offline';
    const coordinator = me.role === 'coordinator';
    const zones = me.coordinator_zone_ids?.length ?? 0;
    const zoneFree = s.ops.people.filter((p) => p.id !== me.id && p.zone_name === me.zone_name && p.available).length;
    const queue = s.ops.queue?.length ?? 0;
    const onShift = s.ops.people.filter((p) => p.on_shift).length;
    const k = off || paused ? 'neutral' : 'ok';

    const start = new Date(me.shift?.start).getTime();
    const end = new Date(me.shift?.end).getTime();
    const now = B.now();
    const total = Math.max(1, end - start);
    const progress = off ? 0 : Math.min(1, Math.max(0, (now - start) / total));
    const leftMin = Math.max(0, Math.round((end - now) / 60000));
    const lh = Math.floor(leftMin / 60);
    const lm = leftMin % 60;

    const [title, body] = off
      ? ['În afara turei', 'Revii în tură din profil, când începi.']
      : paused
        ? coordinator
          ? ['Ești în pauză', 'Primești doar urgențele și escaladările din zonele tale. Restul le preiau colegii.']
          : ['Ești în pauză', 'Dispecerul te sare până revii. Colegii din zonă preiau sarcinile.']
        : coordinator
          ? ['Niciun incident activ', `${me.coordinator_level === 'head' ? 'Supervizezi tot festivalul' : `Supervizezi ${zones === 1 ? 'o zonă' : `${zones} zone`}`}. Ești adăugat automat pe incidentele urgente și pe escaladări.`]
          : ['Aștepți o sarcină', 'Dispecerul îți trimite automat cea mai apropiată sarcină. Telefonul vibrează când apare.'];

    const pending = (s.messages[B.BROADCAST_ID] || []).filter((m) => m.author_id !== s.meId && m.kind !== 'system' && !m.read_by?.[s.meId]);
    const latest = pending[pending.length - 1];
    return { paused, off, coordinator, zoneFree, queue, onShift, k, progress, lh, lm, title, body, pending, latest };
  }

  // The shift ring, my state in a word and a sentence, and the pause / resume button.
  function IdleHero({ me, info, ring = 196 }) {
    const { paused, off, k, progress, lh, lm, title, body } = info;
    return html`<section class=${B.cx('card hero idle', `k-${k}`)} aria-label="Starea ta">
        <div class="t-foot c-2 center">${me.zone_name} · tura ${B.clockTime(me.shift?.start)}–${B.clockTime(me.shift?.end)}</div>
        <div class="idle-ring">
          <${Ring} value=${progress} size=${ring} stroke=${15} kind=${k} label=${off ? 'În afara turei' : `${lh} ore și ${lm} minute rămase din tură`}>
            ${off
              ? html`<${Icon} name="moon" size=${34} stroke=${1.8} class="c-2" />`
              : html`<div class="ring-fig tnum">${lh ? html`${lh}<span class="unit">h</span> ` : null}${lm}<span class="unit">min</span></div>
                     <div class="t-foot c-2">rămase din tură</div>`}
          </${Ring}>
        </div>
        <div class="center"><${Chip} label=${off ? 'Offline' : B.STATUS[me.status]?.label} kind=${k} dot live=${k === 'ok'} /></div>
        <h2 class="t-title2 center mt12">${title}</h2>
        <p class="t-callout c-2 center idle-body">${body}</p>
        ${me.on_shift && me.status !== 'ocupat'
          ? html`<div class="mt20">${paused || me.status === 'offline'
              ? html`<${Button} title="Revin la lucru" icon="check" onClick=${() => A.setStatus('liber')} />`
              : html`<${Button} title="Iau o pauză" icon="coffee" variant="secondary" onClick=${() => A.setStatus('pauza')} />`}</div>`
          : null}
      </section>`;
  }

  function IdleTiles({ me, info }) {
    return html`<div class="tiles mt12">
        <${Tile} icon="check" kind="ok" label="Rezolvate" value=${me.stats?.tasks_done ?? 0} />
        <${Tile} icon="users" kind="me" label="Liberi aici" value=${info.zoneFree} />
        <${Tile} icon="queue" kind=${info.queue ? 'warn' : 'neutral'} label="În coadă" value=${info.queue} />
      </div>`;
  }

  // The newest announcement I have not confirmed, with its "Am citit".
  function Announce({ s, info }) {
    const { latest, pending } = info;
    if (!latest) return null;
    return html`<div class="card announce k-brand mt12">
            <button type="button" class="announce-main" onClick=${() => A.goToChannel(B.BROADCAST_ID)} aria-label="Deschide anunțurile">
              <${KindBadge} kind="brand" icon="megaphone" size=${40} />
              <span class="grow">
                <span class="t-foot c-kink" style="display:block">Anunț nou · ${B.firstName(B.sel.person(s, latest.author_id)?.name ?? 'Coordonare')}, ${B.clockTime(latest.created_at)}</span>
                <span class="t-headline clamp2" style="display:block;margin-top:2px">${latest.text}</span>
              </span>
            </button>
            <div class="announce-foot">
              <span class="t-foot c-2">${pending.length > 1 ? `Încă ${pending.length - 1} necitite` : 'Confirmă că l-ai citit'}</span>
              <${Button} title="Am citit" icon="check" variant="tinted" size="xs" kind="brand" onClick=${() => A.ack(B.BROADCAST_ID, latest.id)} />
            </div>
          </div>`;
  }

  function Shortcuts() {
    return html`<${Section} title="Scurtături">
        <${List}>
          <${Row} icon="megaphone" kind="crit" title="Raportează un incident" sub="Devine sarcină pentru cel mai apropiat coleg" onClick=${() => A.openSheet('report')} />
          <${Row} icon="map" kind="me" title="Harta festivalului" sub="Aglomerație și echipa în timp real" onClick=${() => A.setTab('map')} />
          <${Row} icon="spark" kind="brand" title="Întreabă asistentul" sub="Sarcini, colegi, mesaje necitite" onClick=${() => A.setTab('assistant')} />
        </${List}>
      </${Section}>`;
  }

  function IdleView({ s, me }) {
    const info = idleInfo(s, me);
    return html`<div class="idle-view">
      <${IdleHero} me=${me} info=${info} />
      <${IdleTiles} me=${me} info=${info} />
      <${Announce} s=${s} info=${info} />
      <${Shortcuts} />
      <p class="t-foot c-2 center mt16">${B.deN(info.onShift, 'om', 'oameni')} în tură</p>
    </div>`;
  }

  // The parts, for the web page (js/web/task.js), which lays the same pieces out on a wide screen.
  B.TaskParts = { Hero, RouteCard, Links, OtherTasks, Team, History, idleInfo, IdleHero, IdleTiles, Announce, Shortcuts };
})();
