import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BEACON_HEADER, EASE_DRAWER, EASE_OUT, RADIUS, useStyles } from '../theme';
import { T } from './index';

const drawer = Easing.bezier(...EASE_DRAWER);
const easeOut = Easing.bezier(...EASE_OUT);

// Bottom sheet (profile, pickers). Slides up on the iOS drawer curve, leaves faster than it came, and can be
// flicked away: a fast downward swipe closes it however short the drag; dragging up meets friction.
export default function Sheet({ visible, onClose, title, children, footer }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [h, setH] = useState(0);
  const [kb, setKb] = useState(0);
  const entered = useRef(false);
  const y = useSharedValue(800);
  const fade = useSharedValue(0);
  if (visible && !mounted) setMounted(true);

  // A Modal does not move for the keyboard on its own: lift the panel by the keyboard's height.
  useEffect(() => {
    if (!mounted) return;
    const ev = Platform.OS === 'ios' ? ['keyboardWillShow', 'keyboardWillHide'] : ['keyboardDidShow', 'keyboardDidHide'];
    const a = Keyboard.addListener(ev[0], (e) => setKb(e.endCoordinates.height));
    const b = Keyboard.addListener(ev[1], () => setKb(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, [mounted]);

  useEffect(() => {
    if (!visible && mounted) {
      entered.current = false;
      Keyboard.dismiss();
      fade.set(withTiming(0, { duration: 200, easing: easeOut }));
      y.set(withTiming(reduce ? 0 : h || 800, { duration: 220, easing: easeOut }, (done) => done && scheduleOnRN(setMounted, false)));
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Enter once the panel has a height, so it starts exactly below the screen edge. Later height changes
  // (content, keyboard) must not replay the entrance.
  useEffect(() => {
    if (!visible || !h || entered.current) return;
    entered.current = true;
    y.set(reduce ? 0 : h);
    y.set(withTiming(0, { duration: reduce ? 0 : 420, easing: drawer }));
    fade.set(withTiming(1, { duration: 260, easing: easeOut }));
  }, [visible, h]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onUpdate: (e) => {
      // friction above the resting point instead of a hard stop
      y.set(e.translationY < 0 ? e.translationY * 0.18 : e.translationY);
    },
    onDeactivate: (e) => {
      if (e.translationY > h * 0.3 || e.velocityY > 650) scheduleOnRN(onClose);
      else y.set(withTiming(0, { duration: 260, easing: drawer }));
    },
  });

  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: fade.get() }));

  if (!mounted) return null;
  return (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Închide" />
        </Animated.View>
        <Animated.View style={[styles.panel, { paddingBottom: kb ? 12 : 12 + insets.bottom, bottom: kb }, panel]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
          <GestureDetector gesture={pan}>
            <View style={styles.head} accessibilityRole="header">
              <View style={styles.grip} />
              {!!title && <T v="title" color={BEACON_HEADER.text}>{title}</T>}
            </View>
          </GestureDetector>
          {children}
          {footer}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    scrim: { backgroundColor: C.scrim },
    panel: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: '88%',
      backgroundColor: C.surface,
      borderTopLeftRadius: RADIUS.sheet,
      borderTopRightRadius: RADIUS.sheet,
      borderCurve: 'continuous',
      paddingHorizontal: 20,
    },
    head: { marginHorizontal: -20, marginBottom: 14, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, gap: 11, backgroundColor: BEACON_HEADER.background, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderCurve: 'continuous' },
    grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: BEACON_HEADER.muted, opacity: 0.55 },
  });
