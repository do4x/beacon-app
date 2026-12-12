import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { TASK, firstName } from '../labels';
import { useSession } from '../session';
import { F, RADIUS, useStyles, useTheme } from '../theme';
import { Button, Icon, T, buzz } from '../ui';
import Sheet from '../ui/Sheet';

const TYPES = ['medical', 'securitate', 'copil_pierdut', 'aglomeratie', 'toaleta', 'curatenie', 'tehnic', 'bar_logistica', 'altele'];
// Medical emergencies and lost children are urgent by definition on the server; preselect it here too.
const URGENT_BY_DEFAULT = new Set(['medical', 'copil_pierdut']);

// Something a staff member saw: the server turns it into a task at their position and the dispatcher hands
// it to the nearest free person with the right skills (who might be the reporter).
export default function ReportSheet({ visible, onClose, onSent }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { report, me } = useSession();
  const [type, setType] = useState(null);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!visible) return;
    setType(null);
    setText('');
    setUrgent(false);
    setError(null);
  }, [visible]);

  const choose = (t) => {
    buzz('select');
    setType(t);
    setUrgent(URGENT_BY_DEFAULT.has(t));
  };

  const send = async () => {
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
      onClose();
    } catch (e) {
      buzz('alert');
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Raportează"
      footer={<Button title="Trimite raportul" icon="send" onPress={send} loading={busy} disabled={!type} style={{ marginTop: 16 }} />}
    >
      <T v="caption" color={C.text3} style={{ marginTop: -4, marginBottom: 14 }}>
        Locul e poziția ta ({me?.zone_name ?? '–'}). Dispecerul trimite automat cel mai apropiat coleg liber.
      </T>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {TYPES.map((t) => {
          const on = t === type;
          return (
            <Pressable
              key={t}
              onPress={() => choose(t)}
              style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && !on && { backgroundColor: C.surfaceSunk }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={TASK[t].label}
            >
              <Icon name={TASK[t].icon} size={22} color={on ? C.onAccent : C.text2} />
              <T v="caption" color={on ? C.onAccent : C.text2} style={{ fontFamily: F.bodySemi }} numberOfLines={1}>
                {TASK[t].label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Ce s-a întâmplat? (opțional)"
        placeholderTextColor={C.placeholder}
        style={styles.input}
        multiline
        maxLength={300}
        maxFontSizeMultiplier={1.6}
      />
      <View style={styles.urgent}>
        <View style={{ flex: 1 }}>
          <T v="bodyStrong">Urgent</T>
          <T v="caption" color={C.text3}>
            Trimite mai mulți oameni și anunță coordonatorul
          </T>
        </View>
        <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: C.critical, false: C.surfaceSunk }} accessibilityLabel="Urgent" />
      </View>
      {!!error && (
        <T v="caption" color={C.criticalText} style={{ marginTop: 10 }}>
          {error}
        </T>
      )}
    </Sheet>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: {
      width: '31.5%',
      flexGrow: 1,
      height: 76,
      borderRadius: RADIUS.md,
      borderCurve: 'continuous',
      backgroundColor: C.surfaceSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 4,
    },
    tileOn: { backgroundColor: C.accentFill, borderColor: C.accentFill },
    input: {
      marginTop: 14,
      minHeight: 64,
      maxHeight: 120,
      borderRadius: RADIUS.md,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: C.borderStrong,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 12,
      fontFamily: F.body,
      fontSize: 15,
      color: C.text,
      textAlignVertical: 'top',
    },
    urgent: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  });
