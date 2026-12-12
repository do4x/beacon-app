import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FestivalMap from '../components/FestivalMap';
import { deptMeta, taskMeta } from '../labels';
import { useSession } from '../session';
import { RADIUS, useStyles, useTheme } from '../theme';
import { Icon, IconButton, Press, T, Tag, buzz } from '../ui';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

const HEAT = require('../../assets/map/heat.json');

// Same classes and colours as the heat layer (scripts/build-map-assets.ts), people per m².
const SCALE = HEAT.scale;
const fmt = (n) => String(n).replace('.', ',');

export default function MapScreen() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const { me, task, route, ops, meId } = useSession();
  const [heat, setHeat] = useState(true);
  const [team, setTeam] = useState(true);
  const [frame, setFrame] = useState(0);

  const people = useMemo(
    () =>
      team
        ? (ops?.people ?? [])
            .filter((p) => p.id !== meId && p.on_shift && p.status !== 'offline' && p.last_gps)
            .map((p) => ({ id: p.id, x: p.last_gps.x, y: p.last_gps.y, color: deptMeta(p.department).color }))
        : [],
    [ops?.people, team, meId],
  );
  const hotspots = useMemo(() => HEAT.hotspots.filter((h) => h.max >= HEAT.watch), []);

  const bottom = TAB_BAR_HEIGHT + Math.max(insets.bottom, 10) + 12;
  const target = task && task.x != null ? { x: task.x, y: task.y, urgent: task.priority === 'urgent', glyph: taskMeta(task.type).icon } : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FestivalMap
        me={me?.last_gps}
        target={target}
        route={route?.points}
        people={people}
        hotspots={heat ? hotspots : []}
        heat={heat}
        frameKey={frame}
        pad={{ top: insets.top + 120, bottom: bottom + (task ? 96 : 20), side: 28 }}
      />

      {/* a soft fade under the status bar keeps the clock readable over any part of the map */}
      <Svg pointerEvents="none" style={[styles.topFade, { height: insets.top + 44 }]} width="100%" height={insets.top + 44}>
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.bg} stopOpacity={0.9} />
            <Stop offset="1" stopColor={C.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#fade)" />
      </Svg>

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.layers}>
          <Chip label="Aglomerație" icon="flame" on={heat} onPress={() => setHeat((v) => !v)} />
          <Chip label="Echipa" icon="users" on={team} onPress={() => setTeam((v) => !v)} />
        </View>
        {heat && (
          <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOutDown.duration(150)} style={styles.legend}>
            <View style={styles.legendHead}>
              <T v="eyebrow" color={C.text2}>
                Oameni / m²
              </T>
              <Tag label="Simulat" tone="warn" />
            </View>
            <View style={styles.scale}>
              {SCALE.map((c) => (
                <View key={c.id} style={[styles.scaleStep, { backgroundColor: c.color }]} />
              ))}
            </View>
            <View style={styles.scaleLabels}>
              {['0', ...SCALE.slice(0, -2).map((c) => fmt(c.upTo))].map((l) => (
                <T key={l} v="caption" color={C.text3} style={{ fontVariant: ['tabular-nums'] }}>
                  {l}
                </T>
              ))}
              <T v="caption" color={C.text3}>
                {fmt(HEAT.alert)}+
              </T>
            </View>
            <T v="caption" color={C.text3}>
              ~{String(HEAT.people).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} oameni · vârf {fmt(Math.max(...HEAT.hotspots.map((h) => h.max)))}/m² la scena principală
            </T>
          </Animated.View>
        )}
      </View>

      <View style={[styles.bottom, { bottom }]} pointerEvents="box-none">
        <IconButton
          name="locate"
          label="Centrează harta"
          tone="glass"
          size={48}
          style={styles.locate}
          onPress={() => setFrame((f) => f + 1)}
        />
        {task && (
          <Animated.View entering={FadeInDown.duration(220)} style={styles.routeCard}>
            <View style={[styles.routeIcon, { backgroundColor: task.priority === 'urgent' ? C.critical : C.ink }]}>
              <Icon name={taskMeta(task.type).icon} size={20} color={task.priority === 'urgent' ? '#FFFFFF' : C.onInk} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="heading" numberOfLines={1}>
                {route ? `${route.min} min · ${route.m} m` : task.zone_name}
              </T>
              <T v="caption" color={C.text3} numberOfLines={1}>
                {route ? `Pe jos până la ${task.zone_name}` : 'Calculez traseul…'}
              </T>
            </View>
            <Icon name="walk" size={22} color={C.route} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function Chip({ label, icon, on, onPress }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <Press
      onPress={() => {
        buzz('select');
        onPress();
      }}
      style={[styles.chip, on && styles.chipOn]}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
    >
      <Icon name={icon} size={16} color={on ? C.onInk : C.text2} strokeWidth={2.2} />
      <T v="label" color={on ? C.onInk : C.text2}>
        {label}
      </T>
    </Press>
  );
}

const glass = (C) => ({
  backgroundColor: C.glass,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: C.glassBorder,
  shadowColor: C.shadow,
  shadowOpacity: C.scheme === 'dark' ? 0.4 : 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
});

const makeStyles = (C) =>
  StyleSheet.create({
    topFade: { position: 'absolute', left: 0, right: 0, top: 0 },
    top: { position: 'absolute', left: 16, right: 16, gap: 8 },
    layers: { flexDirection: 'row', gap: 8 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: RADIUS.pill, ...glass(C) },
    chipOn: { backgroundColor: C.ink, borderColor: C.ink },
    legend: { alignSelf: 'flex-start', width: 236, padding: 12, borderRadius: RADIUS.md + 2, borderCurve: 'continuous', gap: 8, ...glass(C) },
    legendHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    scale: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden' },
    scaleStep: { flex: 1 },
    scaleLabels: { flexDirection: 'row', justifyContent: 'space-between' },
    bottom: { position: 'absolute', left: 16, right: 16, gap: 12 },
    locate: { alignSelf: 'flex-end', ...glass(C) },
    routeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: RADIUS.card, borderCurve: 'continuous', ...glass(C) },
    routeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  });
