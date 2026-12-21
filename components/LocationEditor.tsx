import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon as Ionicons } from "@/components/AppIcon";
import { GeoLocation } from "@/types";
import { forwardGeocode, LocationSuggestion, searchLocationSuggestions } from "@/utils/geocoding";

interface LocationEditorProps {
  currentLocation: GeoLocation | null;
  currentAddress: string | null;
  currentNote?: string | null;
  onSave: (latitude: number, longitude: number, note?: string) => void;
  onUseCurrentLocation: () => void;
  onClose: () => void;
}

export function LocationEditor({
  currentLocation,
  currentAddress,
  currentNote,
  onSave,
  onUseCurrentLocation,
  onClose,
}: LocationEditorProps) {
  const [latitude, setLatitude] = useState(currentLocation?.latitude.toString() ?? "");
  const [longitude, setLongitude] = useState(currentLocation?.longitude.toString() ?? "");
  const [note, setNote] = useState(currentNote ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 3) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    let isCurrent = true;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      const results = await searchLocationSuggestions(query);
      if (isCurrent) {
        setSuggestions(results);
        setIsSearching(false);
      }
    }, 450);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    setLatitude(suggestion.latitude.toString());
    setLongitude(suggestion.longitude.toString());
    setSearchQuery(suggestion.label);
    setSuggestions([]);
    setSearchError(null);
  };

  const handleUseCurrentLocation = async () => {
    setSearchError(null);
    try {
      await onUseCurrentLocation();
    } catch {
      setSearchError("Current location is unavailable. Allow location access or enter coordinates.");
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim() || isSearching) return;
    setIsSearching(true);
    setSearchError(null);
    try {
      const result = await forwardGeocode(searchQuery.trim());
      if (!result) {
        setSearchError("No matching place found. Try a nearby city or landmark.");
        return;
      }
      setLatitude(result.latitude.toString());
      setLongitude(result.longitude.toString());
    } catch {
      setSearchError("Search is unavailable right now. Enter coordinates instead.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSave = () => {
    const lat = Number(latitude.trim());
    const lon = Number(longitude.trim());
    if (!latitude.trim() || !longitude.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      setSearchError("Enter a valid latitude and longitude.");
      return;
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setSearchError("Latitude must be between −90 and 90; longitude between −180 and 180.");
      return;
    }
    onSave(lat, lon, note.trim() || undefined);
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 items-center justify-center bg-black/55 px-4 py-5"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Pressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close location editor" />
      <View className="h-[75%] max-h-[840px] w-full max-w-[540px] overflow-hidden rounded-[28px] border border-white/[0.12] bg-black">
        <SafeAreaView edges={["bottom"]} className="flex-1">
          <View className="flex-row items-start justify-between px-6 pb-2 pt-6">
            <View className="flex-1 pr-5">
              <Text className="mt-2 text-[25px] font-semibold leading-[31px] tracking-[-0.5px] text-white">
                Set Photo Location
              </Text>
            </View>
            <TouchableOpacity
              className="h-10 w-10 items-center justify-center"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
            >
              <Ionicons name="close" size={24} color="#f3f4f6" />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerClassName="px-6 pb-6 pt-4"
          >
            <TouchableOpacity
              className="flex-row items-center py-2"
              onPress={handleUseCurrentLocation}
              activeOpacity={0.75}
            >
              <View className="flex-1">
                <Text className="text-sm font-semibold text-white">Current Location:</Text>
                <Text className="mt-1 text-xs leading-[17px] text-[#969ba5]" numberOfLines={2}>
                  {currentAddress || "Get a fresh GPS fix from this device"}
                </Text>
              </View>
            </TouchableOpacity>

            <View className="mb-3 mt-7">
              <Text className="text-sm font-semibold text-white">Search a city, address, or landmark:</Text>
            </View>
            <View className="min-h-[54px] flex-row items-center rounded-xl bg-[#171719] px-4">
              <Ionicons name="search" size={18} color="#9299a7" />
              <TextInput
                className="ml-3 min-h-[54px] flex-1 py-3 text-sm text-white"
                value={searchQuery}
              onChangeText={(value) => {
                setSearchQuery(value);
                setSearchError(null);
              }}
                placeholder="Search location"
                placeholderTextColor="#777d87"
                returnKeyType="search"
                onSubmitEditing={handleSearch}
                autoCorrect={false}
                accessibilityLabel="Search location"
              />
              <TouchableOpacity
                className="h-10 min-w-[52px] items-center justify-center px-2"
                onPress={handleSearch}
                disabled={!searchQuery.trim() || isSearching}
                accessibilityRole="button"
                accessibilityLabel=""
              >
                {isSearching ? (
                  <ActivityIndicator size="small" color="#d7e4ff" />
                ) : (
                  <Text className={`text-xs font-semibold ${searchQuery.trim() ? "text-[#c8d9ff]" : "text-[#696e77]"}`}>
                    Search
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {suggestions.length > 0 ? (
              <View className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-[#111113]">
                {suggestions.map((suggestion, index) => (
                  <TouchableOpacity
                    key={`${suggestion.latitude},${suggestion.longitude}`}
                    className={`flex-row items-center px-4 py-3 ${index > 0 ? "border-t border-white/10" : ""}`}
                    onPress={() => handleSelectSuggestion(suggestion)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${suggestion.label}`}
                  >
                    <Ionicons name="location-outline" size={17} color="#a9c7ff" />
                    <View className="ml-3 flex-1">
                      <Text className="text-sm font-medium text-white" numberOfLines={1}>
                        {suggestion.label}
                      </Text>
                      <Text className="mt-1 text-xs text-[#9299a7]" numberOfLines={1}>
                        {suggestion.detail}
                      </Text>
                    </View>
                    <Ionicons name="arrow-up-outline" size={16} color="#777d87" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            {searchQuery.trim().length >= 3 && !isSearching && suggestions.length === 0 ? (
              <Text className="mt-2 px-1 text-xs text-[#9299a7]">No matching places found.</Text>
            ) : null}

            <View className="mb-2 mt-7 flex-row items-baseline justify-start">
              <Text className="text-[16px] font-semibold text-white">Coordinates</Text>
            </View>
            <View className="flex-row items-end">
              <View className="flex-1 border-b border-white/20 pb-1">
                <Text className="text-[9px] font-bold tracking-[1.4px] text-[#a9c7ff]">LATITUDE</Text>
                <TextInput
                  className="mt-1 py-2 text-[15px] tabular-nums text-white"
                  value={latitude}
                  onChangeText={setLatitude}
                  keyboardType="numbers-and-punctuation"
                  placeholder="37.421998"
                  placeholderTextColor="#686d76"
                  selectTextOnFocus
                  underlineColorAndroid="transparent"
                  accessibilityLabel="Latitude"
                />
              </View>
              <View className="mx-4 h-10 w-px bg-white/15" />
              <View className="flex-1 border-b border-white/20 pb-1">
                <Text className="text-[9px] font-bold tracking-[1.4px] text-[#a9c7ff]">LONGITUDE</Text>
                <TextInput
                  className="mt-1 py-2 text-[15px] tabular-nums text-white"
                  value={longitude}
                  onChangeText={setLongitude}
                  keyboardType="numbers-and-punctuation"
                  placeholder="−122.084000"
                  placeholderTextColor="#686d76"
                  selectTextOnFocus
                  underlineColorAndroid="transparent"
                  accessibilityLabel="Longitude"
                />
              </View>
            </View>

            <View className="mb-3 mt-7">
              <Text className="text-[16px] font-semibold text-white">Add a note</Text>
            </View>
            <View className="min-h-[54px] flex-row items-center rounded-xl bg-[#171719] px-4">
              <Ionicons name="pricetag-outline" size={17} color="#9299a7" />
              <TextInput
                className="ml-3 min-h-[54px] flex-1 py-3 text-sm text-white"
                value={note}
                onChangeText={setNote}
                placeholder="Add a note"
                placeholderTextColor="#777d87"
                returnKeyType="done"
                maxLength={80}
                accessibilityLabel="Photo note"
              />
              {!!note && (
                <TouchableOpacity onPress={() => setNote("")} accessibilityLabel="Clear note" hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color="#858b97" />
                </TouchableOpacity>
              )}
            </View>

            {searchError ? (
              <Text className="mt-4 text-xs leading-[18px] text-[#ffb4ab]">{searchError}</Text>
            ) : null}

            <TouchableOpacity
              className="mt-8 min-h-[52px] items-center justify-center rounded-xl bg-[#d7e4ff]"
              onPress={handleSave}
              activeOpacity={0.82}
              accessibilityRole="button"
            >
              <Text className="text-sm font-bold text-[#121722]">Apply location</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </View>
    </KeyboardAvoidingView>
  );
}
