import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { EASE_IN_OUT, EASE_OUT, F, useStyles, useTheme } from '../theme';
import { Icon } from '../ui';

// The official NIBIRU 2026 map (assets/map, built by scripts/build-map-assets.ts). Everything on it is in
// image pixels of that map, the same frame the server uses for staff GPS, tasks and walking routes.
//
// The map image sits in one view that pinch and pan move with a single transform on the UI thread. Pins,
// the route and labels live in an unscaled layer above it and follow the transform, so they keep their
// size and stay sharp while you zoom.

export const MAP_W = 3840;
export const MAP_H = 2016;
// The festival grounds (the rest of the sheet is the legend, parking and the beach).
export const GROUNDS = { x0: 1430, y0: 300, x1: 3620, y1: 2000 };
const MAX_SCALE = 1.6;

const DAY = require('../../assets/map/day.webp');
const NIGHT = require('../../assets/map/night.webp');
const HEAT = require('../../assets/map/heat.webp');

const ease = Easing.bezier(...EASE_IN_OUT);
const easeOut = Easing.bezier(...EASE_OUT);
const AnimatedPath = Animated.createAnimatedComponent(Path);

// Zoomed out as far as the whole festival grounds across the phone's width (the map is landscape, the phone
// portrait, so the image may then sit letterboxed in the middle). Zoomed in to 1.6 image pixels per point.
function minScale(w, h) {
  'worklet';
  return Math.min(Math.max(w / MAP_W, h / MAP_H), w / (GROUNDS.x1 - GROUNDS.x0 + 400));
}

// Content smaller than the view is centred; larger content may not show an empty edge.
function clampAxis(t, view, content) {
  'worklet';
  return content <= view ? (view - content) / 2 : Math.min(0, Math.max(view - content, t));
}

function clampView(v, w, h) {
  'worklet';
  const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), v.s));
  return { s, tx: clampAxis(v.tx, w, MAP_W * s), ty: clampAxis(v.ty, h, MAP_H * s) };
}

// Scale and offset that show the box inside the view, leaving room for overlays at the top and bottom.
// The scale is settled first (limits included), then the box is centred at that scale.
function fitBox(box, w, h, pad, maxS = 0.75) {
  // Never closer than ~a stage and its surroundings: a 9 m route still needs the landmarks around it.
  const bw = Math.max(1100, box.x1 - box.x0);
  const bh = Math.max(800, box.y1 - box.y0);
  const fit = Math.min(maxS, (w - pad.side * 2) / bw, (h - pad.top - pad.bottom) / bh);
  const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), fit));
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  return clampView({ s, tx: w / 2 - cx * s, ty: pad.top + (h - pad.top - pad.bottom) / 2 - cy * s }, w, h);
}

const boxOf = (pts) => ({
  x0: Math.min(...pts.map((p) => p.x)),
  y0: Math.min(...pts.map((p) => p.y)),
  x1: Math.max(...pts.map((p) => p.x)),
  y1: Math.max(...pts.map((p) => p.y)),
});

function Pin({ x, y, view, size, children, style }) {
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateX: view.tx.value + x * view.s.value - size / 2 }, { translateY: view.ty.value + y * view.s.value - size / 2 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.pin, { width: size, height: size }, style, anim]}>
      {children}
    </Animated.View>
  );
}

function Pulse({ color, size }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduce) t.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [reduce, t]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.9 * (1 - t.value), transform: [{ scale: 0.7 + t.value * 1.3 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: 3, borderColor: color }, anim]} />;
}

// The walking route as a path rebuilt on the UI thread from the current transform: constant width at any zoom.
const routePath = (points, s, tx, ty) => {
  'worklet';
  let d = '';
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    d += `${i ? 'L' : 'M'}${(tx + p.x * s).toFixed(1)} ${(ty + p.y * s).toFixed(1)}`;
  }
  return d;
};

function Route(props) {
  return Platform.OS === 'web' ? <RouteWeb {...props} /> : <RouteNative {...props} />;
}

function RouteNative({ points, view, color, width, dash }) {
  const props = useAnimatedProps(() => ({ d: routePath(points, view.s.value, view.tx.value, view.ty.value) }));
  return <AnimatedPath animatedProps={props} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />;
}

// react-native-web cannot animate SVG attributes; there everything runs on one thread anyway, so follow the
// transform with React state.
function RouteWeb({ points, view, color, width, dash }) {
  const [d, setD] = useState('');
  useAnimatedReaction(
    () => routePath(points, view.s.value, view.tx.value, view.ty.value),
    (next) => scheduleOnRN(setD, next),
    [points],
  );
  return <Path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />;
}

/**
 * @param {{
 *   me?: {x:number,y:number}|null,
 *   target?: {x:number,y:number,urgent?:boolean,glyph?:string}|null,
 *   route?: {x:number,y:number}[]|null,
 *   people?: {id:string,x:number,y:number,color:string}[],
 *   hotspots?: {x:number,y:number,max:number}[],
 *   heat?: boolean,
 *   pad?: {top:number,bottom:number,side:number},
 *   frameKey?: string|number,  // change it to re-frame (recenter button)
 * }} props
 */
