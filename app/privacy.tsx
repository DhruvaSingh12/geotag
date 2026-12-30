import React from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppIcon as Ionicons } from "@/components/AppIcon";

export default function PrivacyPolicyScreen() {
  const router = useRouter();

  return (
    <View className="flex-1 bg-[#0c0d10]">
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className="flex-row items-center px-4 py-3 border-b border-white/10">
          <TouchableOpacity
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace("/gallery");
            }}
            className="mr-2 h-10 w-10 items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={22} color="#f0f1f4" />
          </TouchableOpacity>
          <Text className="text-[20px] font-bold text-[#f0f1f4]">Privacy Policy</Text>
        </View>

        <ScrollView contentContainerClassName="px-5 py-6 pb-12">
          <Text className="text-xs text-[#9ca3af] mb-5">
            Last updated: December 30, 2026 · GeoTag (com.dhruva12.geotag)
          </Text>

          <Text className="text-sm leading-6 text-[#e5e7eb] mb-5">
            GeoTag respects your privacy. All photos, notes, and geotag records are stored locally on your device. The App does not require an account, does not show ads, and does not upload your photos to any developer server.
          </Text>

          <Text className="text-base font-bold text-[#a9c7ff] mb-2">1. Permissions Used</Text>
          <Text className="text-sm leading-6 text-[#d1d5db] mb-4">
            • Camera: Used only to capture photos.{"\n"}
            • Precise Location (GPS): Used to embed GPS EXIF coordinates into photos and display location overlays.{"\n"}
            • Photos / Media Library: Used to import existing photos, read embedded GPS metadata, and save geotagged copies to your gallery.
          </Text>

          <Text className="text-base font-bold text-[#a9c7ff] mb-2">2. Third-Party Services</Text>
          <Text className="text-sm leading-6 text-[#d1d5db] mb-4">
            To resolve coordinates into readable addresses and display map/flag previews, the App may send only the coordinates or country code to your device&apos;s native geocoder, OpenStreetMap Nominatim (fallback), Esri ArcGIS map tiles, and FlagCDN.
          </Text>

          <Text className="text-base font-bold text-[#a9c7ff] mb-2">3. Your Control</Text>
          <Text className="text-sm leading-6 text-[#d1d5db]">
            You can delete any photo from GeoTag at any time, or uninstall the App to remove all locally stored data.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
