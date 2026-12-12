import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BROADCAST_ID, COORD_GROUP_ID, clockTime, staffApi, useChannelMessages } from '../api/staff';
import { CHANNEL_KIND, deptMeta, firstName, taskMeta } from '../labels';
import { useSession } from '../session';
import { F, RADIUS, useStyles, useTheme } from '../theme';
import { Avatar, Button, Icon, IconButton, Notice, Press, T, buzz } from '../ui';
import Sheet from '../ui/Sheet';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

const startsWithWord = (s) => /^[\p{L}\p{N}]/u.test(s);
const stripEmoji = (name = '') => (startsWithWord(name) ? name : name.replace(/^\S+\s+/, ''));
const searchKey = (s = '') => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
const tabular = { fontVariant: ['tabular-nums'] };
const localeDay = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', weekday: 'long', month: 'long', day: 'numeric' });
const calendarDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' });
const WEB_ONE_ROW = Platform.OS === 'web' ? { rows: 1 } : null;
const CHAT_HEADER = {
  background: '#25192C',
  accent: '#FFA0D1',
  text: '#FFF8FC',
  muted: '#DCCDE2',
  control: '#403049',
};

export default function ChatScreen() {
  const { openChannel, meId } = useSession();
  return <Chat key={meId} openChannel={openChannel} />;
}

function Chat({ openChannel }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  return openChannel ? <Thread key={openChannel} id={openChannel} /> : <ChannelList {...{ query, setQuery, category, setCategory, onlyUnread, setOnlyUnread }} />;
}

export function channelTitle(channel, { people, ops, meId }) {
  const otherId = dmPartnerId(channel, meId);
  if (otherId) return people.get(otherId)?.name ?? otherId;
  if (channel.kind === 'incident') {
    const task = ops?.tasks?.find((item) => item.id === channel.task_id);
    if (task) return `${taskMeta(task.type).label} · ${task.zone_name}`;
    // The channel may arrive a poll before its task.
    const [, type, zone] = stripEmoji(channel.name).split(' · ');
    if (type && zone) return `${taskMeta(type).label} · ${zone}`;
  }
  if (channel.id === BROADCAST_ID) return 'Anunțuri';
  return stripEmoji(channel.name);
}

function dmPartnerId(channel, meId) {
  if (channel.kind === 'dm' && channel.id !== COORD_GROUP_ID && channel.member_ids.length === 2 && channel.member_ids.includes(meId)) {
    return channel.member_ids.find((id) => id !== meId);
  }
}

function authorName(id, people) {
  if (id === 'system') return 'Sistem';
  if (id.startsWith('fan:')) return 'Raport public';
  return people.get(id)?.name ?? id;
}

function channelPreview(channel, { meId, people }) {
  const message = channel.last_message;
  if (!message) return 'Niciun mesaj încă';
  if (message.kind === 'system' || (message.author_id !== meId && dmPartnerId(channel, meId))) return message.text;
  const author = message.author_id === meId ? 'Tu' : firstName(authorName(message.author_id, people));
  return `${author} · ${message.text}`;
}

