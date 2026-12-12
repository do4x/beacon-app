import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SPRING, TYPE, useStyles, useTheme } from '../theme';
import Icon from './Icon';

export { default as Icon } from './Icon';

// Building blocks shared by every screen. Shapes, press feedback and type roles come from Cleanly's ui.tsx;
// colours and type from the NIBIRU brand (theme.js).

// A band of page colour under the status bar, so scrolled content never runs into the clock.
export function StatusShade() {
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top, backgroundColor: C.bg, opacity: 0.94 }} />;
}

// Haptics: no-op on web and on devices without a motor.
export function buzz(kind = 'tap') {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'alert'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : kind === 'select'
          ? Haptics.selectionAsync()
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}

export function T({ v = 'body', color, style, children, ...props }) {
  const { C } = useTheme();
  const { maxScale, ...type } = TYPE[v];
  return (
    <Text maxFontSizeMultiplier={maxScale} {...props} style={[type, { color: color ?? C.text }, style]}>
      {children}
    </Text>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Anything pressable: shrinks a little on press-in with a quick spring and settles back on release, so the
// interface answers the finger before the action finishes.
export function Press({ style, children, disabled, scaleTo = 0.97, onPressIn, onPressOut, ...props }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduce) s.value = withSpring(scaleTo, SPRING.press);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, SPRING.release);
        onPressOut?.(e);
      }}
      {...props}
      style={[style, anim]}
    >
      {children}
    </AnimatedPressable>
  );
}

// Pill button. `accent` is the nibiru.net pink with dark text; `ink` is black (white at night).
export function Button({ title, onPress, variant = 'accent', icon, loading, disabled, small, style, accessibilityLabel }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const look = {
    accent: { bg: C.accentFill, fg: C.onAccent },
    ink: { bg: C.ink, fg: C.onInk },
    soft: { bg: C.surfaceSunk, fg: C.text },
    ghost: { bg: 'transparent', fg: C.text },
    danger: { bg: C.criticalSoft, fg: C.criticalText },
    glass: { bg: 'rgba(255,255,255,0.12)', fg: '#FFFFFF' }, // on the dark hero card
  }[variant];
  return (
    <Press
      onPress={(e) => {
        buzz('select');
        onPress?.(e);
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[styles.button, small && styles.buttonSmall, { backgroundColor: look.bg, opacity: disabled ? 0.45 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={look.fg} /> : icon ? <Icon name={icon} size={small ? 18 : 20} color={look.fg} strokeWidth={2.2} /> : null}
      <T v={small ? 'label' : 'button'} color={look.fg} numberOfLines={1} style={small && { fontFamily: TYPE.button.fontFamily }}>
        {title}
      </T>
    </Press>
  );
}

// Round icon-only button with a 44 pt target.
export function IconButton({ name, label, onPress, tone = 'surface', size = 44, style, color }) {
  const { C } = useTheme();
  const bg = tone === 'glass' ? C.glass : tone === 'clear' ? 'transparent' : C.surface;
  return (
    <Press
      onPress={(e) => {
        buzz('select');
        onPress?.(e);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg },
        tone !== 'clear' && { borderWidth: StyleSheet.hairlineWidth, borderColor: tone === 'glass' ? C.glassBorder : C.border },
        style,
      ]}
    >
      <Icon name={name} size={20} color={color ?? C.text} />
    </Press>
  );
}

// Small label pill. `solid` fills with the tone colour (urgent), otherwise a soft tint.
export function Tag({ label, tone = 'neutral', icon, solid, style }) {
  const { C } = useTheme();
  const tones = {
    critical: [C.critical, C.criticalSoft, C.criticalText],
    warn: [C.warn, C.warnSoft, C.warnText],
    ok: [C.ok, C.okSoft, C.okText],
    accent: [C.accentFill, C.accentSoft, C.accent],
    sky: [C.sky, C.skySoft, C.skyText],
    neutral: [C.text3, C.surfaceSunk, C.text2],
  }[tone];
  const fg = solid ? (tone === 'accent' || tone === 'sky' || tone === 'warn' ? '#14070E' : '#FFFFFF') : tones[2];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: solid ? tones[0] : tones[1] }, style]}>
      {icon && <Icon name={icon} size={12} color={fg} strokeWidth={2.4} />}
      <T v="eyebrow" color={fg} style={{ letterSpacing: 0.6 }}>
        {label}
      </T>
    </View>
  );
}

