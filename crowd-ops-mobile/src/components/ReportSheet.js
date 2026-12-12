import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { TASK, firstName } from '../labels';
import { useSession } from '../session';
import { F, RADIUS, raisedCard, useStyles, useTheme } from '../theme';
import { Button, Icon, Notice, T, buzz } from '../ui';
import Sheet from '../ui/Sheet';

const TYPES = ['medical', 'securitate', 'copil_pierdut', 'aglomeratie', 'toaleta', 'curatenie', 'tehnic', 'bar_logistica', 'altele'];
const URGENT_BY_DEFAULT = new Set(['medical', 'copil_pierdut']);

export default function ReportSheet({ visible, onClose, onSent }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { report, me } = useSession();
  const [type, setType] = useState(null);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState(null);
  const sending = useRef(null);

  const close = () => {
    if (sending.current) sending.current.dismissed = true;
    setType(null);
    setText('');
    setUrgent(false);
    setFocused(false);
    setError(null);
    onClose();
  };

  const choose = (next) => {
    buzz('select');
    setType(next);
    setUrgent(URGENT_BY_DEFAULT.has(next));
  };

  const send = async () => {
    if (!type || sending.current) return;
    const attempt = { dismissed: false };
    sending.current = attempt;
    setBusy(true);
    setError(null);
    try {
      const task = await report({ type, description: text.trim() || TASK[type].label, urgent });
      buzz('success');
      const worker = task.assignees?.find((a) => a.role === 'worker');
      onSent?.(
        task.status === 'in_coada'
          ? 'Raport trimis. Nimeni liber acum: sarcina e în coadă.'
          : worker
            ? `Raport trimis. ${worker.staff_id === me?.id ? 'Ți-a fost asignat ție' : `Merge ${firstName(worker.name)}`}${worker.distance_m != null ? `, ${worker.distance_m} m` : ''}.`
            : 'Raport trimis.',
      );
      if (!attempt.dismissed) close();
    } catch (e) {
      if (!attempt.dismissed) {
        buzz('alert');
        setError(e.message);
      }
    } finally {
      sending.current = null;
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Raportează"
      footer={<Button title="Trimite raportul" icon="send" onPress={send} loading={busy} disabled={!type} style={styles.submit} />}
    >
      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.place}>
          <View style={styles.placeIcon}><Icon name="pin" size={20} color={C.skyText} /></View>
          <View style={styles.expand}>
            <T v="eyebrow" color={C.skyText}>Locul raportului</T>
            <T v="heading" style={styles.placeTitle}>{me?.zone_name ?? 'Poziția ta'}</T>
            <T v="caption" color={C.text2}>Dispecerul trimite automat cel mai apropiat coleg liber.</T>
          </View>
        </View>

        <T v="heading" style={styles.sectionTitle} accessibilityRole="header">Tipul incidentului</T>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Tipul incidentului">
          {TYPES.map((item) => {
            const selected = item === type;
            return (
              <Pressable
                key={item}
                onPress={() => choose(item)}
                style={({ pressed }) => [styles.tile, selected && styles.tileOn, pressed && styles.tilePressed]}
                accessibilityRole="radio"
                aria-checked={selected}
                accessibilityLabel={TASK[item].label}
              >
                <View style={[styles.typeIcon, selected && styles.typeIconOn]}>
                  <Icon name={TASK[item].icon} size={20} color={selected ? C.onAccent : C.text2} />
                </View>
                <T v="label" color={selected ? C.text : C.text2} style={styles.typeName} numberOfLines={2}>{TASK[item].label}</T>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Ce s-a întâmplat? (opțional)"
          placeholderTextColor={C.placeholder}
          style={[styles.input, focused && styles.inputFocused]}
          multiline
          maxLength={300}
          maxFontSizeMultiplier={1.6}
          accessibilityLabel="Descrierea incidentului"
        />
        <View style={[styles.urgent, urgent && styles.urgentOn]}>
          <View style={styles.expand}>
            <T v="heading" color={urgent ? C.criticalText : C.text}>Urgent</T>
            <T v="caption" color={C.text3}>Trimite mai mulți oameni și anunță coordonatorul</T>
          </View>
          <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: C.critical, false: C.surfaceSunk }} thumbColor={urgent ? '#FFFFFF' : C.text3} accessibilityLabel="Urgent" />
        </View>
        {!!error && <Notice tone="critical" text={error} style={styles.feedback} />}
      </ScrollView>
    </Sheet>
  );
}

const makeStyles = (C) => StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  expand: { flex: 1, minWidth: 0 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: RADIUS.card, borderCurve: 'continuous', backgroundColor: C.skySoft },
  placeIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  placeTitle: { marginVertical: 2 },
  sectionTitle: { marginTop: 16, marginBottom: 8, marginLeft: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 76,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    backgroundColor: C.surfaceSoft,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 3,
    paddingVertical: 5,
  },
  tileOn: { backgroundColor: C.accentSoft, borderColor: C.accent },
  tilePressed: { opacity: 0.75 },
  typeIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceSunk },
  typeIconOn: { backgroundColor: C.accentFill },
  typeName: { textAlign: 'center' },
  input: {
    marginTop: 12,
    minHeight: 66,
    maxHeight: 120,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceSoft,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: F.body,
    fontSize: 16,
    color: C.text,
    textAlignVertical: 'top',
  },
  inputFocused: { borderColor: C.accent },
  urgent: { ...raisedCard(C), flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 10, padding: 12 },
  urgentOn: { backgroundColor: C.criticalSoft },
  feedback: { marginTop: 9 },
  submit: { marginTop: 12 },
});
