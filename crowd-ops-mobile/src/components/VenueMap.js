import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Svg, { Line } from 'react-native-svg';
import { MAP_DAY, MAP_IMAGE, MAP_NIGHT, typeGlyph, priorityClass } from '../shared';
import { EASE_IN_OUT, F, useStyles, useTheme } from '../theme';

// Festival map with the staff member and their task. Positions are simulated (no real GPS).
//
// The map is one image in a view that pinch and pan move with a single transform on the UI thread.
// Pins and the route sit in an unscaled layer on top and follow the transform, so they keep their
// size while you zoom.

const [[SOUTH, WEST], [NORTH, EAST]] = MAP_IMAGE.bounds;
const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((((SOUTH + NORTH) / 2) * Math.PI) / 180);
// Content size at scale 1: one point per meter.
const MAP_W = (EAST - WEST) * M_PER_DEG_LON;
const MAP_H = (NORTH - SOUTH) * M_PER_DEG_LAT;
const MAX_SCALE = 4; // ~0.25 m per point
const PAD = { top: 72, side: 44, bottom: 56 }; // room for the route chip and the sheet's rounded top

const toPoint = ([lat, lon]) => ({ x: (lon - WEST) * M_PER_DEG_LON, y: (NORTH - lat) * M_PER_DEG_LAT });
const ease = Easing.bezier(...EASE_IN_OUT);

const AnimatedLine = Animated.createAnimatedComponent(Line);

// Scale and translation that show `points` inside the view, or center one point at a comfortable zoom.
function fitFor(points, w, h) {
  const minScale = Math.max(w / MAP_W, h / MAP_H);
  if (points.length === 1) {
    const s = Math.max(minScale, 1.4);
    return clampView({ s, tx: w / 2 - points[0].x * s, ty: (h - PAD.bottom + PAD.top) / 2 - points[0].y * s }, w, h);
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const bw = Math.max(40, Math.max(...xs) - Math.min(...xs));
  const bh = Math.max(40, Math.max(...ys) - Math.min(...ys));
  const s = Math.min(MAX_SCALE * 0.6, Math.max(minScale, Math.min((w - 2 * PAD.side) / bw, (h - PAD.top - PAD.bottom) / bh)));
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return clampView({ s, tx: w / 2 - cx * s, ty: PAD.top + (h - PAD.top - PAD.bottom) / 2 - cy * s }, w, h);
}

// Keep the map covering the view.
function clampView({ s, tx, ty }, w, h) {
  'worklet';
  return {
    s,
    tx: Math.min(0, Math.max(w - MAP_W * s, tx)),
    ty: Math.min(0, Math.max(h - MAP_H * s, ty)),
  };
}

function Pin({ point, view, children, size }) {
  const styles = useStyles(makeStyles);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: view.tx.value + point.x * view.s.value - size / 2 }, { translateY: view.ty.value + point.y * view.s.value - size / 2 }],
  }));
  return <Animated.View style={[styles.pin, { width: size, height: size }, style]}>{children}</Animated.View>;
}

function PulseRing({ color }) {
  const styles = useStyles(makeStyles);
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce) t.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false);
  }, [reduce, t]);
  const style = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ scale: 0.8 + t.value * 1.2 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, styles.ring, { borderColor: color }, style]} />;
}

function Route({ from, to, view, color, width, dash }) {
  const props = useAnimatedProps(() => ({
    x1: view.tx.value + from.x * view.s.value,
    y1: view.ty.value + from.y * view.s.value,
    x2: view.tx.value + to.x * view.s.value,
    y2: view.ty.value + to.y * view.s.value,
  }));
  return <AnimatedLine animatedProps={props} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash} />;
}

