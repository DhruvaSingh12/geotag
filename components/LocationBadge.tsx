import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { MapPin, RefreshCw, Tag } from "lucide-react-native";
import { GeoLocation } from "@/types";
import { formatDecimal, formatAccuracy } from "@/utils/formatters";

interface LocationBadgeProps {
  location: GeoLocation | null;
  address: string | null;
  note?: string;
  isLoading: boolean;
  isManualOverride?: boolean;
  onPress?: () => void;
  onRefresh?: () => void;
}

export function LocationBadge({
  location,
  address,
  note,
  isLoading,
  isManualOverride = false,
  onPress,
  onRefresh,
}: LocationBadgeProps) {
  return (
    <TouchableOpacity
      className="flex-row items-center bg-black/60 backdrop-blur-md rounded-2xl px-3.5 py-2 max-w-[85%] border border-white/10"
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View className="mr-2.5">
        {isLoading ? (
          <ActivityIndicator size="small" color="#60a5fa" />
        ) : (
          <MapPin
            size={16}
            color={isManualOverride ? "#fbbf24" : "#60a5fa"}
          />
        )}
      </View>

      <View className="flex-1 mr-2">
        {location ? (
          <>
            <View className="flex-row items-center">
              <Text
                className="text-white text-xs font-semibold"
                numberOfLines={1}
              >
                {address || "Locating..."}
              </Text>
              {isManualOverride && (
                <View className="ml-1.5 px-1.5 py-0.2 bg-amber-500/20 rounded">
                  <Text className="text-amber-300 text-[9px] font-bold">
                    CUSTOM
                  </Text>
                </View>
              )}
            </View>

            <Text className="text-gray-400 text-[10px] mt-0.5">
              {formatDecimal(location)}
              {location.accuracy ? ` ${formatAccuracy(location.accuracy)}` : ""}
            </Text>

            {note ? (
              <View className="flex-row items-center mt-0.5">
                <Tag size={9} color="#93c5fd" />
                <Text
                  className="text-blue-300 text-[10px] ml-1 font-medium"
                  numberOfLines={1}
                >
                  {note}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <Text className="text-gray-300 text-xs">
            {isLoading ? "Acquiring GPS fix..." : "Tap to set location"}
          </Text>
        )}
      </View>

      {onRefresh && (
        <TouchableOpacity
          onPress={onRefresh}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          className="p-1 rounded-full bg-white/10"
        >
          <RefreshCw size={12} color="#cbd5e1" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}
