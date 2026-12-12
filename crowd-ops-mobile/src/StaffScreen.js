import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { clockAt, isResolved, landmarkName, priorityClass, priorityLabel, typeLabel, useIncidents, useUnread } from './shared';
import { useSyncStatus } from './sync';
import { AVAILABILITY, F, priorityTone, useStyles, useTheme } from './theme';
import VenueMap from './components/VenueMap';
import ChatView from './components/ChatView';
import { buzz, Count, PillPicker, PressScale, SlideToConfirm, StepTrack, TaskToast } from './components/Controls';

// Staff phone app: one task at a time, the route to it, and the team chat.
// Same incident state and rules as the web /staff screen (crowd-ops/src/staff/StaffApp.jsx).

const DOT = Object.fromEntries(AVAILABILITY.map((a) => [a.value, a.dot]));
const ROLE_GROUP = { medical: 'Medical', security: 'Security', cleaning: 'Cleaning' };
const STEP_OF = {
  new: 0,
  nou: 0,
  queued: 0,
  in_coada: 0,
  assigned: 0,
  atribuit: 0,
  en_route: 1,
  in_drum: 1,
  on_site: 2,
  la_fata_locului: 2,
  in_progress: 2,
  in_lucru: 2,
  resolved: 3,
  rezolvat: 3,
};
const WALK_M_PER_MIN = 75; // ~1.25 m/s through a crowd

