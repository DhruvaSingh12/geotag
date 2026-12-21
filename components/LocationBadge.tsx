import React from "react";
import { ActivityIndicator, TouchableOpacity, View } from "react-native";
import { AppIcon as Ionicons } from "@/components/AppIcon";
import { GeoLocation } from "@/types";

interface LocationBadgeProps {
  location: GeoLocation | null;
  address: string | null;
  isLoading: boolean;
  isManualOverride?: boolean;
  isOpen?: boolean;
  onPress?: () => void;
}

export function LocationBadge({
  location,
  isLoading,
  isManualOverride = false,
  isOpen = false,
  onPress,
}: LocationBadgeProps) {
  const label = location
    ? isManualOverride ? "Open custom photo location" : "Open photo location"
    : isLoading ? "Finding your location" : "Location unavailable";

  return (
    <TouchableOpacity
      className="relative h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55"
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: isOpen }}
    >
      {isLoading && !location ? (
        <ActivityIndicator size="small" color="#d7e4ff" />
      ) : (
        <Ionicons
          name={isManualOverride ? "location-outline" : "location"}
          size={18}
          color={isManualOverride ? "#ffd28a" : "#d7e4ff"}
        />
      )}
      {!!location && <View className="absolute bottom-0 right-0 h-[9px] w-[9px] rounded-full border border-black bg-[#a9c7ff]" />}
    </TouchableOpacity>
  );
}
