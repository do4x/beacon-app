import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector, usePanGesture, useTapGesture, useExclusiveGestures } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../session';
import { RADIUS, useStyles, useTheme } from '../theme';
import { Icon, T } from '../ui';

const SHOW_MS = 7000;
const enter = Easing.bezier(0.23, 1, 0.32, 1);

// A new task arrives: a banner drops from the top edge and leaves the same way, so flicking it up feels
// like the natural way to put it away. Tap opens the task. Timer pauses while a finger is on it.
export default function TaskToast() {
  const styles = useStyles(makeStyles);
  const { C } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { toast, setToast, setTab } = useSession();
  const [shown, setShown] = useState(null);
  const [held, setHeld] = useState(false);
  const y = useSharedValue(-200);
  const fade = useSharedValue(0);

  const hide = () => {
    fade.value = withTiming(0, { duration: 180 });
    y.value = withTiming(reduce ? 0 : -200, { duration: 220, easing: enter }, (done) => done && scheduleOnRN(setShown, null));
    setToast(null);
  };

  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    y.value = reduce ? 0 : -120;
    fade.value = withTiming(1, { duration: 200 });
    y.value = withTiming(0, { duration: 400, easing: enter });
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!shown || held) return;
    const t = setTimeout(hide, SHOW_MS);
    return () => clearTimeout(t);
  }, [shown, held]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = () => {
    setTab('task');
    hide();
  };

  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onBegin: () => scheduleOnRN(setHeld, true),
    onUpdate: (e) => {
      // up follows the finger, down meets resistance
      y.value = e.translationY < 0 ? e.translationY : e.translationY * 0.15;
    },
    onDeactivate: (e) => {
      if (e.translationY < -30 || e.velocityY < -500) scheduleOnRN(hide);
      else y.value = withTiming(0, { duration: 240, easing: enter });
    },
    onFinalize: () => scheduleOnRN(setHeld, false),
  });
  const tap = useTapGesture({ onDeactivate: (e) => !e.canceled && scheduleOnRN(open) });
  const gesture = useExclusiveGestures(pan, tap);

  const style = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateY: y.value }] }));

  if (!shown) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 6, paddingHorizontal: 12 }]}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.card, style]} accessibilityRole="alert" accessibilityLabel={`${shown.title}. ${shown.body}`} accessibilityHint="Atinge pentru a deschide sarcina">
          <View style={[styles.icon, { backgroundColor: shown.urgent ? C.critical : C.accentFill }]}>
            <Icon name={shown.urgent ? 'flame' : 'task'} size={20} color={shown.urgent ? '#FFFFFF' : C.onAccent} strokeWidth={2.4} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="eyebrow" color={shown.urgent ? C.criticalText : C.accent}>
              {shown.urgent ? 'Urgent · ' : ''}
              {shown.title}
            </T>
            <T v="bodyStrong" numberOfLines={2}>
              {shown.body}
            </T>
          </View>
          <Icon name="right" size={18} color={C.text3} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: RADIUS.card,
      borderCurve: 'continuous',
      backgroundColor: C.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: C.border,
      shadowColor: C.shadow,
      shadowOpacity: C.scheme === 'dark' ? 0.5 : 0.16,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
      elevation: 12,
    },
    icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  });
