import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BROADCAST_ID, clockTime, staffApi, useChannelMessages } from '../api/staff';
import { CHANNEL_KIND, KIND_ORDER, deptMeta, firstName, taskMeta } from '../labels';
import { useSession } from '../session';
import { F, RADIUS, useStyles, useTheme } from '../theme';
import { Avatar, Badge, Button, Icon, IconButton, Notice, Press, StatusShade, T, buzz } from '../ui';
import Sheet from '../ui/Sheet';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

// Staff chat from the server (apps/server staff channels): announcements, one channel per incident, zones,
// departments and direct messages. Same rules as main's apps/mobile ChatTab.

export default function ChatScreen() {
  const { openChannel } = useSession();
  return openChannel ? <Thread key={openChannel} id={openChannel} /> : <ChannelList />;
}

// ------------------------------------------------------------------ helpers

const startsWithWord = (s) => /^[A-Za-zĂÂÎȘŞȚŢăâîșşțţ0-9]/.test(s);
const stripEmoji = (name = '') => (startsWithWord(name) ? name : name.replace(/^\S+\s+/, ''));

export function channelTitle(c, { people, ops, meId }) {
  if (c.kind === 'dm' && c.member_ids.length === 2) {
    const other = c.member_ids.find((id) => id !== meId);
    return people.get(other)?.name ?? other;
  }
  if (c.kind === 'incident') {
    const t = ops?.tasks?.find((x) => x.id === c.task_id);
    if (t) return `${taskMeta(t.type).label} · ${t.zone_name}`;
    // the channel can arrive a poll before its task: its name is "🚨 tsk-004 · medical · Food Corner"
    const [, type, zone] = stripEmoji(c.name).split(' · ');
    if (type && zone) return `${taskMeta(type).label} · ${zone}`;
  }
  if (c.id === BROADCAST_ID) return 'Anunțuri';
  return stripEmoji(c.name);
}

const authorName = (id, people) => (id === 'system' ? 'Sistem' : id.startsWith('fan:') ? 'Raport public' : (people.get(id)?.name ?? id));

// ------------------------------------------------------------------ list

function ChannelList() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  const [newDm, setNewDm] = useState(false);

  const sections = useMemo(() => {
    const live = s.channels.filter((c) => !c.archived);
    const out = KIND_ORDER.map((k) => ({ key: k, title: CHANNEL_KIND[k].label, data: live.filter((c) => c.kind === k) })).filter((sec) => sec.data.length);
    const closed = s.channels.filter((c) => c.archived).slice(0, 5);
    if (closed.length) out.push({ key: 'archived', title: 'Incidente închise', data: closed });
    return out;
  }, [s.channels]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SectionList
        sections={sections}
        keyExtractor={(c) => c.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 28 }}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <T v="display" accessibilityRole="header">
              Chat
            </T>
            <IconButton name="plus" label="Mesaj nou" onPress={() => setNewDm(true)} />
          </View>
        }
        ListEmptyComponent={
          <View style={{ paddingVertical: 60, alignItems: 'center', gap: 12 }}>
            {s.online === false ? <Icon name="server" size={26} color={C.text3} /> : <ActivityIndicator color={C.text3} />}
            <T v="label" color={C.text3}>
              {s.online === false ? 'Serverul nu răspunde' : 'Se încarcă canalele…'}
            </T>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <T v="eyebrow" color={C.text3} style={styles.sectionTitle}>
            {section.title}
          </T>
        )}
        renderItem={({ item, index, section }) => <ChannelRow c={item} first={index === 0} last={index === section.data.length - 1} />}
        SectionSeparatorComponent={() => <View style={{ height: 4 }} />}
      />
      <StatusShade />
      <NewDmSheet visible={newDm} onClose={() => setNewDm(false)} />
    </View>
  );
}

