import React, { useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Share,
  Alert,
  Modal,
  Linking,
  ActivityIndicator,
  Dimensions,
  FlatList,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as MediaLibrary from "expo-media-library";
import * as LegacyMediaLibrary from "expo-media-library/legacy";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotagOverlay } from "@/components/GeotagOverlay";
import { LocationEditor } from "@/components/LocationEditor";
import { ZoomableImage } from "@/components/ZoomableImage";
import { embedGpsExif } from "@/utils/exif";
import { reverseGeocodeDetails, getStreetMapTileUrl } from "@/utils/geocoding";
import {
  formatGpsCoordinates,
} from "@/utils/formatters";
import { GeoLocation, GeotaggedPhoto } from "@/types";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

function formatDetailsDate(timestamp: number): string {
  const date = new Date(timestamp);
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const dayName = days[date.getDay()];
  const dayNum = date.getDate();
  const monthName = months[date.getMonth()];
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "pm" : "am";
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${dayName}, ${dayNum} ${monthName} ${year} · ${hours}:${minutes} ${ampm}`;
}

function formatFilename(timestamp: number): string {
  const d = new Date(timestamp);
  const yyyy = d.getFullYear();
  const mm = (d.getMonth() + 1).toString().padStart(2, "0");
  const dd = d.getDate().toString().padStart(2, "0");
  const hh = d.getHours().toString().padStart(2, "0");
  const min = d.getMinutes().toString().padStart(2, "0");
  const ss = d.getSeconds().toString().padStart(2, "0");
  return `${yyyy}${mm}${dd}_${hh}${min}${ss}.jpg`;
}

export default function PreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    photoId?: string;
    uri: string;
    needsLocation?: string;
  }>();

  const { photos, updatePhoto, deletePhoto } = useGeotagStorage();

  // Combine storage photos or temporary single photo if not yet in storage
  const displayPhotos = useMemo<GeotaggedPhoto[]>(() => {
    if (photos.length > 0) return photos;
    if (params.uri) {
      return [
        {
          id: params.photoId || "temp",
          uri: params.uri,
          timestamp: Date.now(),
          location: { latitude: 0, longitude: 0 },
        },
      ];
    }
    return [];
  }, [photos, params.photoId, params.uri]);

  // Find initial index
  const initialIndex = useMemo(() => {
    if (!displayPhotos.length) return 0;
    if (params.photoId) {
      const idx = displayPhotos.findIndex((p) => p.id === params.photoId);
      if (idx !== -1) return idx;
    }
    if (params.uri) {
      const idx = displayPhotos.findIndex((p) => p.uri === params.uri);
      if (idx !== -1) return idx;
    }
    return 0;
  }, [displayPhotos, params.photoId, params.uri]);

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [aspectMode, setAspectMode] = useState<"cover" | "contain">("cover");
  const [controlsVisible, setControlsVisible] = useState(true);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [showLocationEditor, setShowLocationEditor] = useState(
    params.needsLocation === "true"
  );
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCurrentPhotoZoomed, setIsCurrentPhotoZoomed] = useState(false);

  const flatListRef = useRef<FlatList<GeotaggedPhoto>>(null);

  // Active photo being viewed
  const currentPhoto = displayPhotos[activeIndex] || displayPhotos[0];
  const isFavorite = currentPhoto ? !!favorites[currentPhoto.id] : false;

  // Photo specs calculation for Samsung Info Sheet
  const photoSpecs = useMemo(() => {
    const w = currentPhoto?.width || 3024;
    const h = currentPhoto?.height || 4032;
    const mp = ((w * h) / 1000000).toFixed(0);
    const estSizeMB = (((w * h * 0.25) / (1024 * 1024)) || 4.2).toFixed(2);
    return {
      resolution: `${w}x${h}`,
      mp: `${mp}MP`,
      size: `${estSizeMB} MB`,
    };
  }, [currentPhoto]);

  // Street map tile URL for Info Sheet
  const streetMapUrl = useMemo(() => {
    if (!currentPhoto?.location) return null;
    return getStreetMapTileUrl(
      currentPhoto.location.latitude,
      currentPhoto.location.longitude,
      15
    );
  }, [currentPhoto]);

  // Toggle favorite
  const handleToggleFavorite = () => {
    if (!currentPhoto) return;
    setFavorites((prev) => ({
      ...prev,
      [currentPhoto.id]: !prev[currentPhoto.id],
    }));
  };

  // Open location in Google Maps
  const handleOpenInMaps = () => {
    if (!currentPhoto?.location) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${currentPhoto.location.latitude},${currentPhoto.location.longitude}`;
    Linking.openURL(url).catch(() => {
      Alert.alert("Error", "Unable to open Google Maps.");
    });
  };

  // Save active photo to device library
  const handleSaveToGallery = async () => {
    if (!currentPhoto) return;
    try {
      setIsSaving(true);

      // Check / request photo library permissions
      let hasPermission = false;
      try {
        const perm = await MediaLibrary.requestPermissionsAsync(false, ["photo"]);
        hasPermission = perm.granted || perm.status === "granted";
      } catch {
        // ignore
      }

      if (!hasPermission) {
        try {
          const legacyPerm = await LegacyMediaLibrary.requestPermissionsAsync();
          hasPermission = legacyPerm.granted || legacyPerm.status === "granted";
        } catch {
          // ignore
        }
      }

      if (!hasPermission) {
        Alert.alert(
          "Permission Denied",
          "Photo library permission is required to save photos."
        );
        return;
      }

      // Re-embed EXIF
      if (currentPhoto.location) {
        try {
          await embedGpsExif(currentPhoto.uri, currentPhoto.location);
        } catch (exifErr) {
          console.warn("Could not re-embed EXIF:", exifErr);
        }
      }

      // Save using Asset.create or legacy fallback
      let saved = false;
      try {
        if (typeof MediaLibrary.Asset?.create === "function") {
          await MediaLibrary.Asset.create(currentPhoto.uri);
          saved = true;
        }
      } catch (assetErr) {
        console.warn("Asset.create fallback:", assetErr);
      }

      if (!saved) {
        try {
          await LegacyMediaLibrary.createAssetAsync(currentPhoto.uri);
          saved = true;
        } catch {
          await LegacyMediaLibrary.saveToLibraryAsync(currentPhoto.uri);
          saved = true;
        }
      }

      Alert.alert("Saved!", "Photo saved to your device gallery.");
    } catch (error) {
      console.error("Save to gallery error:", error);
      Alert.alert("Error", "Failed to save photo to library.");
    } finally {
      setIsSaving(false);
      setShowInfoSheet(false);
      setShowMoreSheet(false);
    }
  };

  // Share active photo
  const handleShare = async () => {
    if (!currentPhoto) return;
    try {
      const mapLink = currentPhoto.location
        ? `\nMap: https://www.google.com/maps/search/?api=1&query=${currentPhoto.location.latitude},${currentPhoto.location.longitude}`
        : "";

      const message = `${currentPhoto.note ? `[${currentPhoto.note}] ` : ""}${
        currentPhoto.address || "Geotagged Photo"
      }${mapLink}`;

      await Share.share({
        url: currentPhoto.uri,
        message,
      });
    } catch {
      // ignore
    }
  };

  // Delete active photo
  const handleDelete = () => {
    if (!currentPhoto) return;
    Alert.alert("Delete Photo", "Move this photo to trash?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (currentPhoto.id) {
            await deletePhoto(currentPhoto.id);
          }
          if (displayPhotos.length <= 1) {
            router.back();
          } else {
            setActiveIndex((prev) => Math.max(0, prev - 1));
          }
        },
      },
    ]);
  };

  // Update location/tag after capture
  const handleUpdateLocation = async (lat: number, lon: number, newNote?: string) => {
    if (!currentPhoto) return;
    const newLocation: GeoLocation = {
      latitude: lat,
      longitude: lon,
      altitude: currentPhoto.location?.altitude ?? null,
      heading: currentPhoto.location?.heading ?? null,
      accuracy: null,
    };

    const details = await reverseGeocodeDetails(lat, lon);
    const newAddress = details ? details.fullAddress : null;

    // Re-embed EXIF
    try {
      await embedGpsExif(currentPhoto.uri, newLocation);
    } catch {
      // ignore
    }

    if (currentPhoto.id) {
      await updatePhoto(currentPhoto.id, {
        location: newLocation,
        address: newAddress ?? undefined,
        addressDetails: details ?? undefined,
        note: newNote !== undefined ? newNote : (currentPhoto.note ?? undefined),
      });
    }

    setShowLocationEditor(false);
  };

  // Handle horizontal scroll end
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const index = Math.round(x / SCREEN_WIDTH);
    if (index >= 0 && index < displayPhotos.length && index !== activeIndex) {
      setActiveIndex(index);
      setIsCurrentPhotoZoomed(false);
    }
  };

  // Render fullscreen slide with pinch-to-zoom, double-tap zoom & pan
  const renderItem = ({ item }: { item: GeotaggedPhoto }) => (
    <View style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT, backgroundColor: "#000" }}>
      <ZoomableImage
        uri={item.uri}
        resizeMode={aspectMode}
        onSingleTap={() => setControlsVisible((prev) => !prev)}
        onZoomChange={setIsCurrentPhotoZoomed}
      />

      {/* Geotag Overlay on the photo (shifted lower towards bottom, hidden while zoomed) */}
      {item.location && !isCurrentPhotoZoomed && (
        <View
          style={{
            position: "absolute",
            bottom: controlsVisible ? 78 : 28,
            left: 16,
            right: 16,
            zIndex: 10,
          }}
          pointerEvents="box-none"
        >
          <GeotagOverlay
            location={item.location}
            address={item.address}
            addressDetails={item.addressDetails}
            note={item.note}
            timestamp={item.timestamp || Date.now()}
          />
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {/* Horizontal Swipe FlatList to explore images (disabled when zoomed in) */}
      <FlatList
        ref={flatListRef}
        data={displayPhotos}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        horizontal
        pagingEnabled
        scrollEnabled={!isCurrentPhotoZoomed}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialIndex}
        onMomentumScrollEnd={onScrollEnd}
        getItemLayout={(_, index) => ({
          length: SCREEN_WIDTH,
          offset: SCREEN_WIDTH * index,
          index,
        })}
      />

      {/* Top Header Bar (Samsung One UI: minimal < and pill) */}
      {controlsVisible && (
        <SafeAreaView
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingTop: 6,
            zIndex: 30,
          }}
          edges={["top"]}
          pointerEvents="box-none"
        >
          {/* Back Button */}
          <TouchableOpacity
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: "rgba(0,0,0,0.45)",
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.15)",
            }}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={24} color="#ffffff" />
          </TouchableOpacity>

          {/* Top Right Actions Pill (Samsung One UI style) */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "rgba(0,0,0,0.45)",
              borderRadius: 24,
              paddingHorizontal: 8,
              paddingVertical: 5,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.15)",
              gap: 12,
            }}
          >
            {/* Quick Save to Gallery */}
            <TouchableOpacity
              onPress={handleSaveToGallery}
              disabled={isSaving}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#60a5fa" />
              ) : (
                <Ionicons name="download-outline" size={20} color="#ffffff" />
              )}
            </TouchableOpacity>

            {/* Toggle Aspect Ratio (Cover vs Contain) */}
            <TouchableOpacity
              onPress={() =>
                setAspectMode((prev) => (prev === "cover" ? "contain" : "cover"))
              }
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={aspectMode === "cover" ? "scan-outline" : "expand-outline"}
                size={20}
                color="#ffffff"
              />
            </TouchableOpacity>

            {/* Open Google Maps */}
            {currentPhoto?.location && (
              <TouchableOpacity
                onPress={handleOpenInMaps}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="map-outline" size={20} color="#ffffff" />
              </TouchableOpacity>
            )}

            {/* More Options */}
            <TouchableOpacity
              onPress={() => setShowMoreSheet(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="ellipsis-vertical" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      )}

      {/* Floating Bottom Navigation Dock (Matching Samsung One UI Viewer) */}
      {controlsVisible && (
        <View
          style={{
            position: "absolute",
            bottom: 22,
            left: 0,
            right: 0,
            alignItems: "center",
            zIndex: 30,
          }}
          pointerEvents="box-none"
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: "rgba(28, 28, 30, 0.92)",
              borderRadius: 36,
              paddingHorizontal: 22,
              paddingVertical: 12,
              width: SCREEN_WIDTH * 0.88,
              maxWidth: 380,
              borderWidth: 1,
              borderColor: "rgba(255, 255, 255, 0.12)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.5,
              shadowRadius: 14,
              elevation: 10,
            }}
          >
            {/* 1. Favorite / Heart */}
            <TouchableOpacity
              onPress={handleToggleFavorite}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons
                name={isFavorite ? "heart" : "heart-outline"}
                size={22}
                color={isFavorite ? "#ef4444" : "#ffffff"}
              />
            </TouchableOpacity>

            {/* 2. Edit Tag & Location (Pencil) */}
            <TouchableOpacity
              onPress={() => setShowLocationEditor(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="pencil-outline" size={22} color="#ffffff" />
            </TouchableOpacity>

            {/* 3. Info Sheet (i) */}
            <TouchableOpacity
              onPress={() => setShowInfoSheet(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="information-circle-outline" size={24} color="#ffffff" />
            </TouchableOpacity>

            {/* 4. Share */}
            <TouchableOpacity
              onPress={handleShare}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="share-social-outline" size={22} color="#ffffff" />
            </TouchableOpacity>

            {/* 5. Delete (Trash) */}
            <TouchableOpacity
              onPress={handleDelete}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="trash-outline" size={22} color="#ef4444" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Location & Tag Editor Modal */}
      <Modal
        visible={showLocationEditor}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowLocationEditor(false)}
      >
        <LocationEditor
          currentLocation={currentPhoto?.location ?? null}
          currentAddress={currentPhoto?.address ?? null}
          currentNote={currentPhoto?.note ?? null}
          onSave={handleUpdateLocation}
          onUseCurrentLocation={async () => {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });
            await handleUpdateLocation(loc.coords.latitude, loc.coords.longitude, currentPhoto?.note ?? undefined);
          }}
          onClose={() => setShowLocationEditor(false)}
        />
      </Modal>

      {/* Samsung One UI Photo Info Sheet Modal */}
      <Modal
        visible={showInfoSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInfoSheet(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }}>
          {/* Top backdrop showing preview image, tap to dismiss */}
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setShowInfoSheet(false)}
          />

          {/* Bottom Info Sheet (Pure black #000 matching Samsung One UI) */}
          <View
            style={{
              backgroundColor: "#000000",
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              paddingHorizontal: 22,
              paddingTop: 10,
              paddingBottom: 32,
              borderTopWidth: 1,
              borderColor: "rgba(255,255,255,0.08)",
            }}
          >
            {/* Grab handle bar */}
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: "rgba(255,255,255,0.25)",
                alignSelf: "center",
                marginBottom: 16,
              }}
            />

            {/* Line 1: Date & Time on left, 'Edit' in blue on right */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 4,
              }}
            >
              <Text style={{ color: "#ffffff", fontSize: 16, fontWeight: "700" }}>
                {formatDetailsDate(currentPhoto?.timestamp || Date.now())}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setShowInfoSheet(false);
                  setShowLocationEditor(true);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={{ color: "#3b82f6", fontSize: 15, fontWeight: "600" }}>
                  Edit
                </Text>
              </TouchableOpacity>
            </View>

            {/* Line 2: Filename */}
            <Text style={{ color: "#9ca3af", fontSize: 13, marginBottom: 2 }}>
              {formatFilename(currentPhoto?.timestamp || Date.now())}
            </Text>

            {/* Line 3: Storage directory */}
            <Text style={{ color: "#6b7280", fontSize: 12, marginBottom: 18 }}>
              /Internal storage/DCIM/GeoTag
            </Text>

            {/* Section 2: Camera & Tech Specs */}
            <Text style={{ color: "#ffffff", fontSize: 14, fontWeight: "700", marginBottom: 3 }}>
              GeoTag Camera
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 12.5, marginBottom: 3 }}>
              {photoSpecs.size}    {photoSpecs.resolution}    {photoSpecs.mp}
            </Text>
            <Text style={{ color: "#6b7280", fontSize: 12, marginBottom: 18 }}>
              ISO 100    26mm    0.0ev    F1.8    1/30 s    Flash auto
            </Text>

            {/* Section 3: Map Card with Pin Thumbnail & Address Bar */}
            {currentPhoto?.location && (
              <TouchableOpacity
                style={{
                  backgroundColor: "#1c1c1e",
                  borderRadius: 16,
                  overflow: "hidden",
                  marginBottom: 16,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.08)",
                }}
                onPress={handleOpenInMaps}
                activeOpacity={0.8}
              >
                {/* Map Preview Area */}
                <View style={{ height: 120, width: "100%", backgroundColor: "#27272a", position: "relative" }}>
                  {streetMapUrl && (
                    <Image
                      source={{ uri: streetMapUrl }}
                      style={{ width: "100%", height: "100%" }}
                      resizeMode="cover"
                    />
                  )}

                  {/* Centered Speech Bubble Callout Marker with Photo Thumbnail */}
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
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 8,
                        backgroundColor: "#ffffff",
                        padding: 2,
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 3 },
                        shadowOpacity: 0.4,
                        shadowRadius: 5,
                        elevation: 6,
                      }}
                    >
                      <Image
                        source={{ uri: currentPhoto.uri }}
                        style={{ width: "100%", height: "100%", borderRadius: 6 }}
                        resizeMode="cover"
                      />
                    </View>
                    {/* Little triangle arrow pointing down */}
                    <View
                      style={{
                        width: 0,
                        height: 0,
                        backgroundColor: "transparent",
                        borderStyle: "solid",
                        borderLeftWidth: 5,
                        borderRightWidth: 5,
                        borderBottomWidth: 0,
                        borderTopWidth: 6,
                        borderLeftColor: "transparent",
                        borderRightColor: "transparent",
                        borderTopColor: "#ffffff",
                        alignSelf: "center",
                      }}
                    />
                  </View>

                  {/* Google watermark */}
                  <View style={{ position: "absolute", bottom: 6, left: 8 }}>
                    <Text
                      style={{
                        color: "#ffffff",
                        fontWeight: "700",
                        fontSize: 11,
                        textShadowColor: "rgba(0,0,0,0.8)",
                        textShadowOffset: { width: 0, height: 1 },
                        textShadowRadius: 3,
                      }}
                    >
                      Google
                    </Text>
                  </View>
                </View>

                {/* Dark Address Bar below Map */}
                <View
                  style={{
                    backgroundColor: "#161618",
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderTopWidth: 1,
                    borderColor: "rgba(255,255,255,0.06)",
                  }}
                >
                  <Text
                    style={{
                      color: "#f1f5f9",
                      fontSize: 12,
                      lineHeight: 16,
                      fontWeight: "400",
                    }}
                    numberOfLines={2}
                  >
                    {currentPhoto.address || formatGpsCoordinates(currentPhoto.location)}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            {/* Section 4: Tags & Save Action */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: currentPhoto?.note ? "rgba(37,99,235,0.2)" : "#1c1c1e",
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderWidth: 1,
                  borderColor: currentPhoto?.note ? "#3b82f6" : "rgba(255,255,255,0.1)",
                }}
                onPress={() => {
                  setShowInfoSheet(false);
                  setShowLocationEditor(true);
                }}
              >
                <Text
                  style={{
                    color: currentPhoto?.note ? "#60a5fa" : "#9ca3af",
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {currentPhoto?.note ? `#${currentPhoto.note}` : "# Add tag"}
                </Text>
              </TouchableOpacity>

              {/* Quick Save to Gallery Button */}
              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#2563eb",
                  borderRadius: 20,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                }}
                onPress={handleSaveToGallery}
                disabled={isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 6 }} />
                ) : (
                  <Ionicons name="download-outline" size={15} color="#ffffff" style={{ marginRight: 6 }} />
                )}
                <Text style={{ color: "#ffffff", fontSize: 13, fontWeight: "700" }}>
                  Save
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* More Options Sheet Modal */}
      <Modal
        visible={showMoreSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMoreSheet(false)}
      >
        <TouchableOpacity
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" }}
          activeOpacity={1}
          onPress={() => setShowMoreSheet(false)}
        >
          <View
            style={{
              backgroundColor: "#202024",
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 24,
              borderTopWidth: 1,
              borderColor: "rgba(255,255,255,0.1)",
            }}
          >
            <View
              style={{
                width: 38,
                height: 4,
                borderRadius: 2,
                backgroundColor: "rgba(255,255,255,0.3)",
                alignSelf: "center",
                marginBottom: 18,
              }}
            />
            <Text style={{ color: "#ffffff", fontSize: 18, fontWeight: "700", marginBottom: 16 }}>
              Options
            </Text>

            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}
              onPress={handleSaveToGallery}
            >
              <Ionicons name="download-outline" size={20} color="#60a5fa" />
              <Text style={{ color: "#ffffff", fontSize: 15, marginLeft: 14, fontWeight: "600" }}>
                Save to Device Gallery
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}
              onPress={() => {
                setShowMoreSheet(false);
                router.push("/gallery");
              }}
            >
              <Ionicons name="albums-outline" size={20} color="#34d399" />
              <Text style={{ color: "#ffffff", fontSize: 15, marginLeft: 14, fontWeight: "600" }}>
                View All Albums
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}
              onPress={() => {
                setShowMoreSheet(false);
                setShowLocationEditor(true);
              }}
            >
              <Ionicons name="pencil-outline" size={20} color="#f59e0b" />
              <Text style={{ color: "#ffffff", fontSize: 15, marginLeft: 14, fontWeight: "600" }}>
                Edit Geotag & Note
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
