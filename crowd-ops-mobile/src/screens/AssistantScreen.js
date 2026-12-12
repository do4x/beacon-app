import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { staffApi } from '../api/staff';
import { firstName } from '../labels';
import { useSession } from '../session';
import { BEACON_HEADER, F, RADIUS, raisedCard, useStyles, useTheme } from '../theme';
import { Icon, IconButton, Notice, Press, T, buzz } from '../ui';
import ScreenHeader from '../ui/ScreenHeader';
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

  const bottomGap = focused && Platform.OS !== 'web' ? 8 : TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 12;
  const disabled = !text.trim() || thinking;
  const newConversation = turns.length > 0 && (
    <IconButton
      name="refresh"
      label="Conversație nouă"
      color={C.onAccent}
      style={styles.reset}
      onPress={reset}
    />
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader title="Asistent" action={newConversation} compact />

      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={styles.messageList}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {turns.length === 0 ? (
          <Empty firstName={s.me && firstName(s.me.name)} suggestions={suggestions} onPick={ask} />
        ) : (
          turns.map((turn) => <Turn key={turn.id} t={turn} />)
        )}
        {thinking && <Typing />}
      </ScrollView>

      <View style={[styles.composerWrap, { paddingBottom: bottomGap }]}>
        <View style={[styles.composer, focused && styles.composerFocused]}>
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
        </View>
        <Press
          onPress={() => ask(text)}
          disabled={disabled}
          aria-disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Trimite"
          style={[styles.send, disabled && styles.sendDisabled]}
        >
          <Icon name="send" size={21} color={disabled ? C.text3 : C.onAccent} strokeWidth={2.25} />
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

function Empty({ firstName, suggestions, onPick }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={styles.intro}>
        <View style={styles.introMark}>
          <Icon name="spark" size={22} color={C.skyText} />
        </View>
        <View style={styles.introText}>
          <T v="heading">{firstName ? `Cu ce te pot ajuta, ${firstName}?` : 'Cu ce te pot ajuta?'}</T>
          <T v="caption" color={C.text2}>Verifică sarcini, colegi sau mesaje și raportează un incident.</T>
        </View>
      </View>
      <View style={styles.suggestions}>
        {suggestions.map((question) => (
          <Press
            key={question}
            onPress={() => onPick(question)}
            style={styles.suggestion}
            accessibilityRole="button"
            accessibilityLabel={question}
          >
            <T v="label" style={styles.suggestionLabel}>{question}</T>
            <Icon name="right" size={16} color={C.text3} />
          </Press>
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
      <Animated.View entering={FadeIn.duration(150)} style={[styles.bubble, styles.meBubble]}>
        <T v="body" selectable style={styles.messageText}>{t.text}</T>
      </Animated.View>
    );
  }
  if (t.error || t.text?.startsWith(UNAVAILABLE)) {
    return (
      <Animated.View entering={FadeIn.duration(150)} style={styles.error}>
        <Notice tone={t.error ? 'critical' : 'warn'} icon={t.error ? 'alert' : 'server'} text={t.error ? t.text : 'Asistentul nu e pornit pe server: lipsește cheia ANTHROPIC_API_KEY. Restul aplicației merge normal.'} />
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.aiRow}>
      <View style={styles.aiMark}>
        <Icon name="spark" size={16} color={C.skyText} />
      </View>
      <View style={styles.aiContent}>
        <View style={[styles.bubble, styles.aiBubble]}>
          <T v="body" selectable style={styles.messageText}>{t.text}</T>
        </View>
        {t.actions?.map((a, i) => (
          <View key={i} style={[styles.receipt, !a.ok && styles.receiptFailed]}>
            <Icon name={a.ok ? 'check' : 'close'} size={16} color={a.ok ? C.okText : C.criticalText} strokeWidth={2.6} />
            <T v="caption" color={a.ok ? C.text2 : C.criticalText} style={{ flex: 1 }}>
              {a.summary}
            </T>
            {!!a.channel_id && (
              <Press onPress={() => goToChannel(a.channel_id)} style={styles.actionLink} accessibilityRole="link">
                <T v="label" color={C.accent}>Deschide</T>
              </Press>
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
    <Animated.View entering={FadeIn.duration(150)} style={styles.aiRow} accessible accessibilityLabel="Asistentul scrie" aria-live="polite">
      <View style={styles.aiMark}>
        <Icon name="spark" size={16} color={C.skyText} />
      </View>
      <View style={[styles.bubble, styles.aiBubble, styles.dots]}>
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
  const progress = useSharedValue(0.3);
  useEffect(() => {
    if (reduce) return;
    const easing = Easing.inOut(Easing.quad);
    const timing = { duration: 380, easing };
    progress.set(withDelay(i * 140, withRepeat(withSequence(withTiming(1, timing), withTiming(0.3, timing)), -1)));
    return () => cancelAnimation(progress);
  }, [i, progress, reduce]);
  const style = useAnimatedStyle(() => {
    const value = progress.get();
    return { opacity: value, transform: [{ translateY: (1 - value) * 2 }] };
  });
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.text3 }, style]} />;
}

// react-native-web makes a multiline input two rows tall by default; start at one like on phones.
const WEB_ONE_ROW = Platform.OS === 'web' ? { rows: 1 } : null;

const makeStyles = (C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.conversation },
    reset: { backgroundColor: BEACON_HEADER.accent, borderWidth: 0 },
    scroll: { flex: 1 },
    messageList: { flexGrow: 1, gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
    empty: { gap: 12 },
    intro: { ...raisedCard(C), flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 2 },
    introMark: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.skySoft, alignItems: 'center', justifyContent: 'center' },
    introText: { flex: 1, minWidth: 0, gap: 3 },
    suggestions: { gap: 6 },
    suggestion: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, minHeight: 44, borderRadius: 18, borderCurve: 'continuous', backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    suggestionLabel: { flex: 1, minWidth: 0 },
    bubble: { paddingHorizontal: 15, paddingVertical: 11, borderRadius: 21, borderCurve: 'continuous' },
    meBubble: { alignSelf: 'flex-end', maxWidth: '83%', borderBottomRightRadius: 7, backgroundColor: C.messageOutgoing },
    aiBubble: { alignSelf: 'flex-start', maxWidth: '100%', borderBottomLeftRadius: 7, backgroundColor: C.messageIncoming },
    aiRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    aiMark: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.skySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
    aiContent: { flexShrink: 1, minWidth: 0, maxWidth: '88%', gap: 8 },
    messageText: { ...(Platform.OS === 'web' ? { overflowWrap: 'anywhere' } : null), lineHeight: 22 },
    error: { alignSelf: 'stretch' },
    receipt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6, minHeight: 44, borderRadius: RADIUS.md, borderCurve: 'continuous', backgroundColor: C.okSoft },
    receiptFailed: { backgroundColor: C.criticalSoft },
    actionLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
    dots: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 38 },
    composerWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 16, paddingTop: 11, backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    composer: { flex: 1, minWidth: 0, paddingHorizontal: 16, borderRadius: 24, borderCurve: 'continuous', backgroundColor: C.surfaceSoft, borderWidth: 1, borderColor: C.border },
    composerFocused: { borderColor: C.accent },
    input: { minHeight: 46, maxHeight: 116, paddingTop: 11, paddingBottom: 11, fontFamily: F.body, fontSize: 16, lineHeight: 22, color: C.text, textAlignVertical: 'top' },
    send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accentFill },
    sendDisabled: { backgroundColor: C.surfaceSunk },
  });
