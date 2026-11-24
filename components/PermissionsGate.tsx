import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";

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
      <View className="flex-1 bg-black items-center justify-center">
        <ActivityIndicator size="large" color="#fff" />
        <Text className="text-white text-base mt-4">
          Checking permissions...
        </Text>
      </View>
    );
  }

  if (cameraPermission && locationPermission) {
    return null;
  }

  return (
    <View className="flex-1 bg-black items-center justify-center px-8">
      <Ionicons name="warning" size={48} color="#f59e0b" />
      <Text className="text-white text-xl font-bold mt-6 text-center">
        Permissions Required
      </Text>
      <Text className="text-gray-400 text-center mt-3 text-base leading-6">
        GeoTag Camera needs access to your camera and location to capture
        geotagged photos.
      </Text>

      <View className="w-full mt-8 gap-4">
        {!cameraPermission && (
          <TouchableOpacity
            className="flex-row items-center bg-white/10 rounded-2xl px-5 py-4 active:scale-95"
            onPress={onRequestCamera}
            activeOpacity={0.7}
          >
            <Ionicons name="camera" size={24} color="#fff" />
            <View className="ml-4 flex-1">
              <Text className="text-white font-semibold text-base">
                Camera Access
              </Text>
              <Text className="text-gray-400 text-sm mt-0.5">
                Required to take photos
              </Text>
            </View>
            <Text className="text-blue-400 font-semibold">Grant</Text>
          </TouchableOpacity>
        )}

        {!locationPermission && (
          <TouchableOpacity
            className="flex-row items-center bg-white/10 rounded-2xl px-5 py-4 active:scale-95"
            onPress={onRequestLocation}
            activeOpacity={0.7}
          >
            <Ionicons name="location" size={24} color="#fff" />
            <View className="ml-4 flex-1">
              <Text className="text-white font-semibold text-base">
                Location Access
              </Text>
              <Text className="text-gray-400 text-sm mt-0.5">
                Required to geotag photos
              </Text>
            </View>
            <Text className="text-blue-400 font-semibold">Grant</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
