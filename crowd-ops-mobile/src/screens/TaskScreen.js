import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiUrl } from '../api/client';
import { BROADCAST_ID, ago, clockTime, staffApi } from '../api/staff';
import ProfileSheet from '../components/ProfileSheet';
import ReportSheet from '../components/ReportSheet';
import { STATUS, STEPS, deptMeta, firstName, taskMeta } from '../labels';
import { useSession } from '../session';
import { EASE_OUT, F, RADIUS, TYPE, useStyles, useTheme } from '../theme';
import { Avatar, Badge, Button, Icon, Notice, Press, StatusShade, T, Tag, buzz } from '../ui';
import Slide from '../ui/Slide';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

const PINK = '#FFA0D1';
const easeOut = Easing.bezier(...EASE_OUT);

// The first tab: what I should be doing right now. One task, one next step, one button.
export default function TaskScreen() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  const [profile, setProfile] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), 6000);
    return () => clearTimeout(t);
  }, [sent]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 28, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <Header onProfile={() => setProfile(true)} />

        {s.online === false && <Notice tone="critical" icon="server" text={`Nu ajung la server (${apiUrl()}). Reîncerc automat.`} style={{ marginBottom: 12 }} />}
        {!!sent && (
          <Animated.View entering={FadeInDown.duration(220)}>
            <Notice tone="ok" icon="check" text={sent} style={{ marginBottom: 12 }} />
          </Animated.View>
        )}

        {!s.ops ? (
          <Loading />
        ) : !s.me ? (
          <Notice text="Contul ales nu mai există pe server. Alege altul din profil." action={<Button small title="Profil" variant="soft" onPress={() => setProfile(true)} />} />
        ) : s.task ? (
          <Animated.View key={s.task.id} entering={FadeIn.duration(200)}>
            <TaskHero />
            {s.myTasks.length > 1 && <OtherTasks />}
            <TaskLinks onReport={() => setReporting(true)} />
            <Team />
            <History />
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(200)}>
            <IdleHero />
            <IdleLinks onReport={() => setReporting(true)} />
          </Animated.View>
        )}
      </ScrollView>
      <StatusShade />
      <ProfileSheet visible={profile} onClose={() => setProfile(false)} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSent={setSent} />
    </View>
  );
}

// Wordmark on the left; on the right one control, me: availability and avatar, which opens the profile.
function Header({ onProfile }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { me } = useSession();
  const st = STATUS[me?.status] ?? STATUS.offline;
  return (
    <View style={styles.header}>
      <View style={styles.wordmark} accessibilityRole="header" accessibilityLabel="NIBIRU Staff">
        <T v="display" style={{ fontSize: 22, lineHeight: 24, letterSpacing: -0.4 }}>
          Nibiru
        </T>
        <T v="eyebrow" color={C.accent}>
          Staff
        </T>
      </View>
      <Press onPress={onProfile} style={styles.me} accessibilityRole="button" accessibilityLabel={`Profil: ${me?.name ?? ''}, ${st.label}`}>
        <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
        <T v="label" color={C.text2}>
          {me ? st.label : '…'}
        </T>
        <Avatar name={me?.name ?? '?'} color={deptMeta(me?.department).color} size={32} />
      </Press>
    </View>
  );
}

function Loading() {
  const { C } = useTheme();
  const { online } = useSession();
  return (
    <View style={{ paddingVertical: 80, alignItems: 'center', gap: 14 }}>
      {online === false ? <Icon name="server" size={28} color={C.text3} /> : <ActivityIndicator color={C.text3} />}
      <T v="label" color={C.text3}>
        {online === false ? 'Serverul nu răspunde' : 'Mă conectez la dispecerat…'}
      </T>
    </View>
  );
}

// ------------------------------------------------------------------ task