export default function FestivalMap({ me, target, route, people = [], hotspots = [], heat = false, pad = { top: 64, bottom: 48, side: 36 }, frameKey }) {
  const s2 = useStyles(makeStyles);
  const { C, scheme } = useTheme();
  const [size, setSize] = useState(null);
  const s = useSharedValue(0.2);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);
  const view = { s, tx, ty };
  const framed = useSharedValue(false);

  const heatOpacity = useSharedValue(heat ? 1 : 0);
  useEffect(() => {
    heatOpacity.value = withTiming(heat ? 1 : 0, { duration: 220, easing: easeOut });
  }, [heat, heatOpacity]);

  // What to frame: the route (or me + task), else me inside the grounds, else the grounds.
  const box = useMemo(() => {
    const pts = route?.length ? route : [me, target].filter(Boolean);
    if (pts.length >= 2) return boxOf(pts);
    if (pts.length === 1) return { x0: pts[0].x - 380, x1: pts[0].x + 380, y0: pts[0].y - 300, y1: pts[0].y + 300 };
    return GROUNDS;
  }, [route, me?.x, me?.y, target?.x, target?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!size) return;
    w.value = size.w;
    h.value = size.h;
    const fit = fitBox(box, size.w, size.h, pad);
    const timing = { duration: framed.value ? 520 : 0, easing: ease };
    framed.value = true;
    s.value = withTiming(fit.s, timing);
    tx.value = withTiming(fit.tx, timing);
    ty.value = withTiming(fit.ty, timing);
  }, [size, box, frameKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const next = Math.min(MAX_SCALE, Math.max(minScale(w.value, h.value), s.value * e.scaleChange));
      const k = next / s.value;
      const v = clampView({ s: next, tx: e.focalX - (e.focalX - tx.value) * k, ty: e.focalY - (e.focalY - ty.value) * k }, w.value, h.value);
      s.value = v.s;
      tx.value = v.tx;
      ty.value = v.ty;
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const content = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }] }));
  const heatStyle = useAnimatedStyle(() => ({ opacity: heatOpacity.value * (scheme === 'dark' ? 0.72 : 0.78) }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={s2.wrap}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 10 && height > 10) setSize((p) => (p && p.w === width && p.h === height ? p : { w: width, h: height })); // ignore display:none
        }}
      >
        <Animated.View style={[s2.content, content]}>
          <Image source={scheme === 'dark' ? NIGHT : DAY} style={s2.image} contentFit="fill" transition={220} accessibilityLabel="Harta oficială NIBIRU 2026" />
          <Animated.View style={[StyleSheet.absoluteFill, heatStyle]} pointerEvents="none">
            <Image source={HEAT} style={s2.image} contentFit="fill" accessibilityLabel="Densitatea mulțimii (simulat)" />
          </Animated.View>
        </Animated.View>

        {size && (
          <>
            {route?.length > 1 && (
              <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h} pointerEvents="none">
                <Route points={route} view={view} color={C.routeCasing} width={8} />
                <Route points={route} view={view} color={C.route} width={4} dash="0.1 8" />
              </Svg>
            )}

            {heat &&
              hotspots.map((hs, i) => (
                <Pin key={`hs${i}`} x={hs.x} y={hs.y} view={view} size={52}>
                  <View style={[s2.hot, hs.max >= 5 ? { backgroundColor: C.critical } : hs.max >= 3.5 ? { backgroundColor: '#F97316' } : { backgroundColor: '#B45309' }]}>
                    <Text style={s2.hotText} maxFontSizeMultiplier={1.2}>
                      {hs.max.toFixed(1).replace('.', ',')}
                    </Text>
                  </View>
                </Pin>
              ))}

            {people.map((p) => (
              <Pin key={p.id} x={p.x} y={p.y} view={view} size={14}>
                <View style={[s2.person, { backgroundColor: p.color }]} />
              </Pin>
            ))}

            {target && (
              <Pin x={target.x} y={target.y} view={view} size={46}>
                {target.urgent && <Pulse color={C.critical} size={46} />}
                <View style={[s2.target, { backgroundColor: target.urgent ? C.critical : C.ink }]}>
                  {target.glyph ? <Icon name={target.glyph} size={16} color={target.urgent ? '#FFFFFF' : C.onInk} strokeWidth={2.4} /> : null}
                </View>
              </Pin>
            )}

            {me && (
              <Pin x={me.x} y={me.y} view={view} size={40}>
                <View style={[s2.meHalo, { backgroundColor: C.meRing }]} />
                <View style={[s2.meDot, { backgroundColor: C.me }]} />
              </Pin>
            )}
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
});

const makeStyles = (C) =>
  StyleSheet.create({
    wrap: { flex: 1, overflow: 'hidden', backgroundColor: C.scheme === 'dark' ? '#0E0A1C' : '#CFE9C2' },
    content: { position: 'absolute', left: 0, top: 0, width: MAP_W, height: MAP_H, transformOrigin: 'left top' },
    image: { width: MAP_W, height: MAP_H },
    target: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
      elevation: 5,
    },
    meHalo: { position: 'absolute', width: 40, height: 40, borderRadius: 20 },
    meDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#FFFFFF' },
    person: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
    hot: { minWidth: 34, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
    hotText: { fontFamily: F.title, fontSize: 11, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  });
