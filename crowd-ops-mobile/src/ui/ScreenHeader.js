import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BEACON_HEADER, RADIUS } from '../theme';
import { T } from './index';

export default function ScreenHeader({ title, subtitle = 'Date simulate', leading, action, children, compact = false }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.header, compact && styles.compact, { paddingTop: top + (compact ? 8 : 13) }]}>
      <View pointerEvents="none" style={styles.pink} />
      <View pointerEvents="none" style={styles.sky} />
      <View style={styles.row}>
        {leading}
        <View style={styles.labels}>
          <T v="display" color={BEACON_HEADER.text} style={[styles.title, compact && styles.smallTitle]} accessibilityRole="header">{title}</T>
          {!!subtitle && <T v="caption" color={BEACON_HEADER.muted}>{subtitle}</T>}
        </View>
        {action}
      </View>
      {children && <View style={compact ? styles.smallBody : styles.body}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: BEACON_HEADER.background,
    borderBottomLeftRadius: RADIUS.sheet,
    borderBottomRightRadius: RADIUS.sheet,
    borderCurve: 'continuous',
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  compact: { paddingBottom: 11 },
  pink: { position: 'absolute', top: -103, right: -52, width: 254, height: 254, borderRadius: 127, backgroundColor: 'rgba(255, 160, 209, 0.13)' },
  sky: { position: 'absolute', bottom: -155, left: -123, width: 292, height: 292, borderRadius: 146, backgroundColor: 'rgba(173, 226, 255, 0.11)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  labels: { flex: 1, minWidth: 0, gap: 3 },
  title: { textTransform: 'none', fontSize: 33, lineHeight: 36, letterSpacing: -0.75 },
  smallTitle: { fontSize: 28, lineHeight: 31, letterSpacing: -0.6 },
  body: { marginTop: 19 },
  smallBody: { marginTop: 11 },
});
