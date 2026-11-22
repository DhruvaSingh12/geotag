import React from "react";
import { View, Text } from "react-native";
import { MapPin, Mountain, Compass, Calendar, Tag } from "lucide-react-native";
import { GeoLocation } from "@/types";
import {
  formatCoordinates,
  formatAltitude,
  formatTimestamp,
  formatAccuracy,
} from "@/utils/formatters";

interface GeotagOverlayProps {
  location: GeoLocation;
  address?: string | null;
  note?: string | null;
  timestamp?: number;
  compact?: boolean;
}

export function GeotagOverlay({
  location,
  address,
  note,
  timestamp = Date.now(),
  compact = false,
}: GeotagOverlayProps) {
  if (compact) {
    return (
      <View className="bg-black/75 backdrop-blur-md rounded-xl p-2.5 border border-white/10">
        <View className="flex-row items-center">
          <MapPin size={13} color="#60a5fa" />
          <Text className="text-white text-[11px] ml-1.5 font-bold">
            {formatCoordinates(location)}
          </Text>
        </View>
        {address ? (
          <Text
            className="text-gray-300 text-[10px] mt-0.5 ml-5"
            numberOfLines={1}
          >
            {address}
          </Text>
        ) : null}
        {note ? (
          <Text
            className="text-blue-300 text-[10px] mt-0.5 ml-5 font-semibold"
            numberOfLines={1}
          >
            #{note}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View className="bg-black/70 backdrop-blur-lg rounded-2xl p-3.5 border border-white/15 shadow-2xl">
      {/* Top row: Coordinates + Pin */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1">
          <View className="w-6 h-6 rounded-full bg-blue-500/20 items-center justify-center mr-2">
            <MapPin size={13} color="#60a5fa" />
          </View>
          <Text className="text-white text-xs font-bold tracking-wide">
            {formatCoordinates(location)}
          </Text>
        </View>

        {location.accuracy != null && (
          <View className="px-2 py-0.5 rounded-full bg-white/10">
            <Text className="text-gray-300 text-[9px] font-medium">
              Acc: {formatAccuracy(location.accuracy)}
            </Text>
          </View>
        )}
      </View>

      {/* Address */}
      {address ? (
        <Text
          className="text-gray-200 text-xs mt-1.5 font-medium leading-4"
          numberOfLines={2}
        >
          {address}
        </Text>
      ) : null}

      {/* Custom Note / Tag */}
      {note ? (
        <View className="flex-row items-center mt-2 px-2.5 py-1 rounded-lg bg-blue-500/15 self-start">
          <Tag size={10} color="#93c5fd" />
          <Text className="text-blue-200 text-[11px] ml-1.5 font-semibold">
            {note}
          </Text>
        </View>
      ) : null}

      {/* Telemetry Row: Altitude, Heading, Date/Time */}
      <View className="flex-row items-center justify-between mt-2.5 pt-2 border-t border-white/10">
        <View className="flex-row items-center gap-3">
          {location.altitude != null && (
            <View className="flex-row items-center">
              <Mountain size={11} color="#94a3b8" />
              <Text className="text-gray-300 text-[10px] ml-1">
                {formatAltitude(location.altitude)}
              </Text>
            </View>
          )}

          {location.heading != null && location.heading >= 0 && (
            <View className="flex-row items-center">
              <Compass size={11} color="#94a3b8" />
              <Text className="text-gray-300 text-[10px] ml-1">
                {Math.round(location.heading)}°
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-center">
          <Calendar size={11} color="#94a3b8" />
          <Text className="text-gray-300 text-[10px] ml-1">
            {formatTimestamp(timestamp)}
          </Text>
        </View>
      </View>
    </View>
  );
}