function ChannelList({ query, setQuery, category, setCategory, onlyUnread, setOnlyUnread }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const [newDm, setNewDm] = useState(false);
  const needle = searchKey(query);
  const matching = session.channels.filter((channel) => {
    if (onlyUnread && (channel.archived || !channel.unread)) return false;
    const kind = dmPartnerId(channel, session.meId) ? 'direct' : 'channels';
    if (category !== 'all' && category !== kind) return false;
    const label = channel.archived ? 'Incidente închise' : CHANNEL_KIND[channel.kind]?.label ?? '';
    return !needle || searchKey(`${channelTitle(channel, session)} ${label}`).includes(needle);
  });
  const pinned = matching.find((channel) => channel.id === BROADCAST_ID);
  const active = matching.filter((channel) => !channel.archived && channel !== pinned);
  const closed = matching.filter((channel) => channel.archived);
  const conversations = [...(pinned ? [pinned] : []), ...active, ...(needle ? closed : closed.slice(0, 5))];
  const loading = session.channels.length === 0 && session.online === null;
  const offline = session.online === false;

  return (
    <KeyboardAvoidingView style={styles.inboxScreen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.inboxHero, { paddingTop: insets.top + 13 }]}>
        <View pointerEvents="none" style={styles.heroPink} />
        <View pointerEvents="none" style={styles.heroSky} />
        <View style={styles.listHeader}>
          {session.me && <ChatPersonAvatar person={session.me} size={44} inHeader />}
          <View style={styles.headerText}>
            <T v="display" color={CHAT_HEADER.text} style={styles.inboxTitle} accessibilityRole="header">Mesaje</T>
            <T v="caption" color={CHAT_HEADER.muted}>Date simulate</T>
          </View>
          <IconButton name="compose" label="Mesaj nou" color={C.onAccent} size={47} style={styles.newMessage} onPress={() => setNewDm(true)} />
        </View>

        <View style={styles.searchRow}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Caută în conversații" label="Caută conversații" inHeader />
          <Press
            onPress={() => setOnlyUnread(!onlyUnread)}
            accessibilityRole="button"
            accessibilityLabel={session.unread ? `Necitite, ${session.unread} mesaje` : 'Necitite'}
            accessibilityState={{ selected: onlyUnread }}
            aria-pressed={Platform.OS === 'web' ? onlyUnread : undefined}
            style={[styles.unreadFilter, onlyUnread && styles.unreadFilterOn]}
          >
            <Icon name="filter" size={19} color={onlyUnread ? C.onAccent : CHAT_HEADER.text} />
            {!!session.unread && <View style={[styles.unreadSignal, onlyUnread && styles.unreadSignalOn]} />}
          </Press>
        </View>

        <View style={styles.filters}>
          {INBOX_CATEGORIES.map(({ value, title }) => (
            <Filter key={value} title={title} selected={category === value} onPress={() => setCategory(value)} />
          ))}
        </View>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(channel) => channel.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.inbox, { paddingBottom: TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 24 }]}
        ListHeaderComponent={offline ? <Notice icon="server" tone="warn" text="Conexiune întreruptă. Încercăm să ne reconectăm." style={styles.inboxNotice} /> : null}
        ListEmptyComponent={(
          <ChatEmpty
            icon={needle ? 'search' : onlyUnread ? 'checks' : 'chat'}
            loading={loading}
            title={loading ? 'Se încarcă conversațiile…' : needle ? 'Niciun rezultat' : onlyUnread ? 'Niciun mesaj necitit' : category === 'direct' ? 'Niciun mesaj direct' : 'Nicio conversație'}
            detail={!loading && needle ? 'Încearcă alt nume sau alt canal.' : null}
          />
        )}
        renderItem={({ item }) => <ChannelRow channel={item} />}
      />
      <NewDmSheet visible={newDm} onClose={() => setNewDm(false)} />
    </KeyboardAvoidingView>
  );
}

const INBOX_CATEGORIES = [
  { value: 'all', title: 'Toate' },
  { value: 'direct', title: 'Directe' },
  { value: 'channels', title: 'Canale' },
];

function Filter({ title, selected, onPress }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={Platform.OS === 'web' ? selected : undefined}
      style={({ pressed }) => [styles.filter, selected && styles.selectedFilter, pressed && styles.filterPressed]}
    >
      <T v="label" color={selected ? CHAT_HEADER.text : CHAT_HEADER.muted} style={selected && styles.selectedFilterText}>{title}</T>
    </Pressable>
  );
}

