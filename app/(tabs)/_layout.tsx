import React from 'react';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../src/components/FloatingTabBar';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {/* Discover Mode */}
      <Tabs.Screen name="home" />
      <Tabs.Screen name="reels" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="community" />

      {/* FitMe Mode (Member & Coach) */}
      <Tabs.Screen name="tracker" />
      <Tabs.Screen name="diet" />
      <Tabs.Screen name="coach" />
      <Tabs.Screen name="activity" />

      {/* Shared Profile */}
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
