import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { EASE_OUT, RADIUS, TYPE, useStyles, useTheme } from '../theme';
import { buzz } from './index';
import Icon from './Icon';

const HANDLE = 50;
const INSET = 4;
const easeOut = Easing.bezier(...EASE_OUT);

// Drag the knob to the end to confirm: for "Rezolvat", which closes the task for the whole team and cannot be
// taken back, so it must not fire from a stray tap in a pocket. A quick flick is enough; letting go early
// springs the knob home. Screen readers get a plain "activate" action.
export default function Slide({ label, busyLabel, onConfirm, onDark }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const x = useSharedValue(0);
  const max = useSharedValue(1); // the gesture runs on the UI thread and must see the measured width
  const armed = useSharedValue(0);

  useEffect(() => {
    max.value = Math.max(1, width - HANDLE - INSET * 2);
  }, [width, max]);

  const fire = async () => {
    setBusy(true);
    buzz('success');
    try {
      await onConfirm();
    } catch {
      buzz('alert');
      setBusy(false);
      x.value = withSpring(0, { duration: 420, dampingRatio: 0.8 });
    }
  };
  const tick = () => buzz('select');

  const pan = usePanGesture({
    enabled: !busy,
    activeOffsetX: [-4, 4],
    onUpdate: (e) => {
      x.value = Math.min(max.value, Math.max(0, e.translationX));
      const on = x.value >= max.value * 0.85 ? 1 : 0;
      if (on !== armed.value) {
        armed.value = on;
        if (on) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      const flick = e.velocityX > 900 && x.value > max.value * 0.4;
      if (x.value >= max.value * 0.85 || flick) {
        x.value = withTiming(max.value, { duration: 140, easing: easeOut });
        scheduleOnRN(fire);
      } else {
        x.value = withSpring(0, { duration: 420, dampingRatio: 0.8 });
      }
      armed.value = 0;
    },
  });

  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // The fill follows the knob's centre and only shows once the knob moves (no green sliver at rest).
  const fill = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, 14], [0, 1], 'clamp'),
    transform: [{ translateX: x.value - max.value - HANDLE / 2 - INSET }],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, max.value * 0.6], [1, 0], 'clamp'),
    transform: [{ translateX: interpolate(x.value, [0, max.value], [0, 18], 'clamp') }],
  }));

  return (
    <View
      style={[styles.track, onDark && styles.trackOnDark]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint="Glisează spre dreapta pentru a confirma"
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && !busy && fire()}
    >
      {/* the fill is a full-width layer slid in from the left: transform only, no width animation */}
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: RADIUS.pill }]}>
        <Animated.View style={[styles.fill, { width }, fill]} />
      </View>
      <Animated.Text style={[styles.label, onDark && { color: '#FFFFFF' }, text]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {busy ? (busyLabel ?? label) : label}
      </Animated.Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.knob, knob]} hitSlop={12}>
          {busy ? <ActivityIndicator color={C.onAccent} /> : <Icon name="right" size={22} color={C.onAccent} strokeWidth={2.6} />}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    track: {
      height: HANDLE + INSET * 2,
      borderRadius: RADIUS.pill,
      backgroundColor: C.ink,
      justifyContent: 'center',
    },
    trackOnDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
    fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.ok, opacity: 0.9 },
    label: { ...TYPE.button, maxScale: undefined, color: C.onInk, textAlign: 'center', paddingLeft: HANDLE + 4 },
    knob: {
      position: 'absolute',
      left: INSET,
      width: HANDLE,
      height: HANDLE,
      borderRadius: HANDLE / 2,
      backgroundColor: C.accentFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
