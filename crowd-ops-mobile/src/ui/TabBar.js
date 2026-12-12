import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPRING, useTheme } from '../theme';
import { Badge, T, buzz } from './index';
import Icon from './Icon';

// Floating glass tab bar, after Cleanly's CleanlyTabBar: a pill of frosted material with a selection lens
// that springs between tabs, swells while the finger is down and squashes a little with speed. Dragging
// along the bar scrubs the lens; releasing commits the tab under it.

// Liquid Glass on iOS 26 when the module is there, frosted blur otherwise (and a plain tint on Android,
// where real-time blur is costly).
let GlassView = null;
let liquidGlass = false;
try {
  const glass = require('expo-glass-effect');
  liquidGlass = Platform.OS === 'ios' && glass.isLiquidGlassAvailable?.() && glass.isGlassEffectAPIAvailable?.();
  if (liquidGlass) GlassView = glass.GlassView;
} catch {
  liquidGlass = false;
}

export const TAB_BAR_HEIGHT = 62;

function Material({ radius, tint, interactive }) {
  const { C, scheme } = useTheme();
  const style = [StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden' }];
  if (liquidGlass && GlassView) {
    return <GlassView pointerEvents="none" style={style} glassEffectStyle="regular" colorScheme={scheme} tintColor={tint} isInteractive={interactive} />;
  }
  if (Platform.OS === 'android') return <View pointerEvents="none" style={[style, { backgroundColor: tint ?? C.glass }]} />;
  return (
    <BlurView pointerEvents="none" style={style} tint={scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} intensity={90}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint ?? C.glass, opacity: tint ? 0.9 : 0.55 }]} />
    </BlurView>
  );
}

export default function TabBar({ tabs, active, onChange }) {
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [keyboard, setKeyboard] = useState(false);

  const barWidth = Math.min(width - 32, 440);
  const cell = (barWidth - 8) / tabs.length;
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.key === active));

  const sel = useSharedValue(activeIndex); // lens position, in tabs
  const press = useSharedValue(0); // 1 while a finger is down
  const speed = useSharedValue(0); // recent lens speed, for the squash

  useEffect(() => {
    sel.value = reduce ? activeIndex : withSpring(activeIndex, SPRING.selection);
  }, [activeIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  useAnimatedReaction(
    () => sel.value,
    (v, prev) => {
      if (prev === null || reduce) return;
      const impulse = Math.min(1, Math.abs(v - prev) * 10);
      if (impulse > speed.value) speed.value = impulse;
      speed.value = withTiming(0, { duration: 90 });
    },
  );

  useEffect(() => {
    const ev = Platform.OS === 'ios' ? ['keyboardWillShow', 'keyboardWillHide'] : ['keyboardDidShow', 'keyboardDidHide'];
    const a = Keyboard.addListener(ev[0], () => setKeyboard(true));
    const b = Keyboard.addListener(ev[1], () => setKeyboard(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  const commit = (i) => {
    const t = tabs[i];
    if (!t) return;
    if (t.key !== active) buzz('select');
    onChange(t.key);
  };

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onBegin: () => {
      press.value = reduce ? 0 : withSpring(1, SPRING.press);
    },
    onUpdate: (e) => {
      sel.value = Math.max(0, Math.min(tabs.length - 1, (e.x - 4 - cell / 2) / cell));
    },
    onDeactivate: (e) => {
      if (e.canceled) return;
      const i = Math.max(0, Math.min(tabs.length - 1, Math.round(sel.value)));
      sel.value = reduce ? i : withSpring(i, SPRING.selection);
      scheduleOnRN(commit, i);
    },
    onFinalize: () => {
      press.value = withSpring(0, SPRING.release);
    },
  });

  const lens = useAnimatedStyle(() => {
    const target = Math.round(sel.value);
    const apart = Math.min(1, Math.abs(sel.value - target) * 4);
    const k = Math.max(press.value, apart);
    const v = speed.value;
    return {
      shadowOpacity: 0.06 + k * 0.14,
      transform: [
        { translateX: 4 + sel.value * cell },
        { translateY: -3 * k },
        { scaleX: (1 + (18 / cell) * k) * (1 - v * 0.35) },
        { scaleY: (1 + 0.22 * k) * (1 + v * 0.2) },
      ],
    };
  });

  if (keyboard) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <GestureDetector gesture={pan}>
        <View style={[styles.bar, { width: barWidth, shadowColor: C.shadow }]} accessibilityRole="tablist">
          <Material radius={TAB_BAR_HEIGHT / 2} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.hairline, { borderColor: C.glassBorder }]} />
          <Animated.View pointerEvents="none" style={[styles.lens, { width: cell, shadowColor: C.accent }, lens]}>
            <Material radius={26} tint={C.accentSoft} interactive />
          </Animated.View>
          {tabs.map((t, i) => (
            <TabItem key={t.key} tab={t} index={i} cell={cell} sel={sel} press={press} on={t.key === active} onPress={() => commit(i)} />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

// Two copies of the icon and label, the idle grey and the active accent, cross-faded by how close the lens
// is: the colour follows the lens continuously instead of snapping when the tab changes.
function TabItem({ tab, index, cell, sel, press, on, onPress }) {
  const { C } = useTheme();
  const idle = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(sel.value - index));
    return { opacity: 1 - near };
  });
  const lit = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(sel.value - index));
    return { opacity: near, transform: [{ translateY: -2 * press.value * near }, { scale: 0.96 + near * 0.04 + press.value * near * 0.08 }] };
  });
  const label = tab.badge ? `${tab.label}, ${tab.badge} noi` : tab.label;
  return (
    <Pressable
      onPress={onPress}
      style={{ position: 'absolute', left: 4 + index * cell, width: cell, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
    >
      <View style={styles.iconSlot}>
        <Animated.View style={[StyleSheet.absoluteFill, idle]}>
          <Icon name={tab.icon} size={22} color={C.text3} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, lit]}>
          <Icon name={tab.icon} size={22} color={C.accent} strokeWidth={2.3} />
        </Animated.View>
        <Badge n={tab.badge} style={styles.badge} />
      </View>
      <View style={styles.labelSlot}>
        <Animated.View style={[styles.labelLayer, idle]}>
          <T v="eyebrow" color={C.text3} style={styles.label} numberOfLines={1}>
            {tab.label}
          </T>
        </Animated.View>
        <Animated.View style={[styles.labelLayer, lit]}>
          <T v="eyebrow" color={C.accent} style={styles.label} numberOfLines={1}>
            {tab.label}
          </T>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    borderCurve: 'continuous',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  hairline: { borderRadius: TAB_BAR_HEIGHT / 2, borderWidth: StyleSheet.hairlineWidth },
  lens: {
    position: 'absolute',
    left: 0,
    top: 5,
    height: TAB_BAR_HEIGHT - 10,
    borderRadius: 26,
    borderCurve: 'continuous',
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  iconSlot: { width: 22, height: 22 },
  badge: { position: 'absolute', top: -6, left: 14 },
  labelSlot: { width: '100%', height: 14, marginTop: 3 },
  labelLayer: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center' },
  label: { fontSize: 10, letterSpacing: 0.4 },
});
