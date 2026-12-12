import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// Per-weight imports so only the weights we use are bundled. Inter Tight stands in for nibiru.net's
// Helvetica Now Display (see theme.js); Inter carries small text.
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { InterTight_700Bold } from '@expo-google-fonts/inter-tight/700Bold';
import { InterTight_800ExtraBold } from '@expo-google-fonts/inter-tight/800ExtraBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import TaskToast from './src/components/TaskToast';
import AssistantScreen from './src/screens/AssistantScreen';
import ChatScreen from './src/screens/ChatScreen';
import MapScreen from './src/screens/MapScreen';
import TaskScreen from './src/screens/TaskScreen';
import { SessionProvider, useSession } from './src/session';
import { ThemeProvider, useTheme } from './src/theme';
import TabBar from './src/ui/TabBar';

// NIBIRU Staff: the phone of everyone working the festival. Tasks, the map, chat and the assistant all come
// from the staff backend in apps/server.
export default function App() {
  const [fontsReady] = useFonts({
    InterTight_600SemiBold,
    InterTight_700Bold,
    InterTight_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  return (
    <ThemeProvider>
      <Root fontsReady={fontsReady} />
    </ThemeProvider>
  );
}

function Root({ fontsReady }) {
  const { C } = useTheme();

  // The window behind the app (seen during keyboard and sheet animations) follows the theme too.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(C.bg).catch(() => {});
  }, [C.bg]);

  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaProvider>
        <SessionProvider>
          <Tabs />
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const SCREENS = { task: TaskScreen, map: MapScreen, chat: ChatScreen, assistant: AssistantScreen };

// Tabs switch instantly (they are used dozens of times a shift: an animation would only slow them down).
// A tab stays mounted once opened, so the map keeps its zoom and the assistant its conversation.
function Tabs() {
  const { tab, setTab, myTasks, unread, openChannel } = useSession();
  const { scheme } = useTheme();
  const [visited, setVisited] = useState(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set(visited).add(tab));

  const tabs = [
    { key: 'task', label: 'Sarcină', icon: 'task', badge: tab === 'task' ? 0 : myTasks.length },
    { key: 'map', label: 'Hartă', icon: 'map' },
    { key: 'chat', label: 'Chat', icon: 'chat', badge: unread },
    { key: 'assistant', label: 'Asistent', icon: 'spark' },
  ];

  return (
    <View style={{ flex: 1 }}>
      {Object.entries(SCREENS).map(([key, Screen]) =>
        visited.has(key) || key === tab ? (
          <View
            key={key}
            style={[StyleSheet.absoluteFill, key !== tab && { display: 'none' }]}
            accessibilityElementsHidden={key !== tab}
            importantForAccessibility={key === tab ? 'auto' : 'no-hide-descendants'}
          >
            <Screen />
          </View>
        ) : null,
      )}
      {/* an open conversation gets the whole screen for its composer; the back button returns to the list */}
      {!(tab === 'chat' && openChannel) && <TabBar tabs={tabs} active={tab} onChange={setTab} />}
      <TaskToast />
      <StatusBar style={tab === 'chat' || scheme === 'dark' ? 'light' : 'dark'} />
    </View>
  );
}
