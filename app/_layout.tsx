import React, { useEffect } from "react";
import { LogBox } from "react-native";
import { Slot } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import "../global.css";

// Ignore deprecation warning from React Native 0.88 / React Navigation internals
LogBox.ignoreLogs([
  "ImageBackground is deprecated and will be removed in a future release",
]);

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000" }}>
        <StatusBar style="light" />
        <Slot />
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