function TaskHero() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { task, myRole, step, route, advance, resolve, goToChannel, meId } = useSession();
  const meta = taskMeta(task.type);
  const urgent = task.priority === 'urgent';
  const coordinator = myRole === 'coordinator';
  const workers = task.assignees.filter((a) => a.role === 'worker');
  const mine = task.assignees.find((a) => a.staff_id === meId);
  const [busy, setBusy] = useState(false);

  const next = async () => {
    setBusy(true);
    await advance(task);
    buzz('success');
    setBusy(false);
  };

  return (
    <View style={[styles.hero, urgent && styles.heroUrgent]}>
      <View style={styles.tags}>
        {urgent && <Tag label="Urgent" tone="critical" solid icon="flame" />}
        <Tag label={meta.label} tone="sky" solid icon={meta.icon} />
        {coordinator && <Tag label="Supervizezi" tone="accent" solid />}
        <View style={{ flex: 1 }} />
        <T v="caption" color="rgba(255,255,255,0.62)">
          {clockTime(task.created_at)} · acum {ago(task.created_at)}
        </T>
      </View>

      <View accessibilityRole="header">
        <T v="display" color={PINK} style={styles.heroLine} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
          {task.zone_name}
        </T>
      </View>
      <T v="body" color="rgba(255,255,255,0.86)" style={{ marginTop: 8 }}>
        {task.description}
      </T>

      <View style={styles.metrics}>
        <Metric value={route ? `${route.m} m` : mine?.distance_m != null ? `${mine.distance_m} m` : '–'} label="Distanță" />
        <Metric value={route ? `${route.min} min` : '–'} label="Pe jos" />
        <Metric value={String(workers.length)} label="Echipă" />
      </View>

      {!coordinator && <Steps step={step} />}

      <View style={{ marginTop: 18 }}>
        {coordinator ? (
          <View style={{ gap: 10 }}>
            <Button title="Chatul incidentului" icon="chat" onPress={() => goToChannel(task.channel_id)} />
            <Slide onDark label="Închide incidentul" busyLabel="Se închide…" onConfirm={() => resolve(task)} />
          </View>
        ) : step === 0 ? (
          <Button title="Pornesc spre loc" icon="walk" onPress={next} loading={busy} />
        ) : step === 1 ? (
          <Button title="Am ajuns" icon="pin" onPress={next} loading={busy} />
        ) : (
          <Slide onDark label="Rezolvat" busyLabel="Se trimite…" onConfirm={() => resolve(task)} />
        )}
      </View>
    </View>
  );
}

function Metric({ value, label }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.metric}>
      <T v="metric" color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T v="eyebrow" color="rgba(255,255,255,0.55)">
        {label}
      </T>
    </View>
  );
}

