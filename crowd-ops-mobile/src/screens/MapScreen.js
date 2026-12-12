import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FestivalMap from '../components/FestivalMap';
import { deptMeta, taskMeta } from '../labels';
import { useSession } from '../session';
import { BEACON_HEADER, RADIUS, raisedCard, useStyles, useTheme } from '../theme';
import { Icon, IconButton, Press, T, buzz } from '../ui';
import ScreenHeader from '../ui/ScreenHeader';
import { TAB_BAR_HEIGHT } from '../ui/TabBar';

const HEAT = require('../../assets/map/heat.json');

// Same classes and colours as the heat layer (scripts/build-map-assets.ts), people per m².
const SCALE = HEAT.scale;
const fmt = (n) => String(n).replace('.', ',');
const SCALE_LABELS = ['0', ...SCALE.slice(0, -2).map((step) => fmt(step.upTo)), `${fmt(HEAT.alert)}+`];
const ESTIMATED_PEOPLE = HEAT.people.toLocaleString('ro-RO');
const PEAK_DENSITY = fmt(Math.max(...HEAT.hotspots.map((spot) => spot.max)));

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
    <View style={styles.screen}>
      <FestivalMap
        me={me?.last_gps}
        target={target}
        route={route?.points}
        people={people}
        hotspots={heat ? hotspots : []}
        heat={heat}
        frameKey={frame}
        pad={{ top: insets.top + 168, bottom: bottom + (task ? 96 : 20), side: 28 }}
      />

      <View style={styles.top} pointerEvents="box-none">
        <ScreenHeader title="Hartă" compact>
          <View style={styles.layers}>
            <LayerToggle label="Aglomerație" icon="flame" on={heat} onPress={() => setHeat((value) => !value)} />
            <LayerToggle label="Echipă" icon="users" on={team} onPress={() => setTeam((value) => !value)} />
          </View>
        </ScreenHeader>
        {heat && (
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(100)}
            style={styles.legend}
            pointerEvents="none"
          >
            <T v="label" color={C.text2}>Oameni / m²</T>
            <View style={styles.scale}>
              {SCALE.map((step) => (
                <View key={step.id} style={[styles.scaleStep, { backgroundColor: step.color }]} />
              ))}
            </View>
            <View style={styles.scaleLabels}>
              {SCALE_LABELS.map((label) => (
                <T key={label} v="caption" color={C.text3} style={styles.tabular}>{label}</T>
              ))}
            </View>
            <T v="caption" color={C.text2}>
              ~{ESTIMATED_PEOPLE} oameni · vârf {PEAK_DENSITY}/m² la scena principală
            </T>
          </Animated.View>
        )}
      </View>

      <View style={[styles.bottom, { bottom }]} pointerEvents="box-none">
        <IconButton
          name="locate"
          label="Centrează harta"
          size={48}
          color={C.onAccent}
          style={styles.locate}
          onPress={() => setFrame((f) => f + 1)}
        />
        {task && (
          <Animated.View entering={FadeIn.duration(150)} style={styles.routeCard}>
            <View style={[styles.routeIcon, task.priority === 'urgent' && styles.urgentRouteIcon]}>
              <Icon name={taskMeta(task.type).icon} size={20} color={task.priority === 'urgent' ? C.criticalText : C.skyText} />
            </View>
            <View style={styles.routeText}>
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

function LayerToggle({ label, icon, on, onPress }) {
  const styles = useStyles(makeStyles);
  const color = on ? BEACON_HEADER.accent : BEACON_HEADER.muted;
  return (
    <Press
      onPress={() => {
        buzz('select');
        onPress();
      }}
      style={[styles.layer, on && styles.layerOn]}
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityLabel={label}
    >
      <Icon name={icon} size={17} color={color} strokeWidth={2.2} />
      <T v="label" color={color} style={styles.layerLabel}>{label}</T>
    </Press>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    top: { position: 'absolute', top: 0, left: 0, right: 0, gap: 8 },
    layers: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: RADIUS.pill, backgroundColor: 'rgba(11, 6, 18, 0.25)' },
    layer: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 6, paddingVertical: 5, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'transparent' },
    layerOn: { backgroundColor: 'rgba(255, 160, 209, 0.15)', borderColor: 'rgba(255, 160, 209, 0.24)' },
    layerLabel: { flexShrink: 1, textAlign: 'center' },
    legend: { ...raisedCard(C), marginHorizontal: 16, alignSelf: 'flex-start', width: 246, maxWidth: '90%', padding: 12, gap: 4 },
    scale: { flexDirection: 'row', height: 7, borderRadius: 4, overflow: 'hidden' },
    scaleStep: { flex: 1 },
    scaleLabels: { flexDirection: 'row', justifyContent: 'space-between' },
    tabular: { fontVariant: ['tabular-nums'] },
    bottom: { position: 'absolute', left: 16, right: 16, gap: 12 },
    locate: { alignSelf: 'flex-end', backgroundColor: C.accentFill, borderColor: C.accentFill, shadowColor: C.shadow, shadowOpacity: 0.17, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
    routeCard: { ...raisedCard(C), flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
    routeText: { flex: 1, minWidth: 0 },
    routeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.skySoft },
    urgentRouteIcon: { backgroundColor: C.criticalSoft },
  });
