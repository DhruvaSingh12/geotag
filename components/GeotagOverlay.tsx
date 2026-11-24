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
        className="flex-row items-center rounded-xl p-2 bg-[#3f3f3f] border-2 border-black"
        style={{ backgroundColor: "#3f3f3f", borderColor: "#000000" }}
      >
        <Ionicons name="location" size={14} color="#ea4335" />
        <View className="ml-1.5 flex-1">
          <View className="flex-row items-center">
            <Text
              className="text-white text-[11px] font-bold"
              numberOfLines={1}
            >
              {titleText}
            </Text>
            {flagUrl && !flagLoadError ? (
              <Image
                source={{ uri: flagUrl }}
                style={{
                  width: 15,
                  height: 10,
                  borderRadius: 2,
                  marginLeft: 4,
                }}
                resizeMode="cover"
                onError={() => setFlagLoadError(true)}
              />
            ) : flagEmoji ? (
              <Text style={{ fontSize: 11, marginLeft: 4 }}>{flagEmoji}</Text>
            ) : null}
          </View>
          <Text className="text-gray-200 text-[9px]" numberOfLines={1}>
            {coordsText}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-row items-stretch w-full" style={{ gap: 8 }}>
      {/* Left Map Thumbnail: Satellite Tile with centered Pin and 'Google' Watermark */}
      <View
        className="overflow-hidden justify-center items-center bg-zinc-800"
        style={{
          width: 86,
          height: 86,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: "#000000",
          backgroundColor: "#27272a",
        }}
      >
        {!tileError ? (
          <Image
            source={{ uri: mapTileUrl }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
            onError={() => setTileError(true)}
          />
        ) : (
          <View className="w-full h-full bg-zinc-800 items-center justify-center">
            <View className="w-8 h-8 rounded-full bg-zinc-700/80 items-center justify-center">
              <Ionicons name="location-outline" size={16} color="#94a3b8" />
            </View>
          </View>
        )}

        {/* Center Google-style red Pin */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="location" size={24} color="#ea4335" />
        </View>

        {/* Bottom-left "Google" watermark */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: 3,
            left: 5,
          }}
        >
          <Text
            style={{
              color: "#ffffff",
              fontWeight: "700",
              fontSize: 10.5,
              letterSpacing: -0.2,
              textShadowColor: "rgba(0, 0, 0, 0.95)",
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 2.5,
            }}
          >
            Google
          </Text>
        </View>
      </View>

      {/* Right Information Card: Dark Gray (#3f3f3f) with 2px Black Border */}
      <View
        className="flex-1 justify-center"
        style={{
          backgroundColor: "#3f3f3f",
          borderRadius: 12,
          borderWidth: 2,
          borderColor: "#000000",
          paddingHorizontal: 12,
          paddingVertical: 8,
          position: "relative",
        }}
      >
        {/* Line 1: Title + Flag */}
        <View className="flex-row items-center">
          <Text
            style={{
              color: "#ffffff",
              fontWeight: "700",
              fontSize: 13,
              lineHeight: 17,
              flexShrink: 1,
            }}
            numberOfLines={1}
          >
            {titleText}
          </Text>
          {flagUrl && !flagLoadError ? (
            <Image
              source={{ uri: flagUrl }}
              style={{
                width: 19,
                height: 13,
                borderRadius: 2,
                marginLeft: 6,
                borderWidth: 0.5,
                borderColor: "rgba(255, 255, 255, 0.25)",
              }}
              resizeMode="cover"
              onError={() => setFlagLoadError(true)}
            />
          ) : flagEmoji ? (
            <Text style={{ fontSize: 13, marginLeft: 6 }}>{flagEmoji}</Text>
          ) : null}
        </View>

        {/* Line 2: Full street/locality address */}
        <Text
          style={{
            color: "#f1f5f9",
            fontSize: 10.5,
            lineHeight: 14,
            marginTop: 2,
          }}
          numberOfLines={2}
        >
          {streetText}
        </Text>

        {/* Line 3: Lat & Long Coordinates */}
        <Text
          style={{
            color: "#ffffff",
            fontSize: 10.5,
            lineHeight: 14,
            marginTop: 2,
            fontFamily: "System",
          }}
          numberOfLines={1}
        >
          {coordsText}
        </Text>

        {/* Line 4: GMT Date & Time */}
        <Text
          style={{
            color: "#ffffff",
            fontSize: 10.5,
            lineHeight: 14,
            marginTop: 2,
            fontFamily: "System",
          }}
          numberOfLines={1}
        >
          {timeText}
        </Text>

        {/* Optional Custom Note / Tag */}
        {note ? (
          <Text
            style={{
              color: "#93c5fd",
              fontSize: 10,
              fontWeight: "600",
              marginTop: 2,
            }}
            numberOfLines={1}
          >
            #{note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
