import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GeoLocation } from "@/types";

interface LocationBadgeProps {
  location: GeoLocation | null;
  address: string | null;
  note?: string;
  isLoading: boolean;
  isManualOverride?: boolean;
  isOpen?: boolean;
  onPress?: () => void;
}

export function LocationBadge({
  location,
  address,
  note,
  isLoading,
  isManualOverride = false,
  isOpen = false,
  onPress,
}: LocationBadgeProps) {
  return (
    <TouchableOpacity
      className="flex-row items-center bg-black/60 backdrop-blur-md rounded-full px-3 py-1.5 border border-white/15 active:scale-95"
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View className="mr-1.5">
        {isLoading ? (
          <ActivityIndicator size="small" color="#60a5fa" />
        ) : (
          <Ionicons
            name="location"
            size={13}
            color={isManualOverride ? "#fbbf24" : "#ea4335"}
          />
        )}
      </View>

      <View className="flex-1 mr-1">
        {location ? (
          <View className="flex-row items-center">
            <Text
              className="text-white text-xs font-semibold"
              numberOfLines={1}
            >
              {address ? address.split(",")[0] : "Acquired GPS"}
            </Text>
            {note ? (
              <Text className="text-blue-300 text-[10px] font-medium ml-1" numberOfLines={1}>
                #{note}
              </Text>
            ) : null}
            {isManualOverride && (
              <View className="ml-1 px-1 py-0.2 bg-amber-500/20 rounded">
                <Text className="text-amber-300 text-[8px] font-bold">
                  CUSTOM
                </Text>
              </View>
            )}
          </View>
        ) : (
          <Text className="text-gray-300 text-xs font-medium" numberOfLines={1}>
            {isLoading ? "Locating..." : "Tap for GPS"}
          </Text>
        )}
      </View>

      <Ionicons
        name={isOpen ? "chevron-up" : "chevron-down"}
        size={12}
        color="#cbd5e1"
        style={{ marginLeft: 2 }}
      />
    </TouchableOpacity>
  );
}
