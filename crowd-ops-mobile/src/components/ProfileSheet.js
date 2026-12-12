import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { apiUrl } from '../api/client';
import { DEPT, STATUS, deptMeta } from '../labels';
import { useSession } from '../session';
import { RADIUS, raisedCard, useStyles, useTheme } from '../theme';
import { Avatar, Icon, Notice, Segmented, T, Tag, buzz } from '../ui';
import Sheet from '../ui/Sheet';

// Me: availability, theme, which (mock) staff member this phone is, and the server it talks to.
export default function ProfileSheet({ visible, onClose }) {
  const styles = useStyles(makeStyles);
  const { C, mode, setMode } = useTheme();
  const { me, meId, switchMe, setStatus, ops, online } = useSession();
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const byDept = useMemo(() => {
    const groups = new Map();
    for (const p of ops?.people ?? []) {
      if (!groups.has(p.department)) groups.set(p.department, []);
      groups.get(p.department).push(p);
    }
    return [...groups.entries()].sort(([a], [b]) => Object.keys(DEPT).indexOf(a) - Object.keys(DEPT).indexOf(b));
  }, [ops?.people]);

  const pick = async (status) => {
    if (saving || status === me?.status) return;
    setSaving(status);
    setError(null);
    try {
      await setStatus(status);
      buzz('success');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(null);
    }
  };

  const dept = deptMeta(me?.department);
  const role = me?.role === 'coordinator' ? (me.coordinator_level === 'head' ? 'Coordonator șef' : 'Coordonator de zonă') : 'Angajat';

  return (
    <Sheet visible={visible} onClose={onClose} title="Profil">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.who}>
          <Avatar name={me?.name ?? '?'} color={dept.color} size={58} />
          <View style={styles.identity}>
            <T v="title" accessibilityRole="header">{me?.name ?? meId}</T>
            <T v="label" color={C.skyText}>
              {dept.name} · {role}
            </T>
            <View style={styles.location}>
              <Icon name="pin" size={14} color={C.skyText} />
              <T v="caption" color={C.text2} style={styles.flex}>{me?.zone_name ?? '–'}</T>
            </View>
          </View>
        </View>

        <T v="eyebrow" color={C.text3} style={styles.section}>
          Disponibilitate
        </T>
        <View style={styles.group} accessibilityRole="radiogroup">
          {['liber', 'pauza', 'offline'].map((k, i) => {
            const st = STATUS[k];
            const on = me?.status === k;
            return (
              <Pressable
                key={k}
                onPress={() => pick(k)}
                disabled={saving !== null}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, on && styles.selectedRow, pressed && styles.rowPressed]}
                accessibilityRole="radio"
                aria-checked={on}
                aria-busy={saving === k}
                accessibilityLabel={`${k === 'offline' ? 'Închei tura' : st.label}. ${st.hint}`}
              >
                <View style={styles.statusIcon}>
                  <View style={[styles.dot, { backgroundColor: st.dot }]} />
                </View>
                <View style={styles.flex}>
                  <T v="heading">{k === 'offline' ? 'Închei tura' : st.label}</T>
                  <T v="caption" color={C.text3}>
                    {st.hint}
                  </T>
                </View>
                {saving === k ? <ActivityIndicator color={C.text3} /> : on ? <Icon name="check" size={20} color={C.accent} strokeWidth={2.6} /> : null}
              </Pressable>
            );
          })}
        </View>
        {me?.status === 'ocupat' && (
          <T v="caption" color={C.text3} style={{ marginTop: 8 }}>
            Acum ești „Ocupat”: ai atins numărul maxim de sarcini. Redevii liber când închizi o sarcină.
          </T>
        )}
        {!!error && (
          <Notice tone="critical" text={error} style={styles.feedback} />
        )}

        <T v="eyebrow" color={C.text3} style={styles.section}>
          Aspect
        </T>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'system', label: 'Auto' },
            { value: 'light', label: 'Zi', icon: 'sun' },
            { value: 'dark', label: 'Noapte', icon: 'moon' },
          ]}
        />

        <View style={styles.sectionRow}>
          <T v="eyebrow" color={C.text3}>
            Cont de test
          </T>
          <Tag label="Date simulate" tone="sky" />
        </View>
        <View style={styles.group}>
          {(showAll ? byDept : byDept.map(([d, people]) => [d, people.filter((p) => DEMO.includes(p.id))]).filter(([, p]) => p.length)).map(([d, people]) => (
            <View key={d}>
              {showAll && (
                <T v="eyebrow" color={C.text3} style={styles.groupHead}>
                  {deptMeta(d).name}
                </T>
              )}
              {people.map((p) => {
                const on = p.id === meId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      buzz('select');
                      switchMe(p.id);
                      onClose();
                    }}
                    style={({ pressed }) => [styles.person, on && styles.selectedRow, pressed && styles.rowPressed]}
                    accessibilityRole="radio"
                    aria-checked={on}
                    accessibilityLabel={`${p.name}, ${p.role === 'coordinator' ? 'coordonator' : deptMeta(p.department).name}`}
                  >
                    <Avatar name={p.name} color={deptMeta(p.department).color} size={38} />
                    <View style={styles.flex}>
                      <T v="bodyStrong">{p.name}</T>
                      <T v="caption" color={C.text3} numberOfLines={1}>
                        {p.role === 'coordinator' ? 'Coordonator' : deptMeta(p.department).name} · {p.zone_name}
                        {p.on_shift ? '' : ' · în afara turei'}
                      </T>
                    </View>
                    {on && <Icon name="check" size={18} color={C.accent} strokeWidth={2.6} />}
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Pressable onPress={() => setShowAll((v) => !v)} style={({ pressed }) => [styles.more, pressed && styles.rowPressed]} accessibilityRole="button">
            <T v="label" color={C.accent}>
              {showAll ? 'Doar conturile demo' : `Toată echipa (${ops?.people?.length ?? 0})`}
            </T>
          </Pressable>
        </View>

        <T v="eyebrow" color={C.text3} style={styles.section}>
          Server
        </T>
        <View style={[styles.group, styles.server]}>
          <View style={[styles.dot, { backgroundColor: online === false ? C.critical : online ? C.ok : C.idle }]} />
          <T v="caption" color={C.text2} style={styles.flex} selectable>
            {apiUrl()}
          </T>
          <T v="caption" color={C.text3}>
            {online === false ? 'deconectat' : online ? 'conectat' : '…'}
          </T>
        </View>
      </ScrollView>
    </Sheet>
  );
}

// The identities the demo script uses (see README): a medic, a guard, a zone coordinator, the head coordinator.
const DEMO = ['stf-021', 'stf-008', 'stf-003', 'stf-001'];

const makeStyles = (C) => StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingBottom: 8 },
  flex: { flex: 1, minWidth: 0 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: RADIUS.card, borderCurve: 'continuous', backgroundColor: C.skySoft },
  identity: { flex: 1, minWidth: 0, gap: 3 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  section: { marginTop: 22, marginBottom: 9, marginLeft: 2 },
  sectionRow: { marginTop: 22, marginBottom: 9, marginLeft: 2, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 7 },
  group: { ...raisedCard(C), overflow: 'hidden' },
  groupHead: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 9, minHeight: 61 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  selectedRow: { backgroundColor: C.accentSoft },
  rowPressed: { backgroundColor: C.surfaceSunk },
  statusIcon: { width: 35, height: 35, borderRadius: 18, backgroundColor: C.surfaceSunk, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 9, minHeight: 56 },
  more: { paddingHorizontal: 14, paddingVertical: 14, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  server: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13 },
  feedback: { marginTop: 8 },
});
