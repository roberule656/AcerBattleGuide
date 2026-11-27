import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LearnScreen } from '../screens/LearnScreen';
import { LessonPlayerScreen } from '../screens/LessonPlayerScreen';
import { OfflineScreen } from '../screens/OfflineScreen';
import { ProgressScreen } from '../screens/ProgressScreen';
import { ReviewScreen } from '../screens/ReviewScreen';
import { useAppStore } from '../store/useAppStore';
import { THEME_PALETTES } from '../theme/tokens';
import type { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function TabBadgeLabel({ label, color }: { label: string; color: string }) {
  return <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{label}</Text>;
}

function MainTabNavigator() {
  const themeMode = useAppStore((s) => s.themeMode);
  const dueCount = useAppStore((s) => s.snapshot?.dueReviews.length ?? 0);
  const palette = THEME_PALETTES[themeMode];

  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.textPrimary,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textSecondary,
      }}
    >
      <Tab.Screen
        name="Learn"
        component={LearnScreen}
        options={{
          title: 'Learn',
          headerTitle: 'AcerBattleGuide · Path',
          tabBarIcon: ({ color }) => <TabBadgeLabel label="PATH" color={color} />,
        }}
      />
      <Tab.Screen
        name="Review"
        component={ReviewScreen}
        options={{
          title: 'Review',
          headerTitle: 'Spaced Review (FSRS-5)',
          tabBarBadge: dueCount > 0 ? dueCount : undefined,
          tabBarIcon: ({ color }) => <TabBadgeLabel label="SRS" color={color} />,
        }}
      />
      <Tab.Screen
        name="Progress"
        component={ProgressScreen}
        options={{
          title: 'Progress',
          headerTitle: 'Readiness & Progress',
          tabBarIcon: ({ color }) => <TabBadgeLabel label="STAT" color={color} />,
        }}
      />
      <Tab.Screen
        name="Offline"
        component={OfflineScreen}
        options={{
          title: 'Offline',
          headerTitle: 'Offline Packs & Local DB',
          tabBarIcon: ({ color }) => <TabBadgeLabel label="PACK" color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const themeMode = useAppStore((s) => s.themeMode);
  const palette = THEME_PALETTES[themeMode];

  return (
    <Stack.Navigator
      screenOptions={{
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="LessonPlayer"
        component={LessonPlayerScreen}
        options={{
          headerShown: false,
          presentation: 'fullScreenModal',
        }}
      />
    </Stack.Navigator>
  );
}