export function Badge({ n, style }) {
  const { C } = useTheme();
  if (!n) return null;
  return (
    <View style={[{ minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: C.critical, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Text style={{ color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 11, lineHeight: 13 }} maxFontSizeMultiplier={1.2}>
        {n > 99 ? '99+' : n}
      </Text>
    </View>
  );
}

export function Card({ children, style, tone = 'surface', ...props }) {
  const { C } = useTheme();
  const bg = { surface: C.surface, soft: C.surfaceSoft, accent: C.accentSoft, sky: C.skySoft, critical: C.criticalSoft }[tone];
  return (
    <View {...props} style={[{ backgroundColor: bg, borderRadius: RADIUS.card, borderCurve: 'continuous', padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border }, style]}>
      {children}
    </View>
  );
}

// Initials on the person's department colour.
export function Avatar({ name = '?', color, size = 36, ring }) {
  const { C } = useTheme();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color ?? C.surfaceSunk,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 2 : 0,
        borderColor: C.surface,
      }}
    >
      <Text style={{ fontFamily: 'InterTight_700Bold', fontSize: size * 0.38, color: '#0B0B12', letterSpacing: -0.2 }} maxFontSizeMultiplier={1.1}>
        {initials}
      </Text>
    </View>
  );
}

export function Notice({ text, tone = 'neutral', icon = 'alert', style, action }) {
  const { C } = useTheme();
  const [bg, fg] = { neutral: [C.surfaceSunk, C.text2], critical: [C.criticalSoft, C.criticalText], warn: [C.warnSoft, C.warnText], ok: [C.okSoft, C.okText] }[tone];
  return (
    <View accessibilityLiveRegion="polite" style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: RADIUS.md, borderCurve: 'continuous', backgroundColor: bg }, style]}>
      <Icon name={icon} size={18} color={fg} />
      <T v="caption" color={fg} style={{ flex: 1 }}>
        {text}
      </T>
      {action}
    </View>
  );
}

// Segmented control with a sliding thumb (spring), for 2–4 short options.
export function Segmented({ options, value, onChange, style }) {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = withSpring(index, SPRING.selection);
  }, [index, x]);
  const cell = w ? (w - 6) / options.length : 0;
  const thumb = useAnimatedStyle(() => ({ width: cell, transform: [{ translateX: 3 + x.value * cell }] }));
  return (
    <View style={[styles.seg, style]} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {w > 0 && <Animated.View style={[styles.segThumb, thumb]} />}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={styles.segItem}
            onPress={() => {
              buzz('select');
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
          >
            {o.icon && <Icon name={o.icon} size={16} color={on ? C.text : C.text3} />}
            <T v="label" color={on ? C.text : C.text3}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    button: {
      minHeight: 58,
      paddingHorizontal: 24,
      borderRadius: RADIUS.pill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    buttonSmall: { minHeight: 40, paddingHorizontal: 16, gap: 6 },
    seg: { flexDirection: 'row', height: 44, borderRadius: RADIUS.pill, backgroundColor: C.surfaceSunk, padding: 3 },
    segThumb: {
      position: 'absolute',
      top: 3,
      bottom: 3,
      left: 0,
      borderRadius: RADIUS.pill,
      backgroundColor: C.surface,
      shadowColor: C.shadow,
      shadowOpacity: C.scheme === 'dark' ? 0 : 0.08,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  });
