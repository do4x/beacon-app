import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COORDINATOR, senderName, unreadIn, useChat, useIncidents, visibleChannels } from '../shared';
import { F, useStyles, useTheme } from '../theme';
import { buzz, Count, PressScale } from './Controls';

// Staff chat: the same channels, unread rules and read receipts as the web ChatPanel
// (crowd-ops/src/components/ChatPanel.jsx), drawn with native views.

const GROUPS = [
  ['broadcast', 'Broadcast'],
  ['zone', 'Zones'],
  ['department', 'Departments'],
  ['incident', 'Incidents'],
];

const hhmm = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function ChatView({ viewerId }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { state, post, markRead, markSeen } = useChat();
  const { staffById, incidents } = useIncidents();
  const insets = useSafeAreaInsets();
  const [openId, setOpenId] = useState(null);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef(null);
  const isCoord = viewerId === COORDINATOR.id;

  const channels = useMemo(() => visibleChannels(state.channels, viewerId, staffById, incidents), [state.channels, viewerId, staffById, incidents]);
  const open = channels.find((c) => c.id === openId) || null;
  const msgs = open ? state.messages.filter((m) => m.channel === open.id) : [];

  useEffect(() => {
    if (openId && !open) setOpenId(null);
  }, [openId, open]);

  // Opening a channel marks it as seen, except Broadcast, which staff confirm message by message.
  useEffect(() => {
    if (!open) return;
    if (!(open.kind === 'broadcast' && !isCoord)) markSeen(viewerId, open.id);
  }, [open?.id, msgs.length, viewerId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) {
    return (
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: 24 + insets.bottom }]}>
        {GROUPS.map(([kind, label]) => {
          const list = channels.filter((c) => c.kind === kind).sort((a, b) => Number(a.archived) - Number(b.archived));
          if (!list.length) return null;
          return (
            <View key={kind} style={{ marginBottom: 10 }}>
              <Text style={styles.groupLabel}>{label}</Text>
              {list.map((c) => {
                const unread = unreadIn(state, c, viewerId);
                const last = state.messages.filter((m) => m.channel === c.id).at(-1);
                return (
                  <PressScale
                    key={c.id}
                    style={[styles.row, c.archived && { opacity: 0.55 }]}
                    onPress={() => setOpenId(c.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name}, ${unread} unread`}
                  >
                    <View style={styles.rowTop}>
                      <Text style={styles.rowName}>{c.name}</Text>
                      {c.archived && <Text style={styles.archived}>Archived</Text>}
                      <View style={{ marginLeft: 'auto' }}>{unread > 0 && <Count n={unread} />}</View>
                    </View>
                    {last && (
                      <Text style={styles.rowLast} numberOfLines={1}>
                        {senderName(last.from, staffById)}: {last.text}
                      </Text>
                    )}
                  </PressScale>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    );
  }

  const canPost = !open.archived && (open.kind !== 'broadcast' || isCoord);
  const send = () => {
    if (!draft.trim()) return;
    buzz();
    post(open.id, viewerId, draft);
    setDraft('');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.head}>
        <PressScale style={styles.back} onPress={() => setOpenId(null)} accessibilityRole="button" accessibilityLabel="Back to channels">
          <Text style={styles.backText}>‹ Channels</Text>
        </PressScale>
        <Text style={styles.headName}>{open.name}</Text>
        {open.archived && <Text style={styles.archived}>Archived</Text>}
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.msgs}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        keyboardDismissMode="interactive"
      >
        {!msgs.length && <Text style={styles.muted}>No messages yet.</Text>}
        {msgs.map((m) => {
          const mine = m.from === viewerId;
          const system = m.from === 'SYSTEM';
          if (system) {
            return (
              <View key={m.id} style={styles.system}>
                <Text style={styles.systemText}>{m.text}</Text>
              </View>
            );
          }
          return (
            <View key={m.id} style={[styles.msg, mine && styles.msgMine]}>
              <Text style={[styles.meta, mine && { color: 'rgba(255,255,255,0.75)' }]}>
                {senderName(m.from, staffById)} · {hhmm(m.ts)}
              </Text>
              <Text style={[styles.msgText, mine && { color: '#FFFFFF' }]}>{m.text}</Text>
              {open.kind === 'broadcast' &&
                !isCoord &&
                (m.readBy.includes(viewerId) ? (
                  <Text style={styles.readOk}>✓ Read</Text>
                ) : (
                  <PressScale
                    style={styles.markRead}
                    onPress={() => {
                      buzz();
                      markRead(m.id, viewerId);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.markReadText}>Mark as read</Text>
                  </PressScale>
                ))}
            </View>
          );
        })}
      </ScrollView>

      {canPost ? (
        <View style={[styles.inputRow, { paddingBottom: 10 + insets.bottom }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${open.name}`}
            placeholderTextColor={C.placeholder}
            returnKeyType="send"
            onSubmitEditing={send}
            accessibilityLabel="Message"
          />
          <PressScale style={[styles.send, !draft.trim() && { opacity: 0.4 }]} disabled={!draft.trim()} onPress={send} accessibilityRole="button" accessibilityLabel="Send">
            <Text style={styles.sendText}>Send</Text>
          </PressScale>
        </View>
      ) : (
        <View style={[styles.readonly, { marginBottom: 12 + insets.bottom }]}>
          <Text style={styles.readonlyText}>{open.archived ? 'Archived · read-only' : 'Only coordinators can post announcements.'}</Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    list: { padding: 16 },
    groupLabel: { fontFamily: F.display, fontSize: 13, color: C.text2, marginBottom: 6 },
    row: { minHeight: 56, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 6, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderSoft },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rowName: { fontFamily: F.bodyBold, fontSize: 15, color: C.text },
    rowLast: { fontFamily: F.body, fontSize: 12.5, color: C.text3, marginTop: 2 },
    archived: { fontFamily: F.bodyBold, fontSize: 10, color: C.text3, backgroundColor: C.surface3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },

    head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
    back: { minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, justifyContent: 'center' },
    backText: { fontFamily: F.bodySemi, fontSize: 13, color: C.text2 },
    headName: { fontFamily: F.display, fontSize: 17, color: C.text },

    msgs: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
    muted: { fontFamily: F.body, color: C.text3, fontSize: 13 },
    msg: {
      alignSelf: 'flex-start',
      maxWidth: '88%',
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.borderSoft,
      borderRadius: 18,
      borderBottomLeftRadius: 6,
      paddingVertical: 9,
      paddingHorizontal: 12,
    },
    msgMine: { alignSelf: 'flex-end', backgroundColor: C.mine, borderColor: 'transparent', borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
    meta: { fontFamily: F.body, fontSize: 11, color: C.text3, marginBottom: 2 },
    msgText: { fontFamily: F.body, fontSize: 15, lineHeight: 21, color: C.text },
    system: { borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: C.criticalBorder, backgroundColor: C.criticalBg, padding: 10 },
    systemText: { fontFamily: F.bodySemi, fontSize: 12.5, color: C.criticalText, textAlign: 'center' },
    readOk: { marginTop: 6, fontFamily: F.bodyBold, fontSize: 12, color: C.okText },
    markRead: { marginTop: 8, minHeight: 42, borderRadius: 21, backgroundColor: C.warn, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    markReadText: { fontFamily: F.display, fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', color: C.warnInk },

    inputRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, backgroundColor: C.bg },
    input: { flex: 1, minHeight: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, fontFamily: F.body, fontSize: 16, color: C.text },
    send: { minHeight: 46, paddingHorizontal: 18, borderRadius: 23, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
    sendText: { fontFamily: F.display, fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', color: C.onInk },
    readonly: { marginHorizontal: 16, padding: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: C.border },
    readonlyText: { fontFamily: F.body, fontSize: 12.5, color: C.text3, textAlign: 'center' },
  });
