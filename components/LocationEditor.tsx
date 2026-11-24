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
import { Ionicons } from "@expo/vector-icons";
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

const PRESET_TAGS = ["Site Survey", "Inspection", "Field Work", "Travel", "Client A", "Meeting"];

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
      style={{ flex: 1, backgroundColor: "#121214" }}
    >
      <View style={{ flex: 1, backgroundColor: "#121214" }}>
        {/* Drag handle */}
        <View
          style={{
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: "rgba(255,255,255,0.25)",
            alignSelf: "center",
            marginTop: 10,
            marginBottom: 6,
          }}
        />

        {/* Top Header Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 20,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderBottomColor: "rgba(255,255,255,0.08)",
          }}
        >
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={{ color: "#94a3b8", fontSize: 15, fontWeight: "500" }}>Cancel</Text>
          </TouchableOpacity>

          <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "700" }}>
            Edit Geotag & Note
          </Text>

          <TouchableOpacity
            onPress={handleSave}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={{
              backgroundColor: "#2563eb",
              borderRadius: 16,
              paddingHorizontal: 14,
              paddingVertical: 6,
            }}
          >
            <Text style={{ color: "#ffffff", fontSize: 14, fontWeight: "700" }}>Save</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Note / Tag Section */}
          <View
            style={{
              backgroundColor: "#1c1c20",
              borderRadius: 20,
              padding: 16,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.06)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
              <Ionicons name="pricetag" size={15} color="#60a5fa" />
              <Text
                style={{
                  color: "#cbd5e1",
                  fontSize: 12,
                  fontWeight: "700",
                  marginLeft: 8,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                }}
              >
                Custom Tag or Note
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "rgba(255,255,255,0.06)",
                borderRadius: 14,
                paddingHorizontal: 14,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.1)",
              }}
            >
              <Text style={{ color: "#60a5fa", fontSize: 16, fontWeight: "700", marginRight: 6 }}>
                #
              </Text>
              <TextInput
                style={{
                  flex: 1,
                  color: "#ffffff",
                  fontSize: 14,
                  paddingVertical: 12,
                }}
                placeholder="e.g. Survey, Inspection, Site A"
                placeholderTextColor="#64748b"
                value={note}
                onChangeText={setNote}
                autoCorrect={false}
              />
              {note ? (
                <TouchableOpacity onPress={() => setNote("")}>
                  <Ionicons name="close-circle" size={18} color="#64748b" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Quick preset suggestions */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              {PRESET_TAGS.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  onPress={() => setNote(tag)}
                  style={{
                    backgroundColor:
                      note === tag ? "rgba(37,99,235,0.3)" : "rgba(255,255,255,0.06)",
                    borderRadius: 12,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderWidth: 1,
                    borderColor:
                      note === tag ? "#3b82f6" : "rgba(255,255,255,0.08)",
                  }}
                >
                  <Text
                    style={{
                      color: note === tag ? "#60a5fa" : "#94a3b8",
                      fontSize: 11,
                      fontWeight: "600",
                    }}
                  >
                    #{tag}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Search Location Card */}
          <View
            style={{
              backgroundColor: "#1c1c20",
              borderRadius: 20,
              padding: 16,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.06)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
              <Ionicons name="search" size={15} color="#34d399" />
              <Text
                style={{
                  color: "#cbd5e1",
                  fontSize: 12,
                  fontWeight: "700",
                  marginLeft: 8,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                }}
              >
                Search Place / Address
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "rgba(255,255,255,0.06)",
                borderRadius: 14,
                overflow: "hidden",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.1)",
              }}
            >
              <TextInput
                style={{
                  flex: 1,
                  color: "#ffffff",
                  fontSize: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                }}
                placeholder="Search city, landmark, or street..."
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
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: "#2563eb",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isSearching ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={{ color: "#ffffff", fontSize: 13, fontWeight: "700" }}>Search</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Current Detected Address */}
            {currentAddress ? (
              <View
                style={{
                  marginTop: 12,
                  padding: 12,
                  backgroundColor: "rgba(255,255,255,0.04)",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.06)",
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
                  <Ionicons name="navigate" size={12} color="#34d399" />
                  <Text
                    style={{
                      color: "#94a3b8",
                      fontSize: 11,
                      fontWeight: "600",
                      marginLeft: 6,
                    }}
                  >
                    Current Detected Location:
                  </Text>
                </View>
                <Text
                  style={{
                    color: "#f1f5f9",
                    fontSize: 12,
                    lineHeight: 16,
                  }}
                >
                  {currentAddress}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Coordinates Card */}
          <View
            style={{
              backgroundColor: "#1c1c20",
              borderRadius: 20,
              padding: 16,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.06)",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
              <Ionicons name="location" size={15} color="#ea4335" />
              <Text
                style={{
                  color: "#cbd5e1",
                  fontSize: 12,
                  fontWeight: "700",
                  marginLeft: 8,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                }}
              >
                Exact Coordinates
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#94a3b8", fontSize: 11, marginBottom: 6, fontWeight: "600" }}>
                  Latitude
                </Text>
                <TextInput
                  style={{
                    backgroundColor: "rgba(255,255,255,0.06)",
                    borderRadius: 12,
                    color: "#ffffff",
                    fontSize: 14,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.1)",
                    fontFamily: "System",
                  }}
                  placeholder="e.g. 28.6139"
                  placeholderTextColor="#64748b"
                  value={latitude}
                  onChangeText={setLatitude}
                  keyboardType="numeric"
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={{ color: "#94a3b8", fontSize: 11, marginBottom: 6, fontWeight: "600" }}>
                  Longitude
                </Text>
                <TextInput
                  style={{
                    backgroundColor: "rgba(255,255,255,0.06)",
                    borderRadius: 12,
                    color: "#ffffff",
                    fontSize: 14,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.1)",
                    fontFamily: "System",
                  }}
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
            <View
              style={{
                backgroundColor: "rgba(239,68,68,0.15)",
                borderRadius: 12,
                padding: 12,
                marginBottom: 16,
                borderWidth: 1,
                borderColor: "rgba(239,68,68,0.25)",
              }}
            >
              <Text style={{ color: "#fca5a5", fontSize: 12 }}>{searchError}</Text>
            </View>
          ) : null}

          {/* Sync Live GPS Button */}
          <TouchableOpacity
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(59,130,246,0.12)",
              borderRadius: 16,
              paddingVertical: 14,
              marginBottom: 16,
              borderWidth: 1,
              borderColor: "rgba(59,130,246,0.3)",
            }}
            onPress={() => {
              onUseCurrentLocation();
              onClose();
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="navigate" size={17} color="#60a5fa" />
            <Text style={{ color: "#60a5fa", fontWeight: "700", fontSize: 14, marginLeft: 8 }}>
              Sync to Live Device GPS
            </Text>
          </TouchableOpacity>

          {/* Apply Button */}
          <TouchableOpacity
            style={{
              backgroundColor: "#2563eb",
              borderRadius: 18,
              paddingVertical: 15,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: "#2563eb",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 4,
            }}
            onPress={handleSave}
            activeOpacity={0.8}
          >
            <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 15 }}>
              Apply Geotag
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