function SearchField({ value, onChangeText, label, placeholder, inHeader = false }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const [focused, setFocused] = useState(false);
  const muted = inHeader ? CHAT_HEADER.muted : C.text3;
  return (
    <View style={[styles.search, inHeader && styles.heroSearch, focused && (inHeader ? styles.heroSearchFocused : styles.searchFocused)]}>
      <Icon name="search" size={19} color={muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={inHeader ? CHAT_HEADER.muted : C.placeholder}
        style={[styles.searchInput, inHeader && styles.heroSearchInput]}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        maxFontSizeMultiplier={1.6}
        accessibilityLabel={label}
      />
      {!!value && <IconButton name="close" label="Șterge căutarea" tone="clear" color={muted} onPress={() => onChangeText('')} style={styles.clearSearch} />}
    </View>
  );
}

function ChatPersonAvatar({ person, size, inHeader = false }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const initials = person?.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?';
  const tint = deptMeta(person?.department).color;
  return (
    <View style={[styles.kindIcon, inHeader && styles.heroAvatar, { width: size, height: size, backgroundColor: `${tint}${inHeader || C.scheme === 'dark' ? '38' : '24'}` }]}>
      <T v="label" color={inHeader ? CHAT_HEADER.text : C.text2} style={[styles.avatarInitials, { fontSize: Math.round(size * 0.34) }]}>{initials}</T>
    </View>
  );
}

function ChannelAvatar({ channel, size = 48, inHeader = false }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { people, meId } = useSession();
  const otherId = dmPartnerId(channel, meId);
  if (otherId) return <ChatPersonAvatar person={people.get(otherId)} size={size} inHeader={inHeader} />;

  const incident = channel.kind === 'incident' && !channel.archived;
  const broadcast = channel.kind === 'broadcast';
  let icon = CHANNEL_KIND[channel.kind]?.icon ?? 'hash';
  if (channel.archived) icon = 'lock';
  else if (channel.kind === 'dm') icon = 'users';
  return (
    <View style={[styles.kindIcon, { width: size, height: size }, incident && styles.incidentIcon, broadcast && styles.announcementIcon]}>
      <Icon name={icon} size={20} color={incident ? C.criticalText : broadcast ? C.skyText : C.text2} />
    </View>
  );
}

function ChannelRow({ channel }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const session = useSession();
  const title = channelTitle(channel, session);
  const message = channel.last_message;
  const unread = channel.archived ? 0 : channel.unread || 0;
  const announcement = channel.id === BROADCAST_ID;
  const pending = announcement && unread > 0;
  const preview = pending ? (unread === 1 ? '1 anunț de confirmat' : `${unread} anunțuri de confirmat`) : channelPreview(channel, session);

  return (
    <Pressable
      onPress={() => session.setOpenChannel(channel.id)}
      style={({ pressed }) => [styles.row, pending && styles.pendingAnnouncementRow, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${preview}${channel.archived ? ', închis' : unread && !announcement ? `, ${unread} necitite` : ''}`}
    >
      <ChannelAvatar channel={channel} />
      <View style={styles.rowContent}>
        <T v="heading" numberOfLines={1} color={channel.archived ? C.text3 : C.text}>{title}</T>
        <T v={pending ? 'label' : 'caption'} color={pending ? C.skyText : unread ? C.text2 : C.text3} numberOfLines={1} style={styles.rowPreview}>{preview}</T>
      </View>
      {(message || unread > 0) && (
        <View style={styles.rowMeta}>
          {!!message && <T v="caption" color={C.text3} style={[tabular, styles.rowTime]}>{clockTime(message.created_at)}</T>}
          {unread > 0 && (
            <View style={[styles.unreadDot, announcement && styles.announcementUnread]}>
              <T v="caption" color={C.onAccent} style={[tabular, styles.unreadCount]}>{unread > 99 ? '99+' : unread}</T>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

function ChatEmpty({ title, detail, loading, icon, style, onLayout }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <View style={[styles.empty, style]} onLayout={onLayout} aria-live="polite">
      <View style={styles.emptyIcon}>
        {loading ? <ActivityIndicator color={C.text3} /> : <Icon name={icon} size={24} color={C.text2} />}
      </View>
      <T v="heading" style={styles.centerText}>{title}</T>
      {!!detail && <T v="caption" color={C.text3} style={styles.centerText}>{detail}</T>}
    </View>
  );
}

function NewDmSheet({ visible, onClose }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { ops, meId, setOpenChannel, reloadChannels } = useSession();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(false);
  const request = useRef(null);
  useEffect(() => () => { request.current = null; }, []);

  const people = useMemo(() => {
    const needle = searchKey(query);
    return (ops?.people ?? [])
      .filter((person) => person.id !== meId && searchKey(`${person.name} ${deptMeta(person.department).name} ${person.zone_name ?? ''}`).includes(needle))
      .sort((a, b) => Number(b.on_shift) - Number(a.on_shift) || a.name.localeCompare(b.name, 'ro'));
  }, [ops?.people, query, meId]);

  const close = () => {
    request.current = null;
    setQuery('');
    setBusy(null);
    setError(false);
    onClose();
  };

  const open = async (person) => {
    if (request.current) return;
    const token = Symbol();
    request.current = token;
    setBusy(person.id);
    setError(false);
    try {
      const channel = await staffApi.dm(meId, person.id);
      reloadChannels();
      if (request.current !== token) return;
      buzz('select');
      close();
      setOpenChannel(channel.id);
    } catch {
      if (request.current === token) {
        request.current = null;
        setBusy(null);
        setError(true);
      }
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title="Mesaj nou">
      <SearchField value={query} onChangeText={setQuery} placeholder="Nume, departament sau zonă" label="Caută un coleg" />
      {error && <Notice tone="critical" text="Conversația nu s-a putut deschide. Încearcă din nou." style={styles.sheetNotice} />}
      <ScrollView style={styles.people} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {people.length === 0 && <ChatEmpty loading={!ops} icon="person" title={ops ? 'Niciun coleg găsit' : 'Se încarcă echipa…'} />}
        {people.map((person) => {
          const detail = [person.role === 'coordinator' ? 'Coordonator' : deptMeta(person.department).name, person.zone_name, !person.on_shift && 'În afara turei'].filter(Boolean).join(' · ');
          return (
            <Pressable
              key={person.id}
              onPress={() => open(person)}
              disabled={busy !== null}
              style={({ pressed }) => [styles.person, pressed && styles.rowPressed]}
              accessibilityRole="button"
              accessibilityLabel={`${person.name}, ${detail}`}
              aria-busy={busy === person.id}
            >
              <ChatPersonAvatar person={person} size={42} />
              <View style={styles.expand}>
                <T v="heading" numberOfLines={1}>{person.name}</T>
                <T v="caption" color={C.text3} numberOfLines={2}>{detail}</T>
              </View>
              {busy === person.id ? <ActivityIndicator color={C.text3} /> : <Icon name="right" size={16} color={C.text3} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

function threadSubtitle(channel, session) {
  if (!channel) return 'Date simulate';
  if (channel.archived) return 'Incident închis · Date simulate';
  const other = session.people.get(dmPartnerId(channel, session.meId));
  if (other) return `${other.role === 'coordinator' ? 'Coordonator' : deptMeta(other.department).name} · Date simulate`;
  if (channel.kind === 'broadcast') return 'Pentru toată echipa · Date simulate';
  const count = channel.member_ids.length;
  return `${count} ${count === 1 ? 'membru' : 'membri'} · Date simulate`;
}

function sameGroup(message, other) {
  if (!other || message.kind === 'system' || other.kind === 'system' || message.delivery || other.delivery) return false;
  return message.author_id === other.author_id && Math.abs(Date.parse(message.created_at) - Date.parse(other.created_at)) < 5 * 60_000 && sameDay(message, other);
}

function sameDay(message, other) {
  return !!other && calendarDay.format(new Date(message.created_at)) === calendarDay.format(new Date(other.created_at));
}

function Thread({ id }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const { meId, reloadChannels, setOpenChannel, tab } = session;
  const { messages, channel, reload, error } = useChannelMessages(id, meId, tab === 'chat');
  const [outbox, setOutbox] = useState([]);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const sending = useRef(false);
  const localSequence = useRef(0);
  const listRef = useRef(null);

  const listed = session.channels.find((item) => item.id === id);
  const current = channel ?? listed;
  const title = current ? channelTitle(current, session) : 'Conversație';
  const isBroadcast = id === BROADCAST_ID || current?.kind === 'broadcast';
  const direct = !!current && !!dmPartnerId(current, meId);
  const canWrite = current?.member_ids.includes(meId) && !current.archived && (!isBroadcast || session.me?.role === 'coordinator');

  // Opening a conversation marks it read. Refresh the inbox as soon as the user returns to it.
  useEffect(() => () => { reloadChannels(); }, [reloadChannels]);
  useEffect(() => {
    if (tab !== 'chat' || Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpenChannel(null);
      return true;
    });
    return () => listener.remove();
  }, [tab, setOpenChannel]);

  const serverIds = useMemo(() => new Set(messages.map((message) => message.id)), [messages]);
  if (outbox.some((item) => serverIds.has(item.id))) {
    setOutbox(outbox.filter((item) => !serverIds.has(item.id)));
  }
  const data = useMemo(() => {
    const history = [...messages].reverse();
    if (!outbox.length) return history;
    const local = outbox.filter((item) => !serverIds.has(item.id));
    return [...local, ...history].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [messages, outbox, serverIds]);
  const busy = outbox[0]?.delivery === 'pending';
  const dismiss = (localId) => setOutbox((items) => items.filter((item) => item.id !== localId));

  const send = async (retry) => {
    const body = retry?.text ?? text.trim();
    if (!body || !canWrite || sending.current) return;
    sending.current = true;
    const local = {
      id: retry?.id ?? `local-${++localSequence.current}`,
      author_id: meId,
      text: body,
      created_at: session.ops?.now ?? new Date().toISOString(),
      kind: 'text',
      delivery: 'pending',
    };
    setOutbox((items) => [local, ...items.filter((item) => item.id !== local.id)]);
    if (!retry) setText('');
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    buzz('tap');
    try {
      const posted = await staffApi.post(id, meId, body);
      setOutbox((items) => items.map((item) => item.id === local.id ? posted : item));
      reload();
      reloadChannels();
    } catch (error) {
      // A transport failure can happen after the server has already saved the message.
      const rejected = error.status >= 400 && error.status < 500 && error.status !== 408;
      setOutbox((items) => items.map((item) => item.id === local.id ? { ...item, delivery: rejected ? 'failed' : 'uncertain' } : item));
      if (!rejected) reload();
    } finally {
      sending.current = false;
    }
  };

  return (
    <KeyboardAvoidingView style={styles.thread} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.threadHeader, { paddingTop: insets.top + 10 }]}>
        <IconButton name="left" label="Înapoi la conversații" tone="clear" color={CHAT_HEADER.text} style={styles.threadBack} onPress={() => setOpenChannel(null)} />
        {current && <ChannelAvatar channel={current} size={46} inHeader />}
        <View style={styles.expand}>
          <T v="heading" color={CHAT_HEADER.text} style={styles.threadTitle} numberOfLines={2} accessibilityRole="header">{title}</T>
          <T v="caption" color={CHAT_HEADER.muted} numberOfLines={2}>{threadSubtitle(current, session)}</T>
        </View>
      </View>
      {error && !!data.length && <Notice icon="server" tone="warn" text="Mesajele nu se pot actualiza momentan." style={styles.threadNotice} />}

      <FlatList
        ref={listRef}
        inverted
        data={data}
        keyExtractor={(message) => message.id}
        contentContainerStyle={styles.messageList}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index }) => {
          const older = data[index + 1];
          const newer = data[index - 1];
          return (
            <View>
              {!sameDay(item, older) && <DayDivider date={item.created_at} />}
              <Message
                message={item}
                groupStart={!sameGroup(item, older)}
                groupEnd={!sameGroup(item, newer)}
                broadcast={isBroadcast}
                direct={direct}
                retry={item.delivery === 'failed' && canWrite && !busy ? () => send(item) : null}
                dismiss={item.delivery === 'uncertain' ? () => dismiss(item.id) : null}
                onAck={() => Promise.all([reload(), reloadChannels()])}
              />
            </View>
          );
        }}
        ListEmptyComponent={(
          <ChatEmpty
            icon={error ? 'server' : isBroadcast ? 'megaphone' : 'chat'}
            loading={!error && !channel}
            title={error ? 'Mesajele nu s-au încărcat' : channel ? 'Încă nu sunt mesaje' : 'Se încarcă mesajele…'}
            detail={error ? 'Încercăm din nou automat.' : channel && canWrite ? 'Scrie primul mesaj.' : null}
          />
        )}
      />

      {current && (
        <View style={[styles.composerWrap, { paddingBottom: focused ? 9 : Math.max(insets.bottom, 12) }]}>
          {canWrite ? (
            <View style={styles.composerRow}>
              <View style={[styles.composer, focused && styles.composerFocused]}>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder={isBroadcast ? 'Scrie un anunț…' : 'Scrie un mesaj…'}
                  placeholderTextColor={C.placeholder}
                  style={styles.input}
                  multiline
                  maxLength={2000}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  maxFontSizeMultiplier={1.6}
                  accessibilityLabel={isBroadcast ? 'Anunț' : 'Mesaj'}
                  {...WEB_ONE_ROW}
                />
              </View>
              <SendButton disabled={!text.trim() || busy} onPress={() => send()} />
            </View>
          ) : (
            <Notice
              icon={current.archived || !isBroadcast ? 'lock' : 'megaphone'}
              text={current.archived ? 'Incident închis. Canalul a fost arhivat.' : isBroadcast ? 'Confirmă fiecare anunț cu „Am citit”.' : 'Doar membrii canalului pot trimite mesaje.'}
            />
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function DayDivider({ date }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const day = localeDay.format(new Date(date));
  return (
    <View style={styles.dayDivider}>
      <T v="caption" color={C.text2} style={styles.dayLabel}>{day.charAt(0).toUpperCase() + day.slice(1)}</T>
    </View>
  );
}

function SendButton({ disabled, onPress }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      aria-disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Trimite"
      style={[styles.send, disabled && styles.sendDisabled]}
    >
      <Icon name="send" size={21} color={disabled ? C.text3 : C.onAccent} strokeWidth={2.25} />
    </Press>
  );
}

function Delivery({ message, mine, read, direct, retry, dismiss }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  if (message.delivery === 'failed' || message.delivery === 'uncertain') {
    const uncertain = message.delivery === 'uncertain';
    const action = uncertain ? dismiss : retry;
    return (
      <View style={styles.delivery} aria-live="polite">
        <T v="caption" color={uncertain ? C.warnText : C.criticalText}>{uncertain ? 'Trimitere neconfirmată' : 'Trimiterea a eșuat'}</T>
        {action && (
          <Press accessibilityRole="button" onPress={action} style={styles.retry}>
            <T v="label" color={C.accent}>{uncertain ? 'Ascunde' : 'Reîncearcă'}</T>
          </Press>
        )}
      </View>
    );
  }
  const label = message.delivery === 'pending' ? 'Se trimite…' : clockTime(message.created_at);
  const readLabel = direct ? 'Citit' : 'Citit de cel puțin un membru';
  return (
    <View style={styles.delivery} aria-live={message.delivery ? 'polite' : undefined}>
      <T v="caption" color={C.text3} style={tabular}>{label}</T>
      {mine && !message.delivery && (
        <View accessible accessibilityLabel={read ? readLabel : 'Trimis'}>
          <Icon name={read ? 'checks' : 'check'} size={15} color={read ? C.accent : C.text3} />
        </View>
      )}
    </View>
  );
}

function Message({ message, groupStart, groupEnd, broadcast, direct, retry, dismiss, onAck }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { meId, people } = useSession();
  const mine = message.author_id === meId;
  const name = authorName(message.author_id, people);
  const color = deptMeta(people.get(message.author_id)?.department).color;

  if (message.kind === 'system') {
    return (
      <View style={styles.system}>
        <Icon name="clock" size={14} color={C.text3} />
        <T v="caption" color={C.text3} style={styles.expand}>{message.text}</T>
        <T v="caption" color={C.text3} style={tabular}>{clockTime(message.created_at)}</T>
      </View>
    );
  }

  if (broadcast) return <Announcement {...{ message, mine, name, color, retry, dismiss, onAck }} />;

  const read = mine && Object.keys(message.read_by ?? {}).some((id) => id !== meId);
  return (
    <View style={[styles.msgRow, mine && styles.ownRow, groupStart && styles.groupStart]}>
      {!mine && !direct && <View style={styles.messageAvatar}>{groupEnd && <Avatar name={name} color={color} size={30} />}</View>}
      <View style={[styles.messageBody, mine && styles.ownMessageBody]}>
        {groupStart && !mine && !direct && <T v="label" color={C.text2} numberOfLines={1} style={styles.sender}>{name}</T>}
        <View style={[styles.bubble, mine ? styles.mine : styles.theirs, !groupStart && (mine ? styles.ownJoinTop : styles.otherJoinTop), (mine ? styles.ownTail : styles.otherTail)]}>
          <T selectable style={styles.messageText}>{message.text}</T>
        </View>
        {(groupEnd || message.delivery) && <Delivery message={message} mine={mine} read={read} direct={direct} retry={retry} dismiss={dismiss} />}
      </View>
    </View>
  );
}

function Announcement({ message, mine, name, color, retry, dismiss, onAck }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const { meId } = useSession();
  const [ackState, setAckState] = useState(null);
  const acked = mine || ackState === 'done' || !!message.read_by?.[meId];
  const count = Object.keys(message.read_by ?? {}).filter((id) => id !== message.author_id).length;

  const ack = async () => {
    setAckState('pending');
    try {
      await staffApi.ack(message.id, meId);
      setAckState('done');
      buzz('success');
      onAck();
    } catch {
      setAckState('failed');
    }
  };

  return (
    <View style={[styles.announce, !acked && styles.unconfirmed]}>
      <View style={styles.announceHeader}>
        <Avatar name={name} color={color} size={30} />
        <T v="label" style={styles.expand} numberOfLines={1}>{name}</T>
        {!message.delivery && <T v="caption" color={C.text3} style={tabular}>{clockTime(message.created_at)}</T>}
      </View>
      <T selectable style={styles.messageText}>{message.text}</T>
      {mine ? (
        message.delivery ? <Delivery message={message} retry={retry} dismiss={dismiss} /> : <T v="caption" color={C.text3}>{count} {count === 1 ? 'confirmare' : 'confirmări'}</T>
      ) : acked ? (
        <View style={styles.acknowledged} aria-live="polite">
          <Icon name="checks" size={16} color={C.okText} />
          <T v="caption" color={C.okText}>Ai confirmat</T>
        </View>
      ) : (
        <>
          {ackState === 'failed' && <Notice tone="critical" text="Confirmarea nu s-a trimis. Încearcă din nou." />}
          <Button title="Am citit" icon="check" variant="ink" onPress={ack} loading={ackState === 'pending'} style={styles.ackButton} />
        </>
      )}
    </View>
  );
}

const makeStyles = (C) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  expand: { flex: 1, minWidth: 0 },
  inboxScreen: { flex: 1, backgroundColor: C.scheme === 'dark' ? '#101016' : C.bg },
  inboxHero: {
    backgroundColor: CHAT_HEADER.background,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderCurve: 'continuous',
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  heroPink: { position: 'absolute', top: -103, right: -52, width: 254, height: 254, borderRadius: 127, backgroundColor: 'rgba(255, 160, 209, 0.13)' },
  heroSky: { position: 'absolute', bottom: -155, left: -123, width: 292, height: 292, borderRadius: 146, backgroundColor: 'rgba(173, 226, 255, 0.11)' },
  inbox: { paddingTop: 16, paddingHorizontal: 18 },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 19 },
  headerText: { flex: 1, minWidth: 0, gap: 3 },
  inboxTitle: { textTransform: 'none', fontSize: 33, lineHeight: 36, letterSpacing: -0.75 },
  newMessage: { borderWidth: 0, backgroundColor: CHAT_HEADER.accent },
  heroAvatar: { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.22)' },
  avatarInitials: { fontFamily: F.title, letterSpacing: 0.2 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingLeft: 15, paddingRight: 10, borderRadius: RADIUS.pill, backgroundColor: C.surfaceSoft, borderWidth: 1, borderColor: C.border },
  heroSearch: { flex: 1, minWidth: 0, backgroundColor: CHAT_HEADER.control, borderColor: 'rgba(255, 255, 255, 0.16)' },
  heroSearchFocused: { borderColor: CHAT_HEADER.accent },
  heroSearchInput: { color: CHAT_HEADER.text },
  searchFocused: { borderColor: C.accent },
  searchInput: { flex: 1, minWidth: 0, minHeight: 46, paddingVertical: 9, fontFamily: F.body, fontSize: 16, color: C.text },
  clearSearch: { marginRight: -8 },
  unreadFilter: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: CHAT_HEADER.control, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.17)' },
  unreadFilterOn: { backgroundColor: CHAT_HEADER.accent, borderColor: CHAT_HEADER.accent },
  unreadSignal: { position: 'absolute', top: 9, right: 8, width: 6, height: 6, borderRadius: 3, backgroundColor: CHAT_HEADER.accent },
  unreadSignalOn: { backgroundColor: C.onAccent },
  filters: { flexDirection: 'row', gap: 4, padding: 3, marginTop: 12, borderRadius: RADIUS.pill, backgroundColor: 'rgba(11, 6, 18, 0.25)' },
  filter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, minHeight: 44, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'transparent' },
  selectedFilter: { backgroundColor: 'rgba(255, 160, 209, 0.15)', borderColor: 'rgba(255, 160, 209, 0.24)' },
  selectedFilterText: { color: CHAT_HEADER.accent, fontFamily: F.bodyBold },
  filterPressed: { opacity: 0.75 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    marginBottom: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: C.scheme === 'dark' ? C.surfaceSoft : C.surface,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
    shadowColor: C.shadow,
    shadowOpacity: C.scheme === 'dark' ? 0 : 0.055,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: C.scheme === 'dark' ? 0 : 1,
  },
  rowContent: { flex: 1, minWidth: 0, gap: 4 },
  rowPreview: { fontSize: 13 },
  rowMeta: { alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center', gap: 4 },
  rowTime: { fontSize: 11.5 },
  rowPressed: { backgroundColor: C.surfaceSunk },
  pendingAnnouncementRow: { borderColor: C.scheme === 'dark' ? '#355362' : '#BBDBEF' },
  kindIcon: { borderRadius: RADIUS.pill, backgroundColor: C.surfaceSunk, alignItems: 'center', justifyContent: 'center' },
  incidentIcon: { backgroundColor: C.criticalSoft },
  announcementIcon: { backgroundColor: C.skySoft },
  unreadDot: { alignItems: 'center', justifyContent: 'center', minWidth: 20, minHeight: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: C.accentFill },
  announcementUnread: { backgroundColor: C.sky },
  unreadCount: { fontSize: 11, fontFamily: F.bodyBold },
  inboxNotice: { marginBottom: 12 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 42, paddingHorizontal: 12 },
  emptyIcon: { width: 51, height: 51, marginBottom: 6, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill, backgroundColor: C.surfaceSunk },
  centerText: { textAlign: 'center' },
  people: { flexGrow: 0, flexShrink: 1, marginTop: 12 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 6, borderRadius: RADIUS.md },
  sheetNotice: { marginTop: 8 },
  thread: { flex: 1, backgroundColor: C.scheme === 'dark' ? '#13121B' : '#F4F2F7' },
  threadHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 17, backgroundColor: CHAT_HEADER.background },
  threadBack: { backgroundColor: CHAT_HEADER.control },
  threadTitle: { marginBottom: 1, fontFamily: F.title, fontSize: 24, lineHeight: 28 },
  threadNotice: { marginTop: 10, marginHorizontal: 16 },
  messageList: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 18, paddingVertical: 14 },
  dayDivider: { alignItems: 'center', marginTop: 6, marginBottom: 5 },
  dayLabel: { overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADIUS.pill, backgroundColor: C.surfaceSunk },
  system: { flexDirection: 'row', alignSelf: 'center', maxWidth: '94%', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 7, marginVertical: 9, borderRadius: RADIUS.md, backgroundColor: C.surfaceSunk },
  announce: { gap: 12, padding: 16, marginTop: 12, borderRadius: 22, borderCurve: 'continuous', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  unconfirmed: { backgroundColor: C.skySoft, borderColor: C.scheme === 'dark' ? '#29516C' : C.sky },
  announceHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  acknowledged: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ackButton: { alignSelf: 'flex-start', minHeight: 44 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 4 },
  ownRow: { justifyContent: 'flex-end' },
  groupStart: { marginTop: 17 },
  messageAvatar: { width: 30, paddingBottom: 22 },
  messageBody: { alignItems: 'flex-start', maxWidth: '83%', minWidth: 0 },
  ownMessageBody: { alignItems: 'flex-end' },
  sender: { marginBottom: 4, marginLeft: 5 },
  bubble: { maxWidth: '100%', paddingHorizontal: 15, paddingVertical: 11, borderRadius: 21, borderCurve: 'continuous' },
  mine: { backgroundColor: C.scheme === 'dark' ? '#223A51' : '#D9EEFC' },
  theirs: { backgroundColor: C.scheme === 'dark' ? '#232232' : '#FFFFFF' },
  ownTail: { borderBottomRightRadius: 7 },
  otherTail: { borderBottomLeftRadius: 7 },
  ownJoinTop: { borderTopRightRadius: 7 },
  otherJoinTop: { borderTopLeftRadius: 7 },
  messageText: { ...(Platform.OS === 'web' ? { overflowWrap: 'anywhere' } : null), lineHeight: 22 },
  delivery: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 4, paddingHorizontal: 5 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  composerWrap: { paddingHorizontal: 16, paddingTop: 11, backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  composer: { flex: 1, minWidth: 0, paddingHorizontal: 16, borderRadius: 24, borderCurve: 'continuous', backgroundColor: C.surfaceSoft, borderWidth: 1, borderColor: C.border },
  composerFocused: { borderColor: C.accent },
  input: { minHeight: 46, maxHeight: 116, paddingTop: 11, paddingBottom: 11, fontFamily: F.body, fontSize: 16, lineHeight: 22, color: C.text, textAlignVertical: 'top' },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accentFill },
  sendDisabled: { backgroundColor: C.surfaceSunk },
});
