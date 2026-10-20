import { MaterialIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/src/theme/theme';

const TAB_BAR_HEIGHT = 72;

type TabIconName = keyof typeof MaterialIcons.glyphMap;

function TabIcon({
  name,
  color,
  focused,
}: {
  name: TabIconName;
  color: ColorValue;
  focused: boolean;
}) {
  return <MaterialIcons color={color} name={name} size={focused ? 27 : 24} />;
}

export default function CitizenTabsLayout() {
  const insets = useSafeAreaInsets();
  const tabBarBottom = Math.max(
    insets.bottom + 8,
    Platform.OS === 'ios' ? 18 : 14,
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '800',
          marginTop: 2,
        },
        tabBarStyle: {
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: tabBarBottom,
          height: TAB_BAR_HEIGHT,
          borderRadius: 28,
          borderTopWidth: 0,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          paddingBottom: Platform.OS === 'ios' ? 16 : 10,
          paddingTop: 10,
          shadowColor: colors.text,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.12,
          shadowRadius: 18,
          elevation: 12,
        },
        tabBarItemStyle: {
          borderRadius: 22,
        },
      }}>
      <Tabs.Screen
        name="home"
        options={{
          title: 'Início',
          tabBarIcon: ({ color, focused }) => <TabIcon color={color} focused={focused} name="home-filled" />,
        }}
      />

      <Tabs.Screen
        name="my-requests"
        options={{
          title: 'Solicitações',
          tabBarIcon: ({ color, focused }) => <TabIcon color={color} focused={focused} name="assignment" />,
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color, focused }) => <TabIcon color={color} focused={focused} name="person" />,
        }}
      />
    </Tabs>
  );
}