function ChannelRow({ c, first, last }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const s = useSession();
  const title = channelTitle(c, s);
  const m = c.last_message;
  const isDm = c.kind === 'dm' && c.member_ids.length === 2;
  const other = isDm ? s.people.get(c.member_ids.find((id) => id !== s.meId)) : null;
  const pendingAck = c.id === BROADCAST_ID && c.unread > 0;
  const preview = m ? (m.kind === 'system' ? m.text : `${m.author_id === s.meId ? 'Tu' : firstName(authorName(m.author_id, s.people))}: ${m.text}`) : 'Niciun mesaj încă';

  return (
    <Pressable
      onPress={() => s.setOpenChannel(c.id)}
      style={({ pressed }) => [styles.row, first && styles.rowFirst, last && styles.rowLast, !first && styles.line, pendingAck && { backgroundColor: C.skySoft }, pressed && { backgroundColor: C.surfaceSunk }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}${c.archived ? ', închis' : c.unread ? `, ${c.unread} necitite` : ''}`}
    >
      {isDm ? (
        <Avatar name={other?.name ?? '?'} color={deptMeta(other?.department).color} size={42} />
      ) : (
        <View style={[styles.kindIcon, c.kind === 'incident' && !c.archived && { backgroundColor: C.criticalSoft }, pendingAck && { backgroundColor: C.sky }]}>
          <Icon name={CHANNEL_KIND[c.kind]?.icon ?? 'hash'} size={19} color={c.kind === 'incident' && !c.archived ? C.criticalText : pendingAck ? '#0B0B12' : C.text2} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T v="bodyStrong" numberOfLines={1} style={{ flex: 1 }} color={c.archived ? C.text3 : C.text}>
            {title}
          </T>
          {!!m && (
            <T v="caption" color={c.unread ? C.accent : C.text3} style={{ fontVariant: ['tabular-nums'] }}>
              {clockTime(m.created_at)}
            </T>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T v="caption" color={c.unread ? C.text2 : C.text3} numberOfLines={1} style={{ flex: 1 }}>
            {pendingAck ? 'Anunț nou: confirmă că l-ai citit' : preview}
          </T>
          <Badge n={c.archived ? 0 : c.unread} />
        </View>
      </View>
    </Pressable>
  );
}

function NewDmSheet({ visible, onClose }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { ops, meId, setOpenChannel, reloadChannels } = useSession();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (visible) {
      setQ('');
      setError(null);
    }
  }, [visible]);

  const people = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (ops?.people ?? [])
      .filter((p) => p.id !== meId && (!needle || p.name.toLowerCase().includes(needle) || deptMeta(p.department).name.toLowerCase().includes(needle) || p.zone_name?.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.on_shift) - Number(a.on_shift) || a.name.localeCompare(b.name));
  }, [ops?.people, q, meId]);

  const open = async (p) => {
    setBusy(p.id);
    setError(null);
    try {
      const ch = await staffApi.dm(meId, p.id);
      buzz('select');
      reloadChannels();
      onClose();
      setOpenChannel(ch.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Mesaj nou">
      <View style={styles.search}>
        <Icon name="person" size={18} color={C.text3} />
        <TextInput value={q} onChangeText={setQ} placeholder="Nume, departament sau zonă" placeholderTextColor={C.placeholder} style={styles.searchInput} autoCorrect={false} maxFontSizeMultiplier={1.6} />
      </View>
      {!!error && (
        <T v="caption" color={C.criticalText} style={{ marginTop: 8 }}>
          {error}
        </T>
      )}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1, marginTop: 10 }} keyboardShouldPersistTaps="handled">
        {people.map((p) => (
          <Pressable key={p.id} onPress={() => open(p)} style={({ pressed }) => [styles.person, pressed && { backgroundColor: C.surfaceSunk }]} accessibilityRole="button" accessibilityLabel={`Scrie-i lui ${p.name}`}>
            <Avatar name={p.name} color={deptMeta(p.department).color} size={36} />
            <View style={{ flex: 1 }}>
              <T v="label">{p.name}</T>
              <T v="caption" color={C.text3} numberOfLines={1}>
                {p.role === 'coordinator' ? 'Coordonator' : deptMeta(p.department).name} · {p.zone_name}
                {p.on_shift ? '' : ' · în afara turei'}
              </T>
            </View>
            {busy === p.id && <ActivityIndicator color={C.text3} />}
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}

// ------------------------------------------------------------------ thread

function Thread({ id }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSession();
  const { messages, channel, reload, error } = useChannelMessages(id, s.meId, true);
  const [pending, setPending] = useState([]);
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState(null);
  const [focused, setFocused] = useState(false);

  const listed = s.channels.find((c) => c.id === id);
  const ch = channel ?? listed;
  const title = ch ? channelTitle(ch, s) : '…';
  const member = ch?.member_ids?.includes(s.meId);
  const isBroadcast = id === BROADCAST_ID || ch?.kind === 'broadcast';
  const coordinator = s.me?.role === 'coordinator';
  const canWrite = !!ch && member && !ch.archived && (!isBroadcast || coordinator);

  // Leaving a conversation refreshes the list at once: opening it marked messages read on the server.
  useEffect(() => () => s.reloadChannels(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      s.setOpenChannel(null);
      return true;
    });
    return () => sub.remove();
  }, [s.setOpenChannel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Newest first for the inverted list; my unsent messages sit at the bottom until the server has them.
  const data = useMemo(() => [...pending.map((p) => ({ ...p, pending: true })), ...[...messages].reverse()], [messages, pending]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    const local = { id: `local-${Date.now()}`, author_id: s.meId, text: body, created_at: new Date().toISOString(), kind: 'text', read_by: {} };
    setPending((p) => [local, ...p]);
    setText('');
    setSendError(null);
    buzz('tap');
    try {
      await staffApi.post(id, s.meId, body);
      await reload();
      s.reloadChannels();
    } catch (e) {
      setSendError(e.message);
      setText(body);
    } finally {
      setPending((p) => p.filter((m) => m.id !== local.id));
    }
  };

  const subtitle = !ch
    ? ''
    : ch.archived
      ? 'Arhivat · incident închis'
      : isBroadcast
        ? 'De la coordonatori, pentru toată echipa'
        : `${ch.member_ids.length} ${ch.member_ids.length === 1 ? 'membru' : 'membri'}`;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.threadHeader, { paddingTop: insets.top + 6 }]}>
        <IconButton name="left" label="Înapoi la canale" tone="clear" onPress={() => s.setOpenChannel(null)} />
        <View style={{ flex: 1 }}>
          <T v="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </T>
          <T v="caption" color={C.text3} numberOfLines={1}>
            {subtitle}
          </T>
        </View>
      </View>

      <FlatList
        inverted
        data={data}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12 }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => <Message m={item} prev={data[index + 1]} broadcast={isBroadcast} onAck={() => Promise.all([reload(), s.reloadChannels()])} />}
        ListEmptyComponent={
          <View style={{ transform: [{ scaleY: -1 }], paddingVertical: 60, alignItems: 'center' }}>
            {error ? (
              <T v="caption" color={C.criticalText}>
                {error.message}
              </T>
            ) : channel ? (
              <T v="label" color={C.text3}>
                Niciun mesaj încă. Scrie primul.
              </T>
            ) : (
              <ActivityIndicator color={C.text3} />
            )}
          </View>
        }
      />

      <View style={[styles.composerWrap, { paddingBottom: focused ? 8 : Math.max(insets.bottom, 10) }]}>
        {!!sendError && <Notice tone="critical" text={sendError} style={{ marginBottom: 8 }} />}
        {canWrite ? (
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={isBroadcast ? 'Anunț pentru toată echipa…' : 'Mesaj…'}
              placeholderTextColor={C.placeholder}
              style={styles.input}
              multiline
              maxLength={2000}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              maxFontSizeMultiplier={1.6}
              accessibilityLabel="Mesaj"
              {...WEB_ONE_ROW}
            />
            <SendButton disabled={!text.trim()} onPress={send} />
          </View>
        ) : ch ? (
          <Notice
            icon={ch.archived ? 'lock' : isBroadcast ? 'megaphone' : 'lock'}
            text={ch.archived ? 'Incident închis. Canalul a fost arhivat.' : isBroadcast ? 'Doar coordonatorii scriu aici. Confirmă fiecare anunț cu „Am citit”.' : 'Nu ești membru al acestui canal. Poți doar citi.'}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function SendButton({ disabled, onPress }) {
  const { C } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Trimite"
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? C.surfaceSunk : C.accentFill }}
    >
      <Icon name="send" size={18} color={disabled ? C.text3 : C.onAccent} strokeWidth={2.4} />
    </Press>
  );
}

function Message({ m, prev, broadcast, onAck }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { meId, people } = useSession();
  const mine = m.author_id === meId;
  const [acking, setAcking] = useState(false);

  if (m.kind === 'system') {
    return (
      <Animated.View entering={FadeIn.duration(180)} style={styles.system}>
        <T v="caption" color={C.text3} style={{ textAlign: 'center' }}>
          {m.text}
        </T>
        <T v="caption" color={C.text3} style={{ fontVariant: ['tabular-nums'], opacity: 0.7 }}>
          {clockTime(m.created_at)}
        </T>
      </Animated.View>
    );
  }

  const author = people.get(m.author_id);
  const color = deptMeta(author?.department).color;

  if (broadcast) {
    const acked = mine || !!m.read_by?.[meId];
    const ack = async () => {
      setAcking(true);
      try {
        await staffApi.ack(m.id, meId);
        buzz('success');
        await onAck();
      } finally {
        setAcking(false);
      }
    };
    return (
      <Animated.View entering={FadeInDown.duration(220)} style={[styles.announce, !acked && { borderColor: C.sky, borderWidth: 1.5 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar name={authorName(m.author_id, people)} color={color} size={24} />
          <T v="label" style={{ flex: 1 }} numberOfLines={1}>
            {authorName(m.author_id, people)}
          </T>
          <T v="caption" color={C.text3}>
            {clockTime(m.created_at)}
          </T>
        </View>
        <T v="body">{m.text}</T>
        {mine ? (
          <T v="caption" color={C.text3}>
            Trimis de tine · {Object.keys(m.read_by ?? {}).length - 1} confirmări
          </T>
        ) : acked ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="checks" size={16} color={C.okText} />
            <T v="caption" color={C.okText}>
              Ai confirmat
            </T>
          </View>
        ) : (
          <Button small title="Am citit" icon="check" variant="ink" onPress={ack} loading={acking} style={{ alignSelf: 'flex-start' }} />
        )}
      </Animated.View>
    );
  }

  const grouped = prev && prev.kind !== 'system' && prev.author_id === m.author_id;
  return (
    <View style={[styles.msgRow, mine && { justifyContent: 'flex-end' }, !grouped && { marginTop: 10 }]}>
      {!mine && <View style={{ width: 28 }}>{!grouped && <Avatar name={authorName(m.author_id, people)} color={color} size={28} />}</View>}
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, m.pending && { opacity: 0.6 }]}>
        {!mine && !grouped && (
          <T v="caption" color={C.scheme === 'dark' ? color : C.text2} style={{ fontFamily: F.bodySemi, marginBottom: 2 }}>
            {authorName(m.author_id, people)}
          </T>
        )}
        <T v="body" color={mine ? C.onAccent : C.text}>
          {m.text}
        </T>
        <T v="caption" color={mine ? 'rgba(31,6,19,0.6)' : C.text3} style={styles.time}>
          {m.pending ? 'se trimite…' : clockTime(m.created_at)}
        </T>
      </View>
    </View>
  );
}

// react-native-web makes a multiline input two rows tall by default; start at one like on phones.
const WEB_ONE_ROW = Platform.OS === 'web' ? { rows: 1 } : null;

const makeStyles = (C) =>
  StyleSheet.create({
    listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, minHeight: 48 },
    sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: C.surface, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    rowFirst: { borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, borderCurve: 'continuous', borderTopWidth: StyleSheet.hairlineWidth },
    rowLast: { borderBottomLeftRadius: RADIUS.card, borderBottomRightRadius: RADIUS.card, borderCurve: 'continuous', borderBottomWidth: StyleSheet.hairlineWidth },
    line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    kindIcon: { width: 42, height: 42, borderRadius: 14, borderCurve: 'continuous', backgroundColor: C.surfaceSunk, alignItems: 'center', justifyContent: 'center' },

    search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingHorizontal: 14, borderRadius: RADIUS.pill, backgroundColor: C.surfaceSunk },
    searchInput: { flex: 1, fontFamily: F.body, fontSize: 15, color: C.text, height: 46 },
    person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: RADIUS.md },

    threadHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 10, backgroundColor: C.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
    system: { alignSelf: 'center', maxWidth: '88%', alignItems: 'center', gap: 2, paddingHorizontal: 12, paddingVertical: 8, marginTop: 10, borderRadius: RADIUS.md, backgroundColor: C.surfaceSunk },
    announce: { gap: 10, padding: 14, marginTop: 12, borderRadius: RADIUS.card, borderCurve: 'continuous', backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 3 },
    bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingTop: 8, paddingBottom: 6, borderRadius: 20, borderCurve: 'continuous' },
    mine: { backgroundColor: C.accentFill, borderBottomRightRadius: 6 },
    theirs: { backgroundColor: C.surface, borderBottomLeftRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border },
    time: { alignSelf: 'flex-end', marginTop: 2, fontSize: 11, fontVariant: ['tabular-nums'] },

    composerWrap: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: C.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 4, paddingLeft: 16, borderRadius: 24, backgroundColor: C.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: C.borderStrong },
    input: { flex: 1, minHeight: 40, maxHeight: 120, paddingTop: 10, paddingBottom: 10, fontFamily: F.body, fontSize: 15, color: C.text },
  });
