import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { EASE_OUT, F, useStyles, useTheme } from '../theme';

const easeOut = Easing.bezier(...EASE_OUT);

// Haptics are a nice-to-have: no-op on web and when the device has none.
export function buzz(kind = 'tap') {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'alert'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}

// Pressable that scales to 0.97 while pressed (160 ms ease-out), so every tap feels heard.
export function PressScale({ style, children, disabled, ...props }) {
  const pressed = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: 1 - pressed.value * 0.03 }] }));
  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => (pressed.value = withTiming(1, { duration: 160, easing: easeOut }))}
      onPressOut={() => (pressed.value = withTiming(0, { duration: 160, easing: easeOut }))}
      {...props}
    >
      <Animated.View style={[style, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Count({ n }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.count}>
      <Text style={styles.countText}>{n}</Text>
    </View>
  );
}

const STEPS = [
  { key: 'assigned', label: 'Assigned' },
  { key: 'en_route', label: 'En route' },
  { key: 'on_site', label: 'On site' },
  { key: 'resolved', label: 'Resolved' },
];

// Task progress as a 4-step track. En route and On site can be set by tapping; Resolved needs the slider.
export function StepTrack({ step, onPick }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  return (
    <View style={styles.steps} accessibilityRole="list" accessibilityLabel="Task progress">
      {/* one track behind all dots: grey rail, blue up to the current step */}
      <View style={styles.rail} />
      <View style={[styles.rail, styles.railOn, { width: `${(step / (STEPS.length - 1)) * 75}%` }]} />
      {STEPS.map((s, i) => {
        const past = i < step;
        const now = i === step;
        const pickable = (s.key === 'en_route' || s.key === 'on_site') && !now;
        return (
          <Pressable
            key={s.key}
            style={styles.step}
            disabled={!pickable}
            onPress={() => {
              buzz();
              onPick(s.key);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: now, disabled: !pickable }}
          >
            <View style={[styles.stepDot, past && styles.stepDotPast, now && styles.stepDotNow]} />
            <Text style={[styles.stepLabel, past && { color: C.text2 }, now && styles.stepLabelNow]}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const HANDLE = 56;
const INSET = 4;

// Drag the handle to the end to confirm. Releasing early springs it back.
export function SlideToConfirm({ label, doneLabel, onConfirm }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const [width, setWidth] = useState(0);
  const [done, setDone] = useState(false);
  const x = useSharedValue(0);
  // Track length lives in a shared value: the gesture callbacks run on the UI thread and must see
  // the measured width, not the value from the first render.
  const max = useSharedValue(1);
  useEffect(() => {
    max.value = Math.max(1, width - HANDLE - INSET * 2);
  }, [width, max]);

  const finish = () => {
    setDone(true);
    buzz('success');
    setTimeout(onConfirm, 260);
  };

  const pan = usePanGesture({
    enabled: !done,
    onUpdate: (e) => {
      x.value = Math.min(max.value, Math.max(0, e.translationX));
    },
    onDeactivate: () => {
      if (x.value >= max.value * 0.82) {
        x.value = withTiming(max.value, { duration: 160, easing: easeOut });
        scheduleOnRN(finish);
      } else {
        x.value = withSpring(0, { duration: 400, dampingRatio: 0.8 });
      }
    },
  });

  const handleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.value + HANDLE + INSET }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, max.value * 0.7], [1, 0], 'clamp') }));

  return (
    <View
      style={[styles.slide, done && styles.slideDone]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && !done && finish()}
    >
      <Animated.View style={[styles.slideFill, done && { backgroundColor: C.ok }, fillStyle]} />
      <Animated.Text style={[styles.slideLabel, done && styles.slideLabelDone, !done && labelStyle]}>{done ? doneLabel : label}</Animated.Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.handle, handleStyle]}>
          <Svg width={24} height={24} viewBox="0 0 24 24">
            {done ? (
              <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <Path d="M9 5l7 7-7 7" fill="none" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            )}
          </Svg>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

