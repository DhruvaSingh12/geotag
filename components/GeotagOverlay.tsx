import React, { useState, useEffect } from "react";
import { View, Text, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GeoLocation, AddressDetails } from "@/types";
import {
  formatGpsCoordinates,
  formatGmtTimestamp,
  formatCoordinates,
} from "@/utils/formatters";
import {
  getSatelliteTileUrl,
  reverseGeocodeDetails,
  getCountryFlag,
  getCountryFlagUrl,
} from "@/utils/geocoding";

interface GeotagOverlayProps {
  location: GeoLocation;
  address?: string | null;
  addressDetails?: AddressDetails | null;
  note?: string | null;
  timestamp?: number;
  compact?: boolean;
}

export function GeotagOverlay({
  location,
  address,
  addressDetails: propDetails,
  note,
  timestamp = Date.now(),
  compact = false,
}: GeotagOverlayProps) {
  const [details, setDetails] = useState<AddressDetails | null>(
    propDetails ?? null
  );
  const [tileError, setTileError] = useState(false);
  const [flagLoadError, setFlagLoadError] = useState(false);

  // Sync prop changes or fetch structured address details if not provided
  useEffect(() => {
    if (propDetails) {
      setDetails(propDetails);
      return;
    }

    let isMounted = true;
    reverseGeocodeDetails(location.latitude, location.longitude)
      .then((res) => {
        if (isMounted && res) {
          setDetails(res);
        }
      })
      .catch(() => {
        // ignore geocode error
      });

    return () => {
      isMounted = false;
    };
  }, [location.latitude, location.longitude, propDetails]);

  // Satellite tile URL for the current coordinate
  const mapTileUrl = getSatelliteTileUrl(
    location.latitude,
    location.longitude,
    16
  );

  // Line 1: Title without emoji + High-res country flag
  const rawTitle =
    details?.titleWithoutFlag ||
    details?.title ||
    (address ? address.split(",").slice(-3).join(",").trim() : null) ||
    "Geotag Location";

  // Clean trailing regional flag emoji from title text so flag image doesn't duplicate
  const titleText = rawTitle.replace(/[\uD83C][\uDDE6-\uDDFF]{2}\s*$/, "").trim();

  // Flag image URL
  const flagUrl =
    details?.flagUrl ||
    (details?.countryCode ? getCountryFlagUrl(details.countryCode) : null);
  const flagEmoji =
    details?.flag ||
    (details?.countryCode ? getCountryFlag(details.countryCode) : null);

  // Line 2: Full street address
  const streetText =
    details?.streetAddress ||
    details?.fullAddress ||
    address ||
    formatCoordinates(location);

  // Line 3: Lat XX.XXXXXX°  Long YY.YYYYYY°
  const coordsText = formatGpsCoordinates(location);

  // Line 4: DD/MM/YYYY hh:mm AM/PM GMT ±HH:MM
  const timeText = formatGmtTimestamp(timestamp);

  if (compact) {
    return (
      <View
        className="flex-row items-center rounded-[14px] border border-white/[0.12] bg-[#181a1e]/95 p-2"
      >
        <Ionicons name="location" size={14} color="#ffffff" />
        <View className="ml-1.5 flex-1">
          <View className="flex-row items-center">
            <Text
              className="text-[11px] font-bold text-white"
              numberOfLines={1}
            >
              {titleText}
            </Text>
            {flagUrl && !flagLoadError ? (
              <Image
                source={{ uri: flagUrl }}
                className="ml-1 h-[10px] w-[15px] rounded-[2px]"
                resizeMode="cover"
                onError={() => setFlagLoadError(true)}
              />
            ) : flagEmoji ? (
              <Text className="ml-1 text-[11px]">{flagEmoji}</Text>
            ) : null}
          </View>
          <Text className="text-[9px] text-gray-200" numberOfLines={1}>
            {coordsText}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="w-full flex-row items-stretch gap-2 rounded-[18px] border border-white/20 bg-black/60 p-2">
      {/* Satellite map tile */}
      <View
        className="h-[86px] w-[86px] items-center justify-center overflow-hidden rounded-xl border border-white/[0.14] bg-[#27272a]"
      >
        {!tileError ? (
          <Image
            source={{ uri: mapTileUrl }}
            className="h-full w-full"
            resizeMode="cover"
            onError={() => setTileError(true)}
          />
        ) : (
          <View className="w-full h-full items-center justify-center bg-zinc-800">
            <View className="w-8 h-8 rounded-full items-center justify-center bg-zinc-700/80">
              <Ionicons name="location-outline" size={16} color="#ffffff" />
            </View>
          </View>
        )}

        {/* Location pin */}
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center"
        >
          <Ionicons name="location" size={24} color="#ffffff" />
        </View>
      </View>

      {/* Location details */}
      <View className="relative flex-1 justify-center px-2 py-1">
        {/* Line 1: Title + Flag */}
        <View className="flex-row items-center">
          <Text
            className="shrink text-[13px] font-bold leading-[17px] text-white"
            numberOfLines={1}
          >
            {titleText}
          </Text>
          {flagUrl && !flagLoadError ? (
            <Image
              source={{ uri: flagUrl }}
              className="ml-1.5 h-[13px] w-[19px] rounded-[2px] border-[0.5px] border-white/25"
              resizeMode="cover"
              onError={() => setFlagLoadError(true)}
            />
          ) : flagEmoji ? (
            <Text className="ml-1.5 text-[13px]">{flagEmoji}</Text>
          ) : null}
        </View>

        {/* Line 2: Full street/locality address */}
        <Text
          className="mt-0.5 text-[10.5px] leading-[14px] text-[#f1f5f9]"
          numberOfLines={2}
        >
          {streetText}
        </Text>

        {/* Line 3: Lat & Long Coordinates */}
        <Text
          className="mt-0.5 text-[10.5px] leading-[14px] text-white"
          numberOfLines={1}
        >
          {coordsText}
        </Text>

        {/* Line 4: GMT Date & Time */}
        <Text
          className="mt-0.5 text-[10.5px] leading-[14px] text-white"
          numberOfLines={1}
        >
          {timeText}
        </Text>

        {/* Optional Custom Note / Tag */}
        {note ? (
          <Text
            className="mt-0.5 text-[10px] font-semibold text-[#93c5fd]"
            numberOfLines={1}
          >
            #{note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
