import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// Per-weight imports so only the five weights we use are bundled, not the whole family.
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { ChatProvider, IncidentsProvider } from './src/shared';
import StaffScreen from './src/StaffScreen';
import { ThemeProvider, useTheme } from './src/theme';

// Nibiru Crowd Ops, staff app. Incident and chat state come from the same providers as the web app.
export default function App() {
  const [fontsReady] = useFonts({ SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, Inter_400Regular, Inter_600SemiBold, Inter_700Bold });
  return (
    <ThemeProvider>
      <Root fontsReady={fontsReady} />
    </ThemeProvider>
  );
}

function Root({ fontsReady }) {
  const { C, scheme } = useTheme();

  // The window behind the app (seen during keyboard and sheet animations) follows the theme too.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(C.bg).catch(() => {});
  }, [C.bg]);

  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaProvider>
        <IncidentsProvider>
          <ChatProvider>
            <StaffScreen />
          </ChatProvider>
        </IncidentsProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
