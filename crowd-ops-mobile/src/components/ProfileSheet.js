import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { apiUrl } from '../api/client';
import { DEPT, STATUS, deptMeta } from '../labels';
import { useSession } from '../session';
import { RADIUS, useStyles, useTheme } from '../theme';
import { Avatar, Icon, Segmented, T, Tag, buzz } from '../ui';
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
    if (status === me?.status) return;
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
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
        <View style={styles.who}>
          <Avatar name={me?.name ?? '?'} color={dept.color} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title">{me?.name ?? meId}</T>
            <T v="caption" color={C.text3}>
              {dept.name} · {role}
            </T>
            <T v="caption" color={C.text3}>
              {me?.zone_name ?? '–'}
            </T>
          </View>
        </View>

        <T v="eyebrow" color={C.text3} style={styles.section}>
          Disponibilitate
        </T>
        <View style={styles.group}>
          {['liber', 'pauza', 'offline'].map((k, i) => {
            const st = STATUS[k];
            const on = me?.status === k;
            return (
              <Pressable
                key={k}
                onPress={() => pick(k)}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowLine, pressed && { backgroundColor: C.surfaceSunk }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${k === 'offline' ? 'Închei tura' : st.label}. ${st.hint}`}
              >
                <View style={[styles.dot, { backgroundColor: st.dot }]} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{k === 'offline' ? 'Închei tura' : st.label}</T>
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
          <T v="caption" color={C.criticalText} style={{ marginTop: 8 }}>
            {error}
          </T>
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
          <Tag label="Date simulate" tone="warn" />
        </View>
        <View style={styles.group}>
          {(showAll ? byDept : byDept.map(([d, people]) => [d, people.filter((p) => DEMO.includes(p.id))]).filter(([, p]) => p.length)).map(([d, people]) => (
            <View key={d}>
              {showAll && (
                <T v="eyebrow" color={deptMeta(d).color} style={styles.groupHead}>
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
                    style={({ pressed }) => [styles.person, pressed && { backgroundColor: C.surfaceSunk }]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${p.name}, ${p.role === 'coordinator' ? 'coordonator' : deptMeta(p.department).name}`}
                  >
                    <Avatar name={p.name} color={deptMeta(p.department).color} size={32} />
                    <View style={{ flex: 1 }}>
                      <T v="label">{p.name}</T>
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
          <Pressable onPress={() => setShowAll((v) => !v)} style={({ pressed }) => [styles.more, pressed && { backgroundColor: C.surfaceSunk }]} accessibilityRole="button">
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
          <T v="caption" color={C.text2} style={{ flex: 1 }} selectable>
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

const makeStyles = (C) =>
  StyleSheet.create({
    scroll: { flexGrow: 0, flexShrink: 1 },
    who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 4 },
    section: { marginTop: 24, marginBottom: 10 },
    sectionRow: { marginTop: 24, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    group: { backgroundColor: C.surfaceSoft, borderRadius: RADIUS.card, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    groupHead: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, minHeight: 56 },
    rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    dot: { width: 10, height: 10, borderRadius: 5 },
    person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 52 },
    more: { paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    server: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  });
