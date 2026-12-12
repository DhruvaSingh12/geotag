import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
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
  LensInfo,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSharedValue, runOnJS } from "react-native-reanimated";
import { cssInterop } from "nativewind";

import { useLocation } from "@/hooks/useLocation";
import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { CameraControls } from "@/components/CameraControls";
import { LocationBadge } from "@/components/LocationBadge";
import { LocationEditor } from "@/components/LocationEditor";
import { PermissionsGate } from "@/components/PermissionsGate";
import { embedGpsExif, getExifTimestamp } from "@/utils/exif";
import { deleteManagedPhoto, ensurePhotoInAppStorage } from "@/utils/photoFiles";
import { reverseGeocodeDetails } from "@/utils/geocoding";
import { generateId } from "@/utils/formatters";
import { CameraFacing, FlashMode, GeotaggedPhoto } from "@/types";

cssInterop(CameraView, { className: "style" });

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
    requestLocationPermission,
    refreshLocation,
    setCustomLocation,
    setNote,
  } = useLocation();

  // Geotag storage
  const { lastPhoto, savePhoto } = useGeotagStorage();

  // Camera settings
  const [facing, setFacing] = useState<CameraFacing>("back");
  const [availableLenses, setAvailableLenses] = useState<LensInfo[]>([]);
  const [selectedLens, setSelectedLens] = useState<string | undefined>();
  const [flash, setFlash] = useState<FlashMode>("off");
  const [showGrid, setShowGrid] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [zoom, setZoom] = useState(0);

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

  // Expo exposes selectable physical lenses only on supported platforms.
  const handleCameraReady = useCallback(async () => {
    if (!cameraRef.current) return;
    try {
      const lenses = await cameraRef.current.getAvailableLensesAsync();
      setAvailableLenses(lenses);
    } catch {
      // Physical lens selection is unavailable on this camera/device.
      setAvailableLenses([]);
    }
  }, []);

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
    setSelectedLens(undefined);
    setAvailableLenses([]);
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

      const timestamp = Date.now();
      const managedUri = await ensurePhotoInAppStorage(photo.uri);

      // Embed GPS EXIF metadata
      const exifResult = await embedGpsExif(managedUri, activeLocation, timestamp);

      // Save to local storage
      const newPhoto: GeotaggedPhoto = {
        id: generateId(),
        uri: managedUri,
        timestamp,
        location: activeLocation,
        address: address ?? undefined,
        addressDetails: addressDetails ?? undefined,
        note: note ? note : undefined,
        width: photo.width,
        height: photo.height,
        exifStatus: exifResult.status,
      };

      try {
        await savePhoto(newPhoto);
      } catch (error) {
        await deleteManagedPhoto(managedUri).catch(() => undefined);
        throw error;
      }

      // Navigate to preview screen
      router.push({
        pathname: "/preview",
        params: { photoId: newPhoto.id, uri: managedUri },
      });
      if (exifResult.status !== "embedded") {
        Alert.alert(
          "Photo saved",
          exifResult.status === "unsupported"
            ? "The photo is saved in GeoTag, but its image format does not support GPS EXIF metadata."
            : "The photo is saved in GeoTag, but GPS metadata could not be written to the image."
        );
      }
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
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      if (photo) {
        const managedUri = await ensurePhotoInAppStorage(photo.uri);
        router.push({
          pathname: "/preview",
          params: { uri: managedUri, needsLocation: "true", timestamp: Date.now().toString() },
        });
      }
    } catch (error) {
      console.error("Ungeotagged capture error:", error);
      Alert.alert("Error", "The photo could not be saved. Please try again.");
    }
  };

  // Pick an existing photo from the library to add/update geotag
  const handlePickExisting = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.9,
        exif: true,
      });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      const managedUri = await ensurePhotoInAppStorage(asset.uri, asset.mimeType);
      const timestamp = getExifTimestamp(asset.exif) ?? Date.now();

      // If the image already has GPS in EXIF, use that; otherwise fallback to current GPS
      let photoLocation = location;
      let photoAddress = address;
      let photoAddressDetails = addressDetails;
      if (asset.exif && asset.exif.GPSLatitude && asset.exif.GPSLongitude) {
        photoLocation = {
          latitude: asset.exif.GPSLatitude,
          longitude: asset.exif.GPSLongitude,
          altitude: asset.exif.GPSAltitude ?? null,
        };
        const importedDetails = await reverseGeocodeDetails(
          photoLocation.latitude,
          photoLocation.longitude
        );
        photoAddress = importedDetails?.fullAddress ?? null;
        photoAddressDetails = importedDetails;
      }

      if (photoLocation) {
        const exifResult = await embedGpsExif(managedUri, photoLocation, timestamp);

        const newPhoto: GeotaggedPhoto = {
          id: generateId(),
          uri: managedUri,
          timestamp,
          location: photoLocation,
          address: photoAddress ?? undefined,
          addressDetails: photoAddressDetails ?? undefined,
          note: note ? note : undefined,
          width: asset.width,
          height: asset.height,
          exifStatus: exifResult.status,
        };

        try {
          await savePhoto(newPhoto);
        } catch (error) {
          await deleteManagedPhoto(managedUri).catch(() => undefined);
          throw error;
        }

        router.push({
          pathname: "/preview",
          params: { photoId: newPhoto.id, uri: managedUri },
        });
        if (exifResult.status !== "embedded") {
          Alert.alert(
            "Photo imported",
            exifResult.status === "unsupported"
              ? "The location is saved in GeoTag, but this image format does not support GPS EXIF metadata."
              : "The location is saved in GeoTag, but GPS metadata could not be written to the image."
          );
        }
      } else {
        router.push({
          pathname: "/preview",
          params: { uri: managedUri, needsLocation: "true", timestamp: timestamp.toString() },
        });
      }
      }
    } catch (error) {
      console.error("Photo import error:", error);
      Alert.alert("Import failed", "The selected photo could not be copied into GeoTag.");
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

  if (hasCamera === false) {
    return (
      <PermissionsGate
        cameraPermission={hasCamera}
        locationPermission={hasLoc}
        onRequestCamera={requestCameraPermission}
        onRequestLocation={requestLocationPermission}
      />
    );
  }

  return (
    <GestureDetector gesture={cameraPinchGesture}>
      <View className="flex-1 bg-black">
        {/* Fullscreen camera viewfinder */}
        <CameraView
          ref={cameraRef}
          className="absolute inset-0"
          facing={facing as CameraType}
          selectedLens={selectedLens}
          flash={flash as ExpoFlashMode}
          zoom={zoom}
          onCameraReady={handleCameraReady}
          onAvailableLensesChanged={({ lenses }) => setAvailableLenses(lenses)}
        />

      {/* Floating Zoom Indicator Pill */}
      {zoom > 0.01 && (
        <View
          pointerEvents="none"
          className="absolute top-[84px] z-40 self-center rounded-[14px] border border-white/15 bg-black/65 px-3 py-1"
        >
          <Text className="text-xs font-bold text-[#facc15]">
            {(zoom * (4 / 0.6)).toFixed(1)}x
          </Text>
        </View>
      )}

      {/* Optional Rule-of-Thirds Grid */}
      {showGrid && (
        <View className="absolute inset-0" pointerEvents="none">
          {/* Vertical grid lines */}
          <View className="absolute left-1/3 top-0 bottom-0 w-[1px] bg-white/20" />
          <View className="absolute left-2/3 top-0 bottom-0 w-[1px] bg-white/20" />
          {/* Horizontal grid lines */}
          <View className="absolute top-1/3 left-0 right-0 h-[1px] bg-white/20" />
          <View className="absolute top-2/3 left-0 right-0 h-[1px] bg-white/20" />
        </View>
      )}

      {/* Camera UI Overlay */}
      <SafeAreaView className="flex-1 justify-between" edges={["top", "bottom"]}>
        {/* Top Header Bar: Location Badge and Gallery */}
        <View className="relative z-30 px-4 pt-2">
          <View className="flex-row items-center justify-between">
            <LocationBadge
              location={location}
              address={address}
              isLoading={isLocationLoading}
              isManualOverride={isManualOverride}
              isOpen={showLocationDropdown}
              onPress={() => setShowLocationDropdown((prev) => !prev)}
            />

            {/* Gallery shortcut */}
            <View className="flex-row items-center gap-1.5">
              <TouchableOpacity
                className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10 active:scale-95"
                onPress={() => router.push("/gallery")}
                activeOpacity={0.7}
              >
                <Ionicons name="albums-outline" size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Location quick panel */}
          {showLocationDropdown && (
            <View className="absolute left-0 right-0 top-[60px] mx-4 overflow-hidden rounded-xl border border-white/15 bg-black px-5 pb-5 pt-4">
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-5">
                  <Text className="text-[10px] font-bold tracking-[1.8px] text-[#a9c7ff]">
                    {isManualOverride ? "CUSTOM LOCATION" : "PHOTO LOCATION"}
                  </Text>
                  <Text className="mt-2 text-[21px] font-semibold leading-[27px] tracking-[-0.4px] text-white" numberOfLines={2}>
                    {addressDetails?.titleWithoutFlag || addressDetails?.title || address?.split(",")[0] || "Location not set"}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowLocationDropdown(false)}
                  className="h-9 w-9 items-center justify-center"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close location details"
                >
                  <Ionicons name="close" size={20} color="#f2f3f5" />
                </TouchableOpacity>
              </View>

              {location && (
                <Text className="mt-2 text-[12px] tabular-nums text-[#a9adb7]">
                  {location.latitude.toFixed(6)}°, {location.longitude.toFixed(6)}°
                </Text>
              )}

              {note ? (
                <Text className="mt-2 text-[12px] text-[#c8d9ff]">
                  #{note}
                </Text>
              ) : null}

              <View className="mt-5 flex-row justify-between">
                <TouchableOpacity
                  className="flex-row gap-1 items-start"
                  onPress={() => {
                    setShowLocationDropdown(false);
                    setShowLocationEditor(true);
                  }}
                  activeOpacity={0.75}
                >
                  <Ionicons name="pencil-outline" size={18} color="#d7e4ff" />
                  <Text className="text-[12px] font-medium text-white">Edit location</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-row gap-2 items-center"
                  onPress={() => {
                    setShowLocationDropdown(false);
                    handlePickExisting();
                  }}
                  activeOpacity={0.75}
                >
                  <Ionicons name="images-outline" size={18} color="#d7e4ff" />
                  <Text className="text-[12px] font-medium text-white">Import photo</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  className="flex-row items-end gap-1"
                  onPress={async () => {
                    if (hasLocationPermission === false) {
                      await requestLocationPermission();
                    } else {
                      await refreshLocation();
                    }
                  }}
                  activeOpacity={0.75}
                >
                  <Ionicons name={hasLocationPermission === false ? "lock-open-outline" : "refresh-outline"} size={18} color="#d7e4ff" />
                  <Text className="text-[12px] font-medium text-white">
                    {hasLocationPermission === false ? "Allow GPS" : "Refresh"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Camera Controls: Shutter (Center), Flip (Right), Last Photo (Left), Lens Zoom Pills */}
        <CameraControls
          isCapturing={isCapturing}
          zoom={zoom}
          onSetZoom={(value) => {
            setSelectedLens(undefined);
            animateZoomTo(value);
          }}
          hasUltraWideLens={availableLenses.some((lens) => /ultra.?wide/i.test(lens.localizedName))}
          isUltraWideSelected={!!selectedLens && availableLenses.some((lens) => lens.deviceType === selectedLens && /ultra.?wide/i.test(lens.localizedName))}
          onSelectUltraWide={() => {
            const ultraWide = availableLenses.find((lens) => /ultra.?wide/i.test(lens.localizedName));
            if (ultraWide) {
              setZoom(0);
              setSelectedLens(ultraWide.deviceType);
            }
          }}
          showGrid={showGrid}
          onToggleGrid={handleToggleGrid}
          flash={flash}
          onToggleFlash={handleToggleFlash}
          onCapture={handleCapture}
          onFlipCamera={handleFlipCamera}
          onOpenLastPhoto={handleOpenLastPhoto}
          lastPhotoUri={lastPhoto?.uri}
        />
      </SafeAreaView>

      {/* Location & Tag Editor Modal */}
      <Modal
        visible={showLocationEditor}
        transparent
        animationType="fade"
        statusBarTranslucent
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
