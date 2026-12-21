import React from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { AppIcon as Ionicons } from "@/components/AppIcon";

interface PermissionsGateProps {
  cameraPermission: boolean | null;
  locationPermission: boolean | null;
  onRequestCamera: () => void;
  onRequestLocation: () => void;
}

export function PermissionsGate({
  cameraPermission,
  locationPermission,
  onRequestCamera,
  onRequestLocation,
}: PermissionsGateProps) {
  const isLoading = cameraPermission === null || locationPermission === null;

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0c0d10]">
        <ActivityIndicator size="large" color="#a9c7ff" />
        <Text className="mt-[15px] text-sm text-[#c3c7d0]">Preparing your camera</Text>
      </View>
    );
  }

  if (cameraPermission && locationPermission) return null;

  return (
    <View className="flex-1 justify-center bg-[#0c0d10] px-[26px]">
      <View className="mb-[22px] h-16 w-16 items-center justify-center rounded-[22px] bg-[#20252d]">
        <Ionicons name="camera-outline" size={30} color="#c3d7ff" />
      </View>
      <Text className="mb-[10px] text-[10px] font-bold tracking-[1.6px] text-[#a9c7ff]">GEOTAG CAMERA</Text>
      <Text className="max-w-[300px] text-[27px] font-bold leading-[33px] tracking-[-0.5px] text-[#f2f3f6]">
        A little access is needed
      </Text>
      <Text className="mt-[10px] max-w-[350px] text-sm leading-[21px] text-[#a5aab4]">
        Camera access lets you take photos. Location access adds coordinates and a place name to each shot.
      </Text>

      <View className="mt-7 gap-[10px]">
        {!cameraPermission && (
          <TouchableOpacity className="min-h-[70px] flex-row items-center rounded-[19px] border border-white/[0.07] bg-[#1b1d22] px-[13px]" onPress={onRequestCamera} activeOpacity={0.78} accessibilityRole="button">
            <View className="mr-3 h-10 w-10 items-center justify-center rounded-[14px] bg-[#a9c7ff]/[0.12]">
              <Ionicons name="camera-outline" size={20} color="#c3d7ff" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-[#f0f1f4]">Camera</Text>
              <Text className="mt-[3px] text-[11px] text-[#969ca7]">Required to take photos</Text>
            </View>
            <Text className="mx-2 text-[13px] font-bold text-[#c3d7ff]">Allow</Text>
          </TouchableOpacity>
        )}
        {!locationPermission && (
          <TouchableOpacity className="min-h-[70px] flex-row items-center rounded-[19px] border border-white/[0.07] bg-[#1b1d22] px-[13px]" onPress={onRequestLocation} activeOpacity={0.78} accessibilityRole="button">
            <View className="mr-3 h-10 w-10 items-center justify-center rounded-[14px] bg-[#a9c7ff]/[0.12]">
              <Ionicons name="location-outline" size={20} color="#c3d7ff" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-[#f0f1f4]">Location</Text>
              <Text className="mt-[3px] text-[11px] text-[#969ca7]">Adds a geotag to your photos</Text>
            </View>
            <Text className="mx-2 text-[13px] font-bold text-[#c3d7ff]">Allow</Text>
          </TouchableOpacity>
        )}
      </View>
      <Text className="mt-[18px] text-[11px] leading-4 text-[#777e89]">You can change permissions later in device settings.</Text>
    </View>
  );
}
