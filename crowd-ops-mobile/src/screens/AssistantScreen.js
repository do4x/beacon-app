import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { staffApi } from '../api/staff';
import { firstName } from '../labels';
import { useSession } from '../session';
import { F, RADIUS, useStyles, useTheme } from '../theme';
import { Icon, IconButton, Notice, Press, T, buzz } from '../ui';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

// The staff assistant from main (apps/server/src/staff/assistant.ts): Claude with tools over the same staff
// state, so "Am rezolvat sarcina" or "Raportează: …" really change things. The server keeps the conversation
// per session id; this screen only shows it and lists what the assistant did.

const SUGGEST_EMPLOYEE = ['Ce sarcini am?', 'Am mesaje necitite?', 'Am rezolvat sarcina', 'Intru în pauză', 'Raportează: cineva a leșinat lângă mine'];
const SUGGEST_COORDINATOR = ['Ce sarcini active avem?', 'Cine e liber la Medical lângă Arena?', 'Raportează: toaletă înfundată la Food Corner', 'Ce e în coadă?', 'Raportul de noapte, pe scurt'];
const UNAVAILABLE = 'Asistentul AI nu e disponibil';

const newSession = (me) => `mob-${me}-${Date.now().toString(36)}`;

export default function AssistantScreen() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  const [sessionId, setSessionId] = useState(() => newSession(s.meId));
  const [turns, setTurns] = useState([]); // {id, role:'me'|'ai', text, actions?, error?}
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [focused, setFocused] = useState(false);
  const scroll = useRef(null);

  // Another person on this phone starts a new conversation.
  useEffect(() => {
    setSessionId(newSession(s.meId));
    setTurns([]);
  }, [s.meId]);

  const coordinator = s.me?.role === 'coordinator';
  const suggestions = coordinator ? SUGGEST_COORDINATOR : SUGGEST_EMPLOYEE;

  const ask = async (q) => {
    const message = q.trim();
    if (!message || thinking) return;
    buzz('tap');
    setText('');
    setTurns((t) => [...t, { id: `u${Date.now()}`, role: 'me', text: message }]);
    setThinking(true);
    try {
      const r = await staffApi.assistant(s.meId, sessionId, message);
      setTurns((t) => [...t, { id: `a${Date.now()}`, role: 'ai', text: r.reply, actions: r.actions ?? [] }]);
      if (r.actions?.length) {
        buzz('success');
        s.reloadOps();
        s.reloadChannels();
      }
    } catch (e) {
      setTurns((t) => [...t, { id: `e${Date.now()}`, role: 'ai', error: true, text: e.timedOut ? 'Asistentul a răspuns prea greu. Încearcă din nou.' : e.message }]);
    } finally {
      setThinking(false);
    }
  };

  const reset = async () => {
    buzz('select');
    staffApi.assistantReset(s.meId, sessionId).catch(() => {});
    setSessionId(newSession(s.meId));
    setTurns([]);
  };

  const bottomGap = focused ? 8 : TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 12;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={{ flex: 1 }}>
          <T v="display" accessibilityRole="header">
            Asistent
          </T>
          <T v="caption" color={C.text3}>
            {s.me ? `Știe ce știe dispeceratul și poate acționa în numele tău, ${firstName(s.me.name)}.` : ' '}
          </T>
        </View>
        {turns.length > 0 && <IconButton name="refresh" label="Conversație nouă" onPress={reset} />}
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, flexGrow: 1 }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {turns.length === 0 ? (
          <Empty suggestions={suggestions} onPick={ask} />
        ) : (
          turns.map((t) => <Turn key={t.id} t={t} />)
        )}
        {thinking && <Typing />}
      </ScrollView>

      <View style={[styles.composerWrap, { paddingBottom: bottomGap }]}>
        <View style={styles.composer}>
          <Icon name="spark" size={18} color={C.accent} style={{ marginBottom: 11 }} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Întreabă sau cere ceva…"
            placeholderTextColor={C.placeholder}
            style={styles.input}
            multiline
            maxLength={2000}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxFontSizeMultiplier={1.6}
            accessibilityLabel="Mesaj pentru asistent"
              {...WEB_ONE_ROW}
          />
          <Press
            onPress={() => ask(text)}
            disabled={!text.trim() || thinking}
            accessibilityRole="button"
            accessibilityLabel="Trimite"
            style={[styles.send, { backgroundColor: !text.trim() || thinking ? C.surfaceSunk : C.accentFill }]}
          >
            <Icon name="send" size={18} color={!text.trim() || thinking ? C.text3 : C.onAccent} strokeWidth={2.4} />
          </Press>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Empty({ suggestions, onPick }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', gap: 14 }}>
      <View style={styles.intro}>
        <View style={styles.spark}>
          <Icon name="spark" size={22} color={C.onAccent} />
        </View>
        <T v="body" color={C.text2}>
          Întreabă de sarcini, colegi liberi sau mesaje. Spune-i „Am rezolvat” sau „Raportează: …” și o face pentru tine.
        </T>
      </View>
      <View style={styles.chips}>
        {suggestions.map((q, i) => (
          <Animated.View key={q} entering={FadeInDown.delay(40 + i * 45).duration(240)}>
            <Press onPress={() => onPick(q)} style={styles.chip} accessibilityRole="button" accessibilityLabel={q}>
              <T v="label" color={C.text}>
                {q}
              </T>
            </Press>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

function Turn({ t }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { goToChannel } = useSession();
  if (t.role === 'me') {
    return (
      <Animated.View entering={FadeInDown.duration(200)} style={styles.meBubble}>
        <T v="body" color={C.onAccent}>
          {t.text}
        </T>
      </Animated.View>
    );
  }
  if (t.error || t.text?.startsWith(UNAVAILABLE)) {
    return (
      <Animated.View entering={FadeIn.duration(200)} style={{ marginTop: 14 }}>
        <Notice tone={t.error ? 'critical' : 'warn'} icon={t.error ? 'alert' : 'server'} text={t.error ? t.text : 'Asistentul nu e pornit pe server: lipsește cheia ANTHROPIC_API_KEY. Restul aplicației merge normal.'} />
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.aiRow}>
      <View style={styles.aiMark}>
        <Icon name="spark" size={14} color={C.onAccent} />
      </View>
      <View style={{ flex: 1, gap: 10 }}>
        <T v="body" selectable>
          {t.text}
        </T>
        {t.actions?.map((a, i) => (
          <View key={i} style={[styles.receipt, !a.ok && { backgroundColor: C.criticalSoft }]}>
            <Icon name={a.ok ? 'check' : 'close'} size={16} color={a.ok ? C.okText : C.criticalText} strokeWidth={2.6} />
            <T v="caption" color={a.ok ? C.text2 : C.criticalText} style={{ flex: 1 }}>
              {a.summary}
            </T>
            {!!a.channel_id && (
              <Pressable onPress={() => goToChannel(a.channel_id)} hitSlop={8} accessibilityRole="link">
                <T v="label" color={C.accent}>
                  Deschide
                </T>
              </Pressable>
            )}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

function Typing() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.aiRow} accessibilityLabel="Asistentul scrie">
      <View style={styles.aiMark}>
        <Icon name="spark" size={14} color={C.onAccent} />
      </View>
      <View style={styles.dots}>
        {[0, 1, 2].map((i) => (
          <Dot key={i} i={i} />
        ))}
      </View>
    </Animated.View>
  );
}

function Dot({ i }) {
  const { C } = useTheme();
  const reduce = useReducedMotion();
  const v = useSharedValue(0.3);
  useEffect(() => {
    if (reduce) return;
    const ease = Easing.inOut(Easing.quad);
    v.value = withDelay(i * 140, withRepeat(withSequence(withTiming(1, { duration: 380, easing: ease }), withTiming(0.3, { duration: 380, easing: ease })), -1));
  }, [i, reduce, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 2 }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.text3 }, style]} />;
}

// react-native-web makes a multiline input two rows tall by default; start at one like on phones.
const WEB_ONE_ROW = Platform.OS === 'web' ? { rows: 1 } : null;

const makeStyles = (C) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
    intro: { gap: 12, padding: 16, borderRadius: RADIUS.card, borderCurve: 'continuous', backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    spark: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.accentFill, alignItems: 'center', justifyContent: 'center' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.pill, backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.borderStrong },
    meBubble: { alignSelf: 'flex-end', maxWidth: '82%', marginTop: 14, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomRightRadius: 6, borderCurve: 'continuous', backgroundColor: C.accentFill },
    aiRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
    aiMark: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.accentFill, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    receipt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.md, borderCurve: 'continuous', backgroundColor: C.okSoft },
    dots: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 26 },
    composerWrap: { paddingHorizontal: 12, paddingTop: 8 },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      padding: 4,
      paddingLeft: 14,
      borderRadius: 26,
      backgroundColor: C.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.borderStrong,
      shadowColor: C.shadow,
      shadowOpacity: C.scheme === 'dark' ? 0 : 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    input: { flex: 1, minHeight: 44, maxHeight: 120, paddingTop: 12, paddingBottom: 12, fontFamily: F.body, fontSize: 15, color: C.text },
    send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  });