// Pill that opens a bottom-sheet list (availability, staff profile).
export function PillPicker({ value, options, onChange, title, icon, tone }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.value === value) || options[0];
  const groups = [...new Set(options.map((o) => o.group || ''))];
  const toneStyle = tone === 'available' ? styles.pillOk : tone === 'busy' ? styles.pillWarn : null;

  return (
    <>
      <PressScale style={[styles.pill, toneStyle]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${title}: ${current.label}`}>
        {icon}
        {current.dot && <View style={[styles.dot, { backgroundColor: current.dot }]} />}
        <Text style={[styles.pillText, tone === 'available' && { color: C.okText }, tone === 'busy' && { color: C.warnText }]} numberOfLines={1}>
          {current.label}
        </Text>
        <Svg width={14} height={14} viewBox="0 0 24 24">
          <Path d="M6 9l6 6 6-6" fill="none" stroke={C.text3} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </PressScale>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
          <View style={styles.grip} />
          <Text style={styles.sheetTitle}>{title}</Text>
          <ScrollView style={{ maxHeight: 420 }}>
            {groups.map((g) => (
              <View key={g || 'all'}>
                {!!g && <Text style={styles.group}>{g}</Text>}
                {options
                  .filter((o) => (o.group || '') === g)
                  .map((o) => {
                    const selected = o.value === value;
                    return (
                      <Pressable
                        key={o.value}
                        style={({ pressed }) => [styles.option, (pressed || selected) && styles.optionOn]}
                        onPress={() => {
                          buzz();
                          onChange(o.value);
                          setOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        {o.dot && <View style={[styles.dot, { backgroundColor: o.dot }]} />}
                        <Text style={styles.optionText}>{o.label}</Text>
                        {!!o.hint && <Text style={styles.optionHint}>{o.hint}</Text>}
                        {selected && (
                          <Svg width={18} height={18} viewBox="0 0 24 24" style={{ marginLeft: o.hint ? 8 : 'auto' }}>
                            <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.blue} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                          </Svg>
                        )}
                      </Pressable>
                    );
                  })}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

// Banner that drops in from the top when a new task arrives: 400 ms in, 200 ms out, gone after 4 s.
export function TaskToast({ toast, onPress }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const y = useSharedValue(-140);
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    y.value = withTiming(0, { duration: 400, easing: Easing.bezier(0.25, 0.1, 0.25, 1) });
    const t = setTimeout(() => {
      y.value = withTiming(-140, { duration: 200, easing: easeOut });
    }, 4000);
    return () => clearTimeout(t);
  }, [toast, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  if (!shown) return null;
  return (
    <Animated.View style={[styles.toastWrap, { top: insets.top + 8 }, style]} pointerEvents="box-none">
      <Pressable
        style={styles.toast}
        onPress={() => {
          y.value = withTiming(-140, { duration: 200, easing: easeOut });
          onPress?.();
        }}
        accessibilityRole="alert"
      >
        <View style={styles.toastIcon}>
          <Text style={styles.toastGlyph}>!</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.toastTitle}>{shown.title}</Text>
          <Text style={styles.toastBody} numberOfLines={1}>
            {shown.body}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: C.critical, alignItems: 'center', justifyContent: 'center' },
    countText: { color: '#FFFFFF', fontFamily: F.bodyBold, fontSize: 11 },

    steps: { flexDirection: 'row', marginTop: 16, marginBottom: 12 },
    step: { flex: 1, alignItems: 'center', gap: 7 },
    rail: { position: 'absolute', top: 11, left: '12.5%', width: '75%', height: 3, borderRadius: 2, backgroundColor: C.surface3 },
    railOn: { backgroundColor: C.blue },
    stepDot: { width: 25, height: 25, borderRadius: 13, backgroundColor: C.surface, borderWidth: 3, borderColor: C.surface3 },
    stepDotPast: { backgroundColor: C.blue, borderColor: C.blue },
    stepDotNow: { backgroundColor: C.blue, borderColor: C.surface, outlineWidth: 5, outlineStyle: 'solid', outlineColor: C.blueRing },
    stepLabel: { fontFamily: F.bodySemi, fontSize: 12, color: C.text3 },
    stepLabelNow: { color: C.text, fontFamily: F.bodyBold },

    slide: { height: 64, borderRadius: 32, backgroundColor: C.surface2, borderWidth: 1, borderColor: 'rgba(14, 147, 132, 0.5)', justifyContent: 'center', overflow: 'hidden' },
    slideDone: { borderColor: C.ok },
    slideFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 32, backgroundColor: 'rgba(14, 147, 132, 0.25)' },
    slideLabel: { textAlign: 'center', paddingLeft: 56, fontFamily: F.display, fontSize: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: C.okText },
    slideLabelDone: { color: '#FFFFFF', paddingLeft: 0 },
    handle: { position: 'absolute', left: INSET, top: 3, width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' },

    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 40,
      paddingLeft: 14,
      paddingRight: 12,
      borderRadius: 20,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    pillOk: { borderColor: 'rgba(14, 147, 132, 0.6)' },
    pillWarn: { borderColor: 'rgba(255, 176, 32, 0.7)', backgroundColor: C.warnBg },
    pillText: { fontFamily: F.bodySemi, fontSize: 14, color: C.text2, maxWidth: 130 },
    dot: { width: 9, height: 9, borderRadius: 5 },

    scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: C.scrim },
    sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 12, paddingTop: 10 },
    grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.border, marginBottom: 10 },
    sheetTitle: { fontFamily: F.display, fontSize: 18, color: C.text, paddingHorizontal: 12, marginBottom: 6 },
    group: { fontFamily: F.display, fontSize: 12, color: C.blueText, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
    option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 14 },
    optionOn: { backgroundColor: C.surface3 },
    optionText: { fontFamily: F.bodySemi, fontSize: 15, color: C.text },
    optionHint: { marginLeft: 'auto', fontFamily: F.body, fontSize: 12, color: C.text3 },

    toastWrap: { position: 'absolute', left: 12, right: 12, zIndex: 50 },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 18,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.criticalBorder,
      shadowColor: C.shadow,
      shadowOpacity: 0.18,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 10 },
      elevation: 8,
    },
    toastIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.critical, alignItems: 'center', justifyContent: 'center' },
    toastGlyph: { color: '#FFFFFF', fontFamily: F.display, fontSize: 18 },
    toastTitle: { fontFamily: F.display, fontSize: 15, color: C.text },
    toastBody: { fontFamily: F.body, fontSize: 13, color: C.text2, marginTop: 1 },
  });