export default function VenueMap({ staffPos, incident }) {
  const styles = useStyles(makeStyles);
  const { C, scheme } = useTheme();
  const pinColor = { urgent: C.critical, high: C.orange, normal: C.blue };
  const [size, setSize] = useState(null);
  const me = useMemo(() => toPoint(staffPos), [staffPos[0], staffPos[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = useMemo(() => (incident ? toPoint([incident.lat, incident.lon]) : null), [incident?.lat, incident?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);
  const view = { s, tx, ty };

  // Frame the staff member and the incident whenever either changes (or the view resizes).
  useEffect(() => {
    if (!size) return;
    w.value = size.w;
    h.value = size.h;
    const fit = fitFor(target ? [me, target] : [me], size.w, size.h);
    const first = s.value === 1 && tx.value === 0;
    const timing = { duration: first ? 0 : 500, easing: ease };
    s.value = withTiming(fit.s, timing);
    tx.value = withTiming(fit.tx, timing);
    ty.value = withTiming(fit.ty, timing);
  }, [size, me, target]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = usePanGesture({
    averageTouches: true,
    onUpdate: (e) => {
      const v = clampView({ s: s.value, tx: tx.value + e.changeX, ty: ty.value + e.changeY }, w.value, h.value);
      tx.value = v.tx;
      ty.value = v.ty;
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (e) => {
      const minScale = Math.max(w.value / MAP_W, h.value / MAP_H);
      const next = Math.min(MAX_SCALE, Math.max(minScale, s.value * e.scaleChange));
      const k = next / s.value;
      // zoom around the fingers' midpoint
      const v = clampView({ s: next, tx: e.focalX - (e.focalX - tx.value) * k, ty: e.focalY - (e.focalY - ty.value) * k }, w.value, h.value);
      s.value = v.s;
      tx.value = v.tx;
      ty.value = v.ty;
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.wrap} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <Animated.View style={[styles.content, contentStyle]}>
          {/* the official map in its day colors, or the festival's own night recolor in dark mode */}
          <Image source={scheme === 'dark' ? MAP_NIGHT : MAP_DAY} style={styles.image} contentFit="fill" transition={200} accessibilityLabel="Official NIBIRU 2026 festival map" />
        </Animated.View>

        {size && (
          <>
            {target && (
              <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                {/* casing under the dashed route so it reads on any part of the map */}
                <Route from={me} to={target} view={view} color={C.routeCasing} width={9} />
                <Route from={me} to={target} view={view} color={C.route} width={4} dash="2 10" />
              </Svg>
            )}

            {target && (
              <Pin point={target} view={view} size={34}>
                {priorityClass(incident.prioritate) === 'urgent' && <PulseRing color={C.critical} />}
                <View style={[styles.incident, { backgroundColor: pinColor[priorityClass(incident.prioritate)] }]}>
                  <Text style={styles.incidentGlyph}>{typeGlyph(incident.tip)}</Text>
                </View>
              </Pin>
            )}

            <Pin point={me} view={view} size={40}>
              <View style={styles.meHalo} />
              <View style={styles.meDot} />
            </Pin>
          </>
        )}

        <Text style={styles.attribution}>Map © NIBIRU 2026 official festival map</Text>
      </View>
    </GestureDetector>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    wrap: { flex: 1, overflow: 'hidden', backgroundColor: C.bg },
    content: { position: 'absolute', left: 0, top: 0, width: MAP_W, height: MAP_H, transformOrigin: 'left top' },
    image: { width: MAP_W, height: MAP_H },
    pin: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
    ring: { borderRadius: 999, borderWidth: 3 },
    incident: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: '#FFFFFF',
      shadowColor: C.shadow,
      shadowOpacity: 0.3,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
      elevation: 4,
    },
    incidentGlyph: { color: '#FFFFFF', fontFamily: F.display, fontSize: 16, lineHeight: 18 },
    meHalo: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: C.blueRing },
    meDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.blue, borderWidth: 3, borderColor: '#FFFFFF' },
    attribution: {
      position: 'absolute',
      right: 8,
      bottom: 34, // above the task sheet's rounded top
      fontSize: 9,
      fontFamily: F.body,
      color: C.text3,
      backgroundColor: C.glass,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
      overflow: 'hidden',
    },
  });
