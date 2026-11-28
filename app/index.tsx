import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Alert,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  CameraView,
  useCameraPermissions,
  CameraType,
  FlashMode as ExpoFlashMode,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue, runOnJS } from "react-native-reanimated";

import { useLocation } from "@/hooks/useLocation";
import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { CameraControls } from "@/components/CameraControls";
import { LocationBadge } from "@/components/LocationBadge";
import { LocationEditor } from "@/components/LocationEditor";
import { PermissionsGate } from "@/components/PermissionsGate";
import { embedGpsExif } from "@/utils/exif";
import { generateId } from "@/utils/formatters";
import { CameraFacing, FlashMode, GeotaggedPhoto } from "@/types";

export default function CameraScreen() {
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);

  // Camera permissions
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  // Location hook
  const {
    location,
    address,
    addressDetails,
    note,
    isLoading: isLocationLoading,
    isManualOverride,
    hasPermission: hasLocationPermission,
    refreshLocation,
    setCustomLocation,
    setNote,
  } = useLocation();

  // Geotag storage
  const { lastPhoto, savePhoto } = useGeotagStorage();

  // Camera settings
  const [facing, setFacing] = useState<CameraFacing>("back");
  const [flash, setFlash] = useState<FlashMode>("off");
  const [showGrid, setShowGrid] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [zoom, setZoom] = useState(0);

  // Camera resolutions (50MP / 12MP detection & switching)
  const [availableResolutions, setAvailableResolutions] = useState<
    { label: string; size: string; mp: number }[]
  >([]);
  const [selectedResolutionIndex, setSelectedResolutionIndex] = useState(0);
  const [selectedPictureSize, setSelectedPictureSize] = useState<string | undefined>(undefined);
  const hasInitializedSizes = useRef(false);
  const zoomAnimRef = useRef<number | null>(null);

  // Smoothly animate zoom when clicking 1x / 2x / 4x presets
  const animateZoomTo = useCallback(
    (targetZoom: number) => {
      if (zoomAnimRef.current) {
        cancelAnimationFrame(zoomAnimRef.current);
      }
      const startZoom = zoom;
      const startTime = Date.now();
      const duration = 180;

      const step = () => {
        const elapsed = Date.now() - startTime;
        const t = Math.min(elapsed / duration, 1);
        // Ease out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        const current = startZoom + (targetZoom - startZoom) * eased;
        setZoom(current);

        if (t < 1) {
          zoomAnimRef.current = requestAnimationFrame(step);
        } else {
          setZoom(targetZoom);
          zoomAnimRef.current = null;
        }
      };

      zoomAnimRef.current = requestAnimationFrame(step);
    },
    [zoom]
  );

  // Pinch-to-zoom on camera viewfinder
  const savedZoom = useSharedValue(0);
  const cameraPinchGesture = Gesture.Pinch()
    .onStart(() => {
      savedZoom.value = zoom;
    })
    .onUpdate((e) => {
      const newZoom = Math.min(
        Math.max(savedZoom.value + (e.scale - 1) * 0.45, 0),
        1
      );
      runOnJS(setZoom)(newZoom);
    });

  // Query device available camera picture sizes once per camera facing
  const handleCameraReady = useCallback(async () => {
    if (!cameraRef.current || hasInitializedSizes.current) return;
    try {
      const sizes = await cameraRef.current.getAvailablePictureSizesAsync();
      if (sizes && sizes.length > 0) {
        hasInitializedSizes.current = true;
        const parsed = sizes
          .map((s) => {
            const [w, h] = s.split("x").map(Number);
            const mp = Math.round(((w * h) / 1000000) * 10) / 10;
            return { size: s, width: w, height: h, mp };
          })
          .filter((item) => !isNaN(item.width) && !isNaN(item.height));

        parsed.sort((a, b) => b.width * b.height - a.width * a.height);

        const resOptions: { label: string; size: string; mp: number }[] = [];

        // 1. Highest available resolution (e.g. 50MP, 48MP, 12MP)
        if (parsed[0]) {
          const topMp = Math.round(parsed[0].mp);
          resOptions.push({
            label: topMp >= 40 ? "50MP" : `${Math.max(1, topMp)}MP`,
            size: parsed[0].size,
            mp: parsed[0].mp,
          });
        }

        // 2. Standard 12MP resolution (if top was >= 20MP)
        const twelveMp = parsed.find(
          (p) => p.mp >= 10 && p.mp <= 16 && p.size !== parsed[0]?.size
        );
        if (twelveMp) {
          resOptions.push({
            label: "12MP",
            size: twelveMp.size,
            mp: twelveMp.mp,
          });
        }

        // 3. Lower / 16:9 HD option if distinct MP
        const lowerOpt = parsed.find(
          (p) => Math.round(p.mp) >= 2 && Math.round(p.mp) < Math.round(parsed[0]?.mp ?? 0) && p.size !== twelveMp?.size
        );
        if (lowerOpt && resOptions.length < 3) {
          resOptions.push({
            label: `${Math.round(lowerOpt.mp)}MP`,
            size: lowerOpt.size,
            mp: lowerOpt.mp,
          });
        }

        setAvailableResolutions(resOptions);

        // Default to HIGHEST available resolution
        if (parsed[0]) {
          setSelectedPictureSize(parsed[0].size);
          setSelectedResolutionIndex(0);
        }
      }
    } catch (err) {
      console.warn("Could not query available picture sizes:", err);
    }
  }, []);

  // Cycle between available resolutions without onCameraReady resetting it
  const handleToggleResolution = useCallback(() => {
    if (availableResolutions.length <= 1) return;
    setSelectedResolutionIndex((prev) => {
      const nextIdx = (prev + 1) % availableResolutions.length;
      setSelectedPictureSize(availableResolutions[nextIdx].size);
      return nextIdx;
    });
  }, [availableResolutions]);

  // Modals & Panels
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);

  // Toggle flash mode
  const handleToggleFlash = useCallback(() => {
    setFlash((prev: FlashMode) => {
      if (prev === "off") return "on";
      if (prev === "on") return "auto";
      return "off";
    });
  }, []);

  // Flip camera facing
  const handleFlipCamera = useCallback(() => {
    hasInitializedSizes.current = false;
    setSelectedPictureSize(undefined);
    setZoom(0);
    setFacing((prev: CameraFacing) => (prev === "back" ? "front" : "back"));
  }, []);

  // Toggle Rule-of-Thirds Grid
  const handleToggleGrid = useCallback(() => {
    setShowGrid((prev: boolean) => !prev);
  }, []);

  // Take photo
  const handleCapture = useCallback(async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);

      // Refresh location right before capture if not manually overridden
      let activeLocation = location;
      if (!isManualOverride) {
        const freshLocation = await refreshLocation();
        if (freshLocation) {
          activeLocation = freshLocation;
        }
      }

      if (!activeLocation) {
        Alert.alert(
          "No GPS Fix",
          "Could not acquire GPS coordinates. Do you want to capture anyway without geotag?",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Capture Anyway",
              onPress: async () => {
                await captureWithoutLocation();
              },
            },
          ]
        );
        setIsCapturing(false);
        return;
      }

      // Take the photo with EXIF enabled and native GPS tags
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
        additionalExif: activeLocation
          ? {
              GPSLatitude: activeLocation.latitude,
              GPSLongitude: activeLocation.longitude,
              GPSAltitude: activeLocation.altitude ?? undefined,
            }
          : undefined,
      });

      if (!photo) {
        throw new Error("Failed to capture photo");
      }

      // Embed GPS EXIF metadata
      try {
        await embedGpsExif(photo.uri, activeLocation);
      } catch (exifErr) {
        console.warn("Could not embed EXIF:", exifErr);
      }

      // Save to local storage
      const newPhoto: GeotaggedPhoto = {
        id: generateId(),
        uri: photo.uri,
        timestamp: Date.now(),
        location: activeLocation,
        address: address ?? undefined,
        addressDetails: addressDetails ?? undefined,
        note: note ? note : undefined,
        width: photo.width,
        height: photo.height,
      };

      await savePhoto(newPhoto);

      // Navigate to preview screen
      router.push({
        pathname: "/preview",
        params: { photoId: newPhoto.id, uri: photo.uri },
      });
    } catch (error) {
      console.error("Capture error:", error);
      Alert.alert("Error", "Failed to capture photo. Please try again.");
    } finally {
      setIsCapturing(false);
    }
  }, [cameraRef, isCapturing, location, isManualOverride, address, note, refreshLocation, savePhoto, router]);

  // Capture without location fallback
  const captureWithoutLocation = async () => {
    if (!cameraRef.current) return;
    const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
    if (photo) {
      router.push({
        pathname: "/preview",
        params: { uri: photo.uri, needsLocation: "true" },
      });
    }
  };

  // Pick an existing photo from the library to add/update geotag
  const handlePickExisting = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.9,
      exif: true,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];

      // If the image already has GPS in EXIF, use that; otherwise fallback to current GPS
      let photoLocation = location;
      if (asset.exif && asset.exif.GPSLatitude && asset.exif.GPSLongitude) {
        photoLocation = {
          latitude: asset.exif.GPSLatitude,
          longitude: asset.exif.GPSLongitude,
          altitude: asset.exif.GPSAltitude ?? null,
        };
      }

      if (photoLocation) {
        try {
          await embedGpsExif(asset.uri, photoLocation);
        } catch {
          // ignore
        }

        const newPhoto: GeotaggedPhoto = {
          id: generateId(),
          uri: asset.uri,
          timestamp: Date.now(),
          location: photoLocation,
          address: address ?? undefined,
          addressDetails: addressDetails ?? undefined,
          note: note ? note : undefined,
          width: asset.width,
          height: asset.height,
        };

        await savePhoto(newPhoto);

        router.push({
          pathname: "/preview",
          params: { photoId: newPhoto.id, uri: asset.uri },
        });
      } else {
        router.push({
          pathname: "/preview",
          params: { uri: asset.uri, needsLocation: "true" },
        });
      }
    }
  }, [location, address, note, savePhoto, router]);

  // Open the last clicked photo directly, or open gallery if none
  const handleOpenLastPhoto = useCallback(() => {
    if (lastPhoto) {
      router.push({
        pathname: "/preview",
        params: { photoId: lastPhoto.id, uri: lastPhoto.uri },
      });
    } else {
      router.push("/gallery");
    }
  }, [lastPhoto, router]);

  // Check permissions
  const hasCamera = cameraPermission?.granted ?? null;
  const hasLoc = hasLocationPermission ?? null;

  if (hasCamera === false || hasLoc === false) {
    return (
      <PermissionsGate
        cameraPermission={hasCamera}
        locationPermission={hasLoc}
        onRequestCamera={requestCameraPermission}
        onRequestLocation={refreshLocation}
      />
    );
  }

  return (
    <GestureDetector gesture={cameraPinchGesture}>
      <View className="flex-1 bg-black">
        {/* Fullscreen camera viewfinder */}
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing as CameraType}
          flash={flash as ExpoFlashMode}
          zoom={zoom}
          pictureSize={selectedPictureSize}
          onCameraReady={handleCameraReady}
        />

      {/* Floating Zoom Indicator Pill */}
      {zoom > 0.01 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 84,
            alignSelf: "center",
            backgroundColor: "rgba(0,0,0,0.65)",
            paddingHorizontal: 12,
            paddingVertical: 4,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.15)",
            zIndex: 40,
          }}
        >
          <Text style={{ color: "#facc15", fontSize: 12, fontWeight: "700" }}>
            {(1 + zoom * 5).toFixed(1)}x
          </Text>
        </View>
      )}

      {/* Optional Rule-of-Thirds Grid */}
      {showGrid && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* Vertical grid lines */}
          <View className="absolute left-1/3 top-0 bottom-0 w-[1px] bg-white/20" />
          <View className="absolute left-2/3 top-0 bottom-0 w-[1px] bg-white/20" />
          {/* Horizontal grid lines */}
          <View className="absolute top-1/3 left-0 right-0 h-[1px] bg-white/20" />
          <View className="absolute top-2/3 left-0 right-0 h-[1px] bg-white/20" />
        </View>
      )}

      {/* Camera UI Overlay */}
      <SafeAreaView className="flex-1 justify-between" edges={["top"]}>
        {/* Top Header Bar: Location Badge & 4 Quick Controls (Flash, Grid, Tag, Gallery) */}
        <View className="px-4 pt-2 z-30">
          <View className="flex-row items-center justify-between">
            {/* Left: Location Badge (Toggles dropdown brief) */}
            <View className="flex-1 mr-2">
              <LocationBadge
                location={location}
                address={address}
                note={note}
                isLoading={isLocationLoading}
                isManualOverride={isManualOverride}
                isOpen={showLocationDropdown}
                onPress={() => setShowLocationDropdown((prev) => !prev)}
              />
            </View>

            {/* Right: Resolution (50MP/12MP), Flash, Grid, Tag, Gallery all in the same row */}
            <View className="flex-row items-center gap-1.5">
              {/* Resolution Switch Pill (50MP / 12MP / MAX) */}
              {availableResolutions.length > 0 && (
                <TouchableOpacity
                  className="px-2.5 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10 active:scale-95"
                  onPress={handleToggleResolution}
                  activeOpacity={0.7}
                >
                  <Text className="text-yellow-400 text-[11px] font-bold">
                    {availableResolutions[selectedResolutionIndex]?.label || "MAX"}
                  </Text>
                </TouchableOpacity>
              )}

              {/* Flash Mode Toggle */}
              <TouchableOpacity
                className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10 active:scale-95"
                onPress={handleToggleFlash}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={
                    flash === "off"
                      ? "flash-off-outline"
                      : flash === "on"
                      ? "flash"
                      : "flash-outline"
                  }
                  size={18}
                  color={
                    flash === "on"
                      ? "#facc15"
                      : flash === "auto"
                      ? "#fbbf24"
                      : "#ffffff"
                  }
                />
              </TouchableOpacity>

              {/* Grid Toggle */}
              <TouchableOpacity
                className={`w-10 h-10 rounded-full ${
                  showGrid ? "bg-blue-600/70" : "bg-black/50"
                } backdrop-blur-md items-center justify-center border border-white/10 active:scale-95`}
                onPress={handleToggleGrid}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="grid-outline"
                  size={18}
                  color={showGrid ? "#ffffff" : "#cbd5e1"}
                />
              </TouchableOpacity>

              {/* Edit Tag / Note Quick Button */}
              <TouchableOpacity
                className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10 active:scale-95"
                onPress={() => setShowLocationEditor(true)}
                activeOpacity={0.7}
              >
                <Ionicons name="pricetag-outline" size={17} color="#cbd5e1" />
              </TouchableOpacity>

              {/* Gallery Shortcut Button */}
              <TouchableOpacity
                className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10 active:scale-95"
                onPress={() => router.push("/gallery")}
                activeOpacity={0.7}
              >
                <Ionicons name="albums-outline" size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Location Dropdown Brief Preview */}
          {showLocationDropdown && (
            <View className="mt-2 p-3.5 bg-zinc-900/95 backdrop-blur-xl rounded-2xl border border-white/15 shadow-2xl">
              <View className="flex-row items-center justify-between pb-2 border-b border-white/10">
                <View className="flex-row items-center">
                  <Ionicons name="location" size={14} color="#ea4335" />
                  <Text className="text-white text-xs font-bold ml-1.5">
                    {addressDetails?.city || (address ? address.split(",")[0] : "GPS Acquired")}
                  </Text>
                  {isManualOverride && (
                    <View className="ml-1.5 px-1.5 py-0.5 bg-amber-500/20 rounded">
                      <Text className="text-amber-300 text-[8px] font-bold">CUSTOM</Text>
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  onPress={() => setShowLocationDropdown(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={16} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              {address ? (
                <Text className="text-gray-300 text-[11px] leading-4 mt-2" numberOfLines={2}>
                  {address}
                </Text>
              ) : null}

              {location && (
                <Text className="text-gray-400 text-[10px] mt-1 font-mono">
                  {location.latitude.toFixed(6)}°, {location.longitude.toFixed(6)}°
                </Text>
              )}

              {note ? (
                <Text className="text-blue-400 text-[10px] font-semibold mt-1">
                  #{note}
                </Text>
              ) : null}

              <View className="flex-row gap-2 mt-3 pt-2 border-t border-white/10">
                <TouchableOpacity
                  className="flex-1 flex-row items-center justify-center bg-blue-600/80 rounded-xl py-2 px-3 active:scale-95"
                  onPress={() => {
                    setShowLocationDropdown(false);
                    setShowLocationEditor(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="pencil" size={12} color="#ffffff" />
                  <Text className="text-white text-xs font-semibold ml-1.5">Edit Geotag</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-row items-center justify-center bg-white/10 rounded-xl py-2 px-3 active:scale-95"
                  onPress={() => {
                    setShowLocationDropdown(false);
                    handlePickExisting();
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="images-outline" size={12} color="#ffffff" />
                  <Text className="text-white text-xs font-semibold ml-1.5">Import</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-row items-center justify-center bg-white/10 rounded-xl py-2 px-3 active:scale-95"
                  onPress={async () => {
                    await refreshLocation();
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="refresh" size={12} color="#ffffff" />
                  <Text className="text-white text-xs font-semibold ml-1.5">Refresh</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Camera Controls: Shutter (Center), Flip (Right), Last Photo (Left), Lens Zoom Pills */}
        <CameraControls
          isCapturing={isCapturing}
          zoom={zoom}
          onSetZoom={animateZoomTo}
          onCapture={handleCapture}
          onFlipCamera={handleFlipCamera}
          onOpenLastPhoto={handleOpenLastPhoto}
          lastPhotoUri={lastPhoto?.uri}
        />
      </SafeAreaView>

      {/* Location & Tag Editor Modal */}
      <Modal
        visible={showLocationEditor}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowLocationEditor(false)}
      >
        <LocationEditor
          currentLocation={location}
          currentAddress={address}
          currentNote={note}
          onSave={(lat, lon, newNote) => {
            setCustomLocation(lat, lon, newNote);
            if (newNote !== undefined) {
              setNote(newNote);
            }
            setShowLocationEditor(false);
          }}
          onUseCurrentLocation={refreshLocation}
          onClose={() => setShowLocationEditor(false)}
        />
      </Modal>
      </View>
    </GestureDetector>
  );
}