function distM(a, b) {
  const dLat = (a[0] - b[0]) * 111320;
  const dLon = (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

function SyncBadge() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const status = useSyncStatus();
  if (status === 'off') return null;
  const live = status === 'live';
  return (
    <View style={[styles.sync, live && styles.syncLive]} accessibilityLabel={live ? 'Live with the dashboard' : 'Connecting to the dashboard'}>
      <View style={[styles.syncDot, { backgroundColor: live ? C.ok : C.warn }]} />
      <Text style={[styles.syncText, live && { color: C.okText }]}>{live ? 'Live' : 'Linking'}</Text>
    </View>
  );
}

// Sun in dark mode (tap for light), moon in light mode (tap for dark).
function ThemeToggle() {
  const styles = useStyles(makeStyles);
  const { C, scheme, toggle } = useTheme();
  const dark = scheme === 'dark';
  return (
    <PressScale
      style={styles.themeBtn}
      onPress={() => {
        buzz();
        toggle();
      }}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <Svg width={18} height={18} viewBox="0 0 24 24">
        {dark ? (
          <>
            <Circle cx={12} cy={12} r={4.5} fill={C.text2} />
            <Path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke={C.text2} strokeWidth={2} strokeLinecap="round" />
          </>
        ) : (
          <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill={C.text2} />
        )}
      </Svg>
    </PressScale>
  );
}

export default function StaffScreen() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const { incidents, staff, staffById, queuedCount, resolve, setStatus, setAvailability } = useIncidents();
  const [staffId, setStaffId] = useState(process.env.EXPO_PUBLIC_STAFF_ID || 'MED-2');
  const [view, setView] = useState('task'); // 'task' | 'chat'
  const [toast, setToast] = useState(null);
  const me = staffById[staffId] || staff[0];
  const chatUnread = useUnread(me.id);

  const task = useMemo(() => incidents.find((i) => !isResolved(i) && (i.atribuit_la || []).includes(me.id)), [incidents, me.id]);

  // A newly assigned task pulls the phone back to the Task view, buzzes and shows a banner.
  // Switching profiles is not a new assignment, so it stays quiet.
  const last = useRef({ staff: me.id, task: task?.incident_id });
  useEffect(() => {
    const prev = last.current;
    // A task already under way (en route / on site) is not news, e.g. when the app reconnects.
    const fresh = task && (STEP_OF[task.status] ?? 0) === 0;
    if (fresh && task.incident_id !== prev.task && prev.staff === me.id) {
      setView('task');
      buzz('alert');
      setToast({
        id: task.incident_id,
        title: `New task · ${typeLabel(task.tip)}`,
        body: `${priorityLabel(task.prioritate)} at ${landmarkName(task.reper)} · ${task.incident_id}`,
      });
    }
    last.current = { staff: me.id, task: task?.incident_id };
  }, [task?.incident_id, me.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const route = useMemo(() => {
    if (!task) return null;
    const m = distM(me.pos, [task.lat, task.lon]);
    return { m: Math.round(m / 10) * 10, min: Math.max(1, Math.ceil(m / WALK_M_PER_MIN)) };
  }, [task, me.pos]);

  const partners = task ? (task.atribuit_la || []).filter((id) => id !== me.id).map((id) => staffById[id]?.name || id) : [];
  const availability = me.availability || 'available';
  const step = task ? (STEP_OF[task.status] ?? 0) : 0;
  const prio = task ? priorityClass(task.prioritate) : 'normal';
  const tone = priorityTone(C)[prio];

  return (
    <View style={styles.app}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View style={styles.row}>
          <View style={styles.brand} accessibilityLabel="Nibiru Crowd Ops, staff app">
            <Text style={styles.wordmark}>NIBIRU</Text>
            <View style={styles.brandTag}>
              <Text style={styles.brandTagText}>STAFF</Text>
            </View>
            <SyncBadge />
          </View>
          <PillPicker title="Availability" value={availability} options={AVAILABILITY} tone={availability} onChange={(v) => setAvailability(me.id, v)} />
        </View>
        <View style={styles.row}>
          <View style={styles.seg} accessibilityRole="tablist">
            {[
              ['task', 'Task', task ? 1 : 0],
              ['chat', 'Chat', chatUnread],
            ].map(([key, label, n]) => (
              <Pressable
                key={key}
                style={[styles.segBtn, view === key && styles.segOn]}
                onPress={() => setView(key)}
                accessibilityRole="tab"
                accessibilityLabel={n > 0 ? `${label}, ${n} new` : label}
                accessibilityState={{ selected: view === key }}
              >
                <Text style={[styles.segText, view === key && { color: C.text }]}>{label}</Text>
                {n > 0 && <Count n={n} />}
              </Pressable>
            ))}
          </View>
          <PillPicker
            title="Staff profile (simulated)"
            value={me.id}
            options={staff.map((s) => ({ value: s.id, label: s.name, group: ROLE_GROUP[s.role] || 'Staff', dot: DOT[s.availability || 'available'], hint: s.busy_with || undefined }))}
            onChange={setStaffId}
            icon={
              <Svg width={16} height={16} viewBox="0 0 24 24">
                <Circle cx={12} cy={8} r={4} fill={C.blueText} />
                <Path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" fill={C.blueText} />
              </Svg>
            }
          />
          <ThemeToggle />
        </View>
      </View>

      {view === 'chat' ? (
        <View style={{ flex: 1 }}>
          <ChatView key={me.id} viewerId={me.id} />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <View style={[styles.mapWrap, !task && styles.mapIdle]}>
            <VenueMap staffPos={me.pos} incident={task} />
            <View style={styles.routeChip} pointerEvents="none">
              {route ? (
                <>
                  <Text style={styles.routeMin}>{route.min} min</Text>
                  <Text style={styles.routeText} numberOfLines={1}>
                    {route.m} m walk to {landmarkName(task.reper)}
                  </Text>
                </>
              ) : (
                <Text style={styles.routeText}>Your position (simulated GPS)</Text>
              )}
            </View>
          </View>

          {task ? (
            <View style={[styles.sheet, styles.sheetTask]} accessibilityLiveRegion="polite">
              {/* scrolls on short phones so the details never hide behind the action buttons */}
              <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
                <View style={styles.sheetHead}>
                  <Text style={styles.h1}>{typeLabel(task.tip)}</Text>
                  <View style={[styles.prio, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.prioText, { color: tone.fg }]}>{priorityLabel(task.prioritate)}</Text>
                  </View>
                </View>
                <View style={styles.whereRow}>
                  <Text style={styles.where}>{landmarkName(task.reper)}</Text>
                  {task.tag === 'redistribuit_concurenta' && <Text style={styles.moved}>Reassigned {task.mutari_concurenta || 1}x</Text>}
                </View>

                <StepTrack step={step} onPick={(s) => setStatus(task.incident_id, s)} />

                <View style={styles.meta}>
                  <MetaRow k="With" v={partners.length ? partners.join(', ') : 'Solo'} />
                  <MetaRow k="Coordinator" v={task.coordonator || '–'} />
                  <MetaRow k="Reported" v={`${clockAt(task.creat_la)}  ${task.incident_id}`} />
                </View>
              </ScrollView>
              <View style={styles.grip} />
            </View>
          ) : (
            <View style={[styles.sheet, styles.idle]}>
              <View style={styles.grip} />
              <Text style={styles.h1}>Standing by</Text>
              <Text style={styles.idleText}>
                {availability !== 'available'
                  ? 'Set yourself to Available to get the next incident.'
                  : queuedCount
                    ? `${queuedCount} incident${queuedCount > 1 ? 's' : ''} in queue. You get the next match near you.`
                    : 'No incidents waiting. New tasks appear here automatically.'}
              </Text>
            </View>
          )}

          {task && (
            <View style={[styles.actions, { paddingBottom: 14 + insets.bottom }]}>
              {step < 2 && (
                <PressScale
                  style={styles.cta}
                  onPress={() => {
                    buzz();
                    setStatus(task.incident_id, step === 0 ? 'en_route' : 'on_site');
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.ctaText}>{step === 0 ? "I'm en route" : "I'm on site"}</Text>
                </PressScale>
              )}
              <SlideToConfirm key={task.incident_id} label="Slide to mark resolved" doneLabel="Resolved" onConfirm={() => resolve(task.incident_id)} />
            </View>
          )}
        </View>
      )}

      <TaskToast toast={toast} onPress={() => setView('task')} />
    </View>
  );
}

function MetaRow({ k, v }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaK}>{k}</Text>
      <Text style={styles.metaV} numberOfLines={2}>
        {v}
      </Text>
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    app: { flex: 1, backgroundColor: C.bg },
    top: { paddingHorizontal: 16, paddingBottom: 12, gap: 10, backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.borderSoft, zIndex: 10 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wordmark: { fontFamily: F.display, fontSize: 26, letterSpacing: -0.8, color: C.text },
    brandTag: { backgroundColor: C.ink, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
    brandTagText: { fontFamily: F.display, fontSize: 11, color: C.onInk, letterSpacing: 0.3 },
    sync: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: C.warnBg },
    syncLive: { backgroundColor: C.okBg },
    syncDot: { width: 7, height: 7, borderRadius: 4 },
    syncText: { fontFamily: F.bodyBold, fontSize: 11, color: C.warnText },

    seg: { flex: 1, flexDirection: 'row', gap: 2, padding: 4, borderRadius: 999, backgroundColor: C.surface3, borderWidth: 1, borderColor: C.borderSoft },
    segBtn: { flex: 1, minHeight: 40, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    themeBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: C.raised, shadowColor: C.shadow, shadowOpacity: 0.1, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
    segText: { fontFamily: F.display, fontSize: 13, letterSpacing: 0.1, textTransform: 'uppercase', color: C.text3 },

    mapWrap: { height: '34%', minHeight: 200 },
    mapIdle: { height: '66%' },
    routeChip: {
      position: 'absolute',
      left: 12,
      top: 12,
      maxWidth: '86%',
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: C.glass,
      borderWidth: 1,
      borderColor: C.border,
      shadowColor: C.shadow,
      shadowOpacity: 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    routeMin: { fontFamily: F.display, fontSize: 20, color: C.text },
    routeText: { fontFamily: F.body, fontSize: 13, color: C.text2, flexShrink: 1 },

    sheet: {
      flex: 1,
      marginTop: -26,
      paddingTop: 22,
      paddingHorizontal: 18,
      backgroundColor: C.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      shadowColor: C.shadow,
      shadowOpacity: 0.12,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: -8 },
      elevation: 8,
    },
    sheetTask: { paddingTop: 0, paddingHorizontal: 0 },
    sheetBody: { paddingTop: 22, paddingHorizontal: 18, paddingBottom: 12 },
    grip: { position: 'absolute', top: 8, alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.border },
    sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    h1: { fontFamily: F.display, fontSize: 36, lineHeight: 38, letterSpacing: -1.2, textTransform: 'uppercase', color: C.text },
    prio: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    prioText: { fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' },
    whereRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
    where: { fontFamily: F.bodySemi, fontSize: 18, color: C.blueText },
    moved: { fontFamily: F.bodyBold, fontSize: 11, color: C.violet, backgroundColor: C.violetBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
    meta: { borderTopWidth: 1, borderTopColor: C.borderSoft },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.borderSoft },
    metaK: { fontFamily: F.body, fontSize: 14, color: C.text3 },
    metaV: { fontFamily: F.bodySemi, fontSize: 14, color: C.text, textAlign: 'right', flexShrink: 1 },

    idle: { paddingBottom: 24 },
    idleText: { fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.text3, marginTop: 10, maxWidth: 300 },

    actions: { gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.borderSoft },
    cta: { minHeight: 60, borderRadius: 30, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
    ctaText: { fontFamily: F.display, fontSize: 17, letterSpacing: 0.4, textTransform: 'uppercase', color: C.onInk },
  });