// Asignat → Pe drum → Am ajuns → Rezolvat. The bar grows on a transform (scaleX) from the left edge.
function Steps({ step }) {
  const styles = useStyles(makeStyles);
  const progress = useSharedValue(step / (STEPS.length - 1));
  useEffect(() => {
    progress.value = withTiming(step / (STEPS.length - 1), { duration: 420, easing: easeOut });
  }, [step, progress]);
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  return (
    <View style={styles.steps} accessibilityLabel={`Pasul ${step + 1} din ${STEPS.length}: ${STEPS[step].label}`}>
      <View style={styles.rail}>
        <Animated.View style={[styles.railOn, bar]} />
      </View>
      <View style={styles.stepLabels}>
        {STEPS.map((st, i) => (
          <View key={st.key} style={[styles.stepItem, i === 0 && { alignItems: 'flex-start' }, i === STEPS.length - 1 && { alignItems: 'flex-end' }]}>
            <View style={[styles.stepDot, i <= step && styles.stepDotOn, i === step && styles.stepDotNow]} />
            <T v="caption" color={i <= step ? '#FFFFFF' : 'rgba(255,255,255,0.5)'} style={i === step && { fontFamily: F.bodySemi }}>
              {st.label}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

function OtherTasks() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { myTasks, task, setFocusId } = useSession();
  return (
    <View style={{ marginTop: 20 }}>
      <T v="eyebrow" color={C.text3} style={styles.sectionTitle}>
        Alte sarcini ({myTasks.length - 1})
      </T>
      <View style={styles.group}>
        {myTasks
          .filter((t) => t.id !== task.id)
          .map((t, i) => {
            const meta = taskMeta(t.type);
            return (
              <Row key={t.id} first={i === 0} icon={meta.icon} tone={t.priority === 'urgent' ? 'critical' : undefined} title={`${meta.label} · ${t.zone_name}`} sub={t.description} onPress={() => setFocusId(t.id)} />
            );
          })}
      </View>
    </View>
  );
}

function TaskLinks({ onReport }) {
  const styles = useStyles(makeStyles);
  const { task, setTab, goToChannel, channels, people, meId, myRole } = useSession();
  const chat = channels.find((c) => c.id === task.channel_id);
  const coord = task.assignees.find((a) => a.role === 'coordinator' && a.staff_id !== meId);
  const [opening, setOpening] = useState(false);
  const dmCoordinator = async () => {
    setOpening(true);
    try {
      const ch = await staffApi.dm(meId, coord.staff_id);
      goToChannel(ch.id);
    } finally {
      setOpening(false);
    }
  };
  return (
    <View style={[styles.group, { marginTop: 16 }]}>
      <Row first icon="map" title="Traseul pe hartă" sub={task.x != null ? 'Ruta pe jos până la incident' : 'Fără locație exactă'} onPress={() => setTab('map')} />
      {!!task.channel_id && myRole !== 'coordinator' && <Row icon="chat" title="Chatul incidentului" sub={chat?.last_message ? lastLine(chat.last_message, people) : 'Echipa și coordonatorul'} badge={chat?.unread} onPress={() => goToChannel(task.channel_id)} />}
      {!!coord && <Row icon="person" title={`Scrie-i lui ${firstName(coord.name)}`} sub="Coordonatorul tău pe acest incident" busy={opening} onPress={dmCoordinator} />}
      <Row icon="megaphone" title="Raportează altceva" sub="Devine sarcină pentru cel mai apropiat coleg" onPress={onReport} />
    </View>
  );
}

function Team() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { task, meId } = useSession();
  const flags = [
    task.escalated && { label: `Escaladat · nivel ${task.escalation_level}`, tone: 'warn', icon: 'alert' },
    task.from_queue && { label: 'Preluat din coadă', tone: 'neutral', icon: 'clock' },
    task.concurrency?.conflicted && { label: `Reasignat de ${task.concurrency.moves} ori`, tone: 'neutral', icon: 'refresh' },
  ].filter(Boolean);
  return (
    <View style={{ marginTop: 24 }}>
      <T v="eyebrow" color={C.text3} style={styles.sectionTitle}>
        Echipa pe incident
      </T>
      {flags.length > 0 && (
        <View style={[styles.tags, { marginBottom: 10 }]}>
          {flags.map((f) => (
            <Tag key={f.label} {...f} />
          ))}
        </View>
      )}
      <View style={styles.group}>
        {task.assignees.map((a, i) => {
          const dept = deptMeta(a.department);
          const me = a.staff_id === meId;
          return (
            <View key={a.staff_id} style={[styles.person, i > 0 && styles.line]}>
              <Avatar name={a.name} color={dept.color} size={36} />
              <View style={{ flex: 1, gap: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {a.name}
                  </T>
                  {me && <Tag label="Tu" tone="accent" />}
                </View>
                <T v="caption" color={C.text3} numberOfLines={2}>
                  {a.role === 'coordinator' ? `Coordonator · ${reasonText(a.reason)}` : reasonText(a.reason)}
                </T>
              </View>
              {a.distance_m != null && (
                <T v="label" color={C.text2} style={{ fontVariant: ['tabular-nums'] }}>
                  {a.distance_m} m
                </T>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function History() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { task } = useSession();
  const [all, setAll] = useState(false);
  const events = useMemo(() => [...(task.events ?? [])].reverse(), [task.events]);
  if (!events.length) return null;
  const shown = all ? events : events.slice(0, 3);
  return (
    <View style={{ marginTop: 24 }}>
      <T v="eyebrow" color={C.text3} style={styles.sectionTitle}>
        Istoric
      </T>
      <View style={[styles.group, { paddingVertical: 6 }]}>
        {shown.map((e, i) => (
          <View key={`${e.at}${i}`} style={styles.event}>
            <T v="caption" color={C.text3} style={styles.eventTime}>
              {clockTime(e.at)}
            </T>
            <View style={styles.eventRail}>
              <View style={[styles.eventDot, i === 0 && { backgroundColor: C.accent }]} />
              {i < shown.length - 1 && <View style={styles.eventLine} />}
            </View>
            <T v="caption" color={C.text2} style={{ flex: 1, paddingBottom: 12 }}>
              {e.text}
            </T>
          </View>
        ))}
        {events.length > 3 && (
          <Pressable onPress={() => setAll((v) => !v)} style={{ paddingHorizontal: 16, paddingVertical: 10 }} accessibilityRole="button">
            <T v="label" color={C.accent}>
              {all ? 'Mai puțin' : `Tot istoricul (${events.length})`}
            </T>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ idle

function IdleHero() {
  const styles = useStyles(makeStyles);
  const { me, ops, setStatus } = useSession();
  const [busy, setBusy] = useState(false);
  const paused = me.status === 'pauza';
  const off = !me.on_shift || me.status === 'offline';
  const zoneFree = (ops?.people ?? []).filter((p) => p.id !== me.id && p.zone_name === me.zone_name && p.available).length;

  const toggle = async () => {
    setBusy(true);
    try {
      await setStatus(paused || me.status === 'offline' ? 'liber' : 'pauza');
      buzz('success');
    } finally {
      setBusy(false);
    }
  };

  const coordinator = me.role === 'coordinator';
  const zones = me.coordinator_level === 'head' ? 'tot festivalul' : `${me.coordinator_zone_ids?.length ?? 0} zone`;
  const [line1, line2] = off
    ? ['În afara', 'turei']
    : paused
      ? ['Pauză', 'nu primești sarcini']
      : coordinator
        ? ['Liniște', `pe ${zones}`]
        : ['Liber', 'aștepți o sarcină'];
  return (
    <View style={styles.hero}>
      <T v="eyebrow" color="rgba(255,255,255,0.6)">
        {me.zone_name} · tura {clockTime(me.shift.start)}–{clockTime(me.shift.end)}
      </T>
      <View style={{ marginTop: 10 }} accessible accessibilityRole="header" accessibilityLabel={`${line1}, ${line2}`}>
        <T v="display" color={PINK} style={styles.heroLine}>
          {line1}
        </T>
        <T v="display" color="#FFFFFF" style={styles.heroLine}>
          {line2}
        </T>
      </View>
      <T v="body" color="rgba(255,255,255,0.78)" style={{ marginTop: 10 }}>
        {off
          ? 'Revii în tură din profil, când începi.'
          : paused
            ? 'Dispecerul te sare până revii.'
            : coordinator
              ? 'Ești adăugat automat pe incidentele urgente și pe escaladările din zonele tale.'
              : 'Dispecerul îți trimite automat cea mai apropiată sarcină. Telefonul vibrează când apare.'}
      </T>
      <View style={styles.metrics}>
        <Metric value={String(me.stats?.tasks_done ?? 0)} label="Rezolvate" />
        <Metric value={String(zoneFree)} label="Liberi aici" />
        <Metric value={String(ops?.queue?.length ?? 0)} label="În coadă" />
      </View>
      {me.on_shift && me.status !== 'ocupat' && (
        <Button
          title={paused || me.status === 'offline' ? 'Revin la lucru' : 'Iau o pauză'}
          icon={paused || me.status === 'offline' ? 'check' : 'coffee'}
          variant={paused || me.status === 'offline' ? 'accent' : 'glass'}
          onPress={toggle}
          loading={busy}
          style={{ marginTop: 18 }}
        />
      )}
    </View>
  );
}

function IdleLinks({ onReport }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { channels, goToChannel, setTab, ops } = useSession();
  const onShift = (ops?.people ?? []).filter((p) => p.on_shift).length;
  const broadcast = channels.find((c) => c.id === BROADCAST_ID);
  return (
    <>
      {!!broadcast?.unread && (
        <Press onPress={() => goToChannel(BROADCAST_ID)} style={[styles.announce, { marginTop: 16 }]} accessibilityRole="button" accessibilityLabel="Anunț nou de la coordonatori">
          <View style={styles.announceIcon}>
            <Icon name="megaphone" size={20} color={C.onAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="eyebrow" color={C.skyText}>
              Anunț nou · confirmă că l-ai citit
            </T>
            <T v="bodyStrong" numberOfLines={2}>
              {broadcast.last_message?.text ?? 'Anunț de la coordonatori'}
            </T>
          </View>
          <Icon name="right" size={18} color={C.text3} />
        </Press>
      )}
      <View style={[styles.group, { marginTop: 16 }]}>
        <Row first icon="megaphone" title="Raportează un incident" sub="Devine sarcină pentru cel mai apropiat coleg" onPress={onReport} />
        <Row icon="map" title="Harta festivalului" sub="Aglomerație și echipa în timp real" onPress={() => setTab('map')} />
        <Row icon="spark" title="Întreabă asistentul" sub="Sarcini, colegi, mesaje necitite" onPress={() => setTab('assistant')} />
      </View>
      <T v="caption" color={C.text3} style={{ marginTop: 14, textAlign: 'center' }}>
        Date simulate pentru demo · {onShift} oameni în tură
      </T>
    </>
  );
}

// ------------------------------------------------------------------ shared rows

function Row({ icon, title, sub, onPress, badge, first, tone, busy }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, !first && styles.line, pressed && { backgroundColor: C.surfaceSunk }]} accessibilityRole="button" accessibilityLabel={title}>
      <View style={[styles.rowIcon, tone === 'critical' && { backgroundColor: C.criticalSoft }]}>
        <Icon name={icon} size={18} color={tone === 'critical' ? C.criticalText : C.text} />
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyStrong" numberOfLines={1}>
          {title}
        </T>
        {!!sub && (
          <T v="caption" color={C.text3} numberOfLines={1}>
            {sub}
          </T>
        )}
      </View>
      {busy ? <ActivityIndicator color={C.text3} /> : <Badge n={badge} />}
      <Icon name="right" size={16} color={C.text3} />
    </Pressable>
  );
}

// The dispatcher's reason, minus the distance (shown on the right) and with readable skill names.
const reasonText = (r = '') => r.replace(/^\d+ m pe jos · /, '').replace(/ · \d+ m pe jos/, '').replace(/_/g, ' ');

const lastLine = (m, people) => {
  if (m.kind === 'system') return m.text;
  const who = people.get(m.author_id)?.name;
  return `${who ? firstName(who) : m.author_id}: ${m.text}`;
};

const makeStyles = (C) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, minHeight: 48 },
    wordmark: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
    me: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingLeft: 12,
      paddingRight: 4,
      height: 44,
      borderRadius: RADIUS.pill,
      backgroundColor: C.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
    },
    statusDot: { width: 8, height: 8, borderRadius: 4 },

    // The hero is nibiru.net's poster: black, a pink first line, white below. It stays dark at day too.
    hero: {
      backgroundColor: C.scheme === 'dark' ? C.surface : '#0B0B12',
      borderRadius: RADIUS.card + 6,
      borderCurve: 'continuous',
      padding: 20,
      borderWidth: C.scheme === 'dark' ? StyleSheet.hairlineWidth : 0,
      borderColor: C.border,
    },
    heroUrgent: { borderWidth: 2, borderColor: C.critical },
    heroLine: { ...TYPE.display, maxScale: undefined, fontSize: 38, lineHeight: 44 }, // room for Ș and Ț commas under a line
    tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
    metrics: { flexDirection: 'row', marginTop: 18, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.14)', gap: 12 },
    metric: { flex: 1, gap: 2 },

    steps: { marginTop: 18 },
    rail: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden', marginHorizontal: 5 },
    railOn: { height: 4, width: '100%', backgroundColor: PINK, transformOrigin: 'left' },
    stepLabels: { flexDirection: 'row', marginTop: -7 },
    stepItem: { flex: 1, alignItems: 'center', gap: 6 },
    stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#3A3A48', borderWidth: 2, borderColor: C.scheme === 'dark' ? C.surface : '#0B0B12' },
    stepDotOn: { backgroundColor: PINK },
    stepDotNow: { width: 12, height: 12, borderRadius: 6, marginTop: -1, backgroundColor: '#FFFFFF' },

    sectionTitle: { marginBottom: 10, marginLeft: 4 },
    group: { backgroundColor: C.surface, borderRadius: RADIUS.card, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
    line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    rowIcon: { width: 36, height: 36, borderRadius: 12, borderCurve: 'continuous', backgroundColor: C.surfaceSunk, alignItems: 'center', justifyContent: 'center' },
    person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },

    event: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 6 },
    eventTime: { width: 40, fontVariant: ['tabular-nums'] },
    eventRail: { width: 10, alignItems: 'center', paddingTop: 4 },
    eventDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.borderStrong },
    eventLine: { flex: 1, width: 1.5, marginTop: 3, backgroundColor: C.border },

    announce: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: RADIUS.card, borderCurve: 'continuous', backgroundColor: C.skySoft, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    announceIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.sky, alignItems: 'center', justifyContent: 'center' },
  });
