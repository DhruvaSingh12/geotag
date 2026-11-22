import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import {
  Search,
  Navigation,
  X,
  Check,
  Tag,
  MapPin,
} from "lucide-react-native";
import { GeoLocation } from "@/types";
import { forwardGeocode } from "@/utils/geocoding";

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
  const [latitude, setLatitude] = useState(
    currentLocation?.latitude.toString() ?? ""
  );
  const [longitude, setLongitude] = useState(
    currentLocation?.longitude.toString() ?? ""
  );
  const [note, setNote] = useState(currentNote ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setSearchError(null);

    const result = await forwardGeocode(searchQuery.trim());

    if (result) {
      setLatitude(result.latitude.toString());
      setLongitude(result.longitude.toString());
    } else {
      setSearchError("Location not found. Try entering a different city or address.");
    }

    setIsSearching(false);
  };

  const handleSave = () => {
    const lat = parseFloat(latitude);
    const lon = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lon)) {
      setSearchError("Please enter valid latitude and longitude numbers.");
      return;
    }

    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setSearchError("Latitude must be -90 to 90, Longitude must be -180 to 180.");
      return;
    }

    onSave(lat, lon, note.trim() || undefined);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-black"
    >
      <View className="flex-1 bg-zinc-950">
        {/* Top Header */}
        <View className="flex-row items-center justify-between px-5 pt-12 pb-4 border-b border-white/10">
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-9 h-9 rounded-full bg-white/10 items-center justify-center"
          >
            <X size={20} color="#cbd5e1" />
          </TouchableOpacity>
          <Text className="text-white text-base font-bold">
            Edit Tag & Location
          </Text>
          <TouchableOpacity
            onPress={handleSave}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="w-9 h-9 rounded-full bg-blue-600 items-center justify-center"
          >
            <Check size={20} color="#ffffff" />
          </TouchableOpacity>
        </View>

        <ScrollView
          className="flex-1 px-5 pt-4"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          {/* Custom Note / Title / Project Field */}
          <View className="mb-5">
            <View className="flex-row items-center mb-1.5">
              <Tag size={13} color="#60a5fa" />
              <Text className="text-gray-300 text-xs font-semibold ml-1.5 uppercase tracking-wider">
                Note / Tag / Project
              </Text>
            </View>
            <TextInput
              className="bg-white/10 rounded-xl text-white text-sm px-4 py-3 border border-white/10"
              placeholder="e.g. Site Inspection, Survey #12, Client A"
              placeholderTextColor="#64748b"
              value={note}
              onChangeText={setNote}
              autoCorrect={false}
            />
          </View>

          {/* Current detected address display */}
          {currentAddress ? (
            <View className="bg-white/5 rounded-xl p-3.5 mb-5 border border-white/5">
              <View className="flex-row items-center mb-1">
                <MapPin size={12} color="#94a3b8" />
                <Text className="text-gray-400 text-[11px] font-medium ml-1">
                  Current Detected Address:
                </Text>
              </View>
              <Text className="text-gray-200 text-xs leading-4">
                {currentAddress}
              </Text>
            </View>
          ) : null}

          {/* Search place / address */}
          <View className="mb-5">
            <View className="flex-row items-center mb-1.5">
              <Search size={13} color="#60a5fa" />
              <Text className="text-gray-300 text-xs font-semibold ml-1.5 uppercase tracking-wider">
                Search Place or Address
              </Text>
            </View>
            <View className="flex-row items-center bg-white/10 rounded-xl overflow-hidden border border-white/10">
              <TextInput
                className="flex-1 text-white text-sm px-4 py-3"
                placeholder="Enter city, landmark, or street..."
                placeholderTextColor="#64748b"
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearch}
                returnKeyType="search"
                autoCorrect={false}
              />
              <TouchableOpacity
                onPress={handleSearch}
                disabled={isSearching}
                className="px-4 py-3 bg-blue-600/30"
              >
                {isSearching ? (
                  <ActivityIndicator size="small" color="#60a5fa" />
                ) : (
                  <Text className="text-blue-400 text-xs font-bold">Search</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Manual Latitude & Longitude inputs */}
          <View className="mb-5">
            <Text className="text-gray-300 text-xs font-semibold mb-1.5 uppercase tracking-wider">
              Exact Coordinates
            </Text>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-gray-400 text-[10px] mb-1">Latitude</Text>
                <TextInput
                  className="bg-white/10 rounded-xl text-white text-sm px-3.5 py-3 border border-white/10"
                  placeholder="e.g. 28.6139"
                  placeholderTextColor="#64748b"
                  value={latitude}
                  onChangeText={setLatitude}
                  keyboardType="numeric"
                />
              </View>
              <View className="flex-1">
                <Text className="text-gray-400 text-[10px] mb-1">Longitude</Text>
                <TextInput
                  className="bg-white/10 rounded-xl text-white text-sm px-3.5 py-3 border border-white/10"
                  placeholder="e.g. 77.2090"
                  placeholderTextColor="#64748b"
                  value={longitude}
                  onChangeText={setLongitude}
                  keyboardType="numeric"
                />
              </View>
            </View>
          </View>

          {/* Search error feedback */}
          {searchError ? (
            <View className="bg-red-500/15 rounded-xl p-3 mb-5 border border-red-500/20">
              <Text className="text-red-300 text-xs">{searchError}</Text>
            </View>
          ) : null}

          {/* Quick button: Re-sync to live GPS */}
          <TouchableOpacity
            className="flex-row items-center justify-center bg-white/10 rounded-xl py-3.5 mb-4 border border-white/10 active:opacity-80"
            onPress={() => {
              onUseCurrentLocation();
              onClose();
            }}
            activeOpacity={0.7}
          >
            <Navigation size={16} color="#60a5fa" />
            <Text className="text-blue-400 font-semibold text-sm ml-2">
              Sync Live GPS Location
            </Text>
          </TouchableOpacity>

          {/* Save button */}
          <TouchableOpacity
            className="bg-blue-600 rounded-xl py-4 items-center justify-center shadow-lg active:opacity-90"
            onPress={handleSave}
            activeOpacity={0.8}
          >
            <Text className="text-white font-bold text-sm tracking-wide">
              Apply Geotag
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
