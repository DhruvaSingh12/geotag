import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  Alert,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  useCameraPermissions,
} from "expo-camera";
import {
  Camera as VisionCamera,
  type CameraRef,
  useCameraDevice,
  useCameraDevices,
  usePhotoOutput,
  CommonResolutions,
} from "react-native-vision-camera";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as LegacyMediaLibrary from "expo-media-library/legacy";
import { useIsFocused, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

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

export default function CameraScreen() {
  const router = useRouter();
  const isScreenFocused = useIsFocused();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [photoAspectRatio, setPhotoAspectRatio] = useState<"4:3" | "16:9" | "Full">("4:3");
  const portraitPhotoRatio = photoAspectRatio === "Full"
    ? windowWidth / windowHeight
    : photoAspectRatio === "16:9" ? 9 / 16 : 3 / 4;
  const previewWidth = Math.min(windowWidth, windowHeight * portraitPhotoRatio);
  const previewHeight = previewWidth / portraitPhotoRatio;
  const previewFrameStyle = {
    position: "absolute" as const,
    width: previewWidth,
    height: previewHeight,
    left: (windowWidth - previewWidth) / 2,
    top: (windowHeight - previewHeight) / 2,
  };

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
  const fullScreenTargetScale = Math.max(1, Math.ceil(4032 / Math.max(windowWidth, windowHeight)));
  const photoOutput = usePhotoOutput({
    targetResolution: photoAspectRatio === "16:9"
      ? CommonResolutions.UHD_16_9
      : photoAspectRatio === "Full"
        ? {
            width: Math.round(windowWidth * fullScreenTargetScale),
            height: Math.round(windowHeight * fullScreenTargetScale),
          }
        : CommonResolutions.UHD_4_3,
    containerFormat: "jpeg",
    quality: 0.9,
    qualityPrioritization: "quality",
  });

  // Camera settings
  const [facing, setFacing] = useState<CameraFacing>("back");
  const backCameraDevice = useCameraDevice("back", {
    physicalDevices: ["ultra-wide-angle", "wide-angle", "telephoto"],
  });
  const allCameraDevices = useCameraDevices();
  const frontCameraDevice = useCameraDevice("front");
  const [selectedLensId, setSelectedLensId] = useState<string | null>(null);
  const backLensDevices = Array.from(new Map([
    ...(backCameraDevice?.physicalDevices ?? []),
    ...allCameraDevices.filter((device) => device.position === "back" && !device.isVirtualDevice),
    ...(backCameraDevice && !backCameraDevice.isVirtualDevice ? [backCameraDevice] : []),
  ].filter((device) => device.position === "back" && device.supportsOutput(photoOutput))
    .map((device) => [device.id, device])).values());
  const cameraDevice = facing === "back"
    ? backLensDevices.find((device) => device.id === selectedLensId) ?? backCameraDevice
    : frontCameraDevice;
  const [sessionZoomLimits, setSessionZoomLimits] = useState<{
    deviceId: string;
    min: number;
    max: number;
  } | null>(null);
  const sortedLensDevices = [...backLensDevices].sort((a, b) => {
    const order: Record<string, number> = {
      "wide-angle": 0,
      "ultra-wide-angle": 1,
      telephoto: 2,
    };
    const typeOrder = (order[a.type] ?? 3) - (order[b.type] ?? 3);
    if (typeOrder !== 0) return typeOrder;
    return (a.focalLength ?? 0) - (b.focalLength ?? 0);
  });
  const ultraWideLens = sortedLensDevices.find((device) => device.type === "ultra-wide-angle");
  const hasUltraWideLens = !!ultraWideLens;
  const isUltraWideSelected = facing === "back" && selectedLensId === ultraWideLens?.id;
  const switcherLabel = photoAspectRatio;
  const activeSessionZoomLimits = sessionZoomLimits?.deviceId === cameraDevice?.id
    ? sessionZoomLimits
    : null;
  const minimumZoom = activeSessionZoomLimits?.min ?? cameraDevice?.minZoom ?? 1;
  const maximumZoom = activeSessionZoomLimits?.max ?? cameraDevice?.maxZoom ?? 4;
  const [flash, setFlash] = useState<FlashMode>("off");
  const [showGrid, setShowGrid] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const cameraRef = useRef<CameraRef>(null);
  const previewActiveRef = useRef(false);
  const focusIndicatorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomRef = useRef(1);
  const lastNativeZoomAtRef = useRef(0);

  const setDesiredZoom = useCallback((nextZoom: number, applyImmediately = false) => {
    const clampedZoom = Math.min(Math.max(nextZoom, minimumZoom), maximumZoom);
    zoomRef.current = clampedZoom;
    setZoom(clampedZoom);
    const now = Date.now();
    if (!previewActiveRef.current || (!applyImmediately && now - lastNativeZoomAtRef.current < 35)) return;
    lastNativeZoomAtRef.current = now;
    void cameraRef.current?.controller?.setZoom(clampedZoom).catch(() => undefined);
  }, [minimumZoom, maximumZoom]);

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
      const clampedTarget = Math.min(Math.max(targetZoom, minimumZoom), maximumZoom);
      if (previewActiveRef.current) {
        void cameraRef.current?.startZoomAnimation(clampedTarget, 8).catch(() => undefined);
      }

      const step = () => {
        const elapsed = Date.now() - startTime;
        const t = Math.min(elapsed / duration, 1);
        // Ease out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        const current = startZoom + (clampedTarget - startZoom) * eased;
        zoomRef.current = current;
        setZoom(current);

        if (t < 1) {
          zoomAnimRef.current = requestAnimationFrame(step);
        } else {
          zoomRef.current = clampedTarget;
          setZoom(clampedTarget);
          zoomAnimRef.current = null;
        }
      };

      zoomAnimRef.current = requestAnimationFrame(step);
    },
    [zoom, minimumZoom, maximumZoom]
  );

  // Native multi-camera devices switch physical lenses as the zoom crosses
  // their optical lens thresholds; manual zoom remains clamped to this device.
  const savedZoomRef = useRef(1);
  const cameraPinchGesture = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      savedZoomRef.current = zoomRef.current;
    })
    .onUpdate((e) => {
      const newZoom = Math.min(
        Math.max(savedZoomRef.current * e.scale, minimumZoom),
        maximumZoom
      );
      setDesiredZoom(newZoom);
    })
    .onEnd(() => {
      setDesiredZoom(zoomRef.current, true);
    });

  const cameraFocusGesture = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event, succeeded) => {
      if (!succeeded || !previewActiveRef.current) return;
      const point = { x: event.x, y: event.y };
      setFocusPoint(point);
      if (focusIndicatorTimerRef.current) clearTimeout(focusIndicatorTimerRef.current);
      focusIndicatorTimerRef.current = setTimeout(() => setFocusPoint(null), 1000);
      void cameraRef.current?.focusTo(point).catch(() => undefined);
    });

  cameraPinchGesture.simultaneousWithExternalGesture(cameraFocusGesture);

  useEffect(() => () => {
    if (focusIndicatorTimerRef.current) clearTimeout(focusIndicatorTimerRef.current);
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
    setSelectedLensId(null);
    zoomRef.current = 1;
    setZoom(1);
    setFacing((prev: CameraFacing) => (prev === "back" ? "front" : "back"));
  }, []);

  const handleTogglePhotoAspectRatio = useCallback(() => {
    setPhotoAspectRatio((current) => current === "4:3"
      ? "16:9"
      : current === "16:9" ? "Full" : "4:3");
  }, []);

  const handleSetZoom = useCallback((value: number) => {
    if (value < 0.5 && facing === "back" && ultraWideLens) {
      previewActiveRef.current = false;
      setSelectedLensId(ultraWideLens.id);
      zoomRef.current = 1;
      setZoom(1);
      return;
    }
    if (isUltraWideSelected) {
      previewActiveRef.current = false;
      setSelectedLensId(null);
      zoomRef.current = value;
      setZoom(value);
      return;
    }
    animateZoomTo(value);
  }, [facing, ultraWideLens, isUltraWideSelected, animateZoomTo]);

  // Toggle Rule-of-Thirds Grid
  const handleToggleGrid = useCallback(() => {
    setShowGrid((prev: boolean) => !prev);
  }, []);

  // Take photo
  const handleCapture = useCallback(async () => {
    if (!cameraDevice || isCapturing) return;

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

      const photo = await photoOutput.capturePhotoToFile(
        { flashMode: flash, enableShutterSound: false },
        {}
      );
      const photoUri = photo.filePath.startsWith("file://")
        ? photo.filePath
        : `file://${photo.filePath}`;

      const timestamp = Date.now();
      const managedUri = await ensurePhotoInAppStorage(photoUri, "image/jpeg");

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
  }, [cameraDevice, photoOutput, flash, isCapturing, location, isManualOverride, address, note, refreshLocation, savePhoto, router]);

  // Capture without location fallback
  const captureWithoutLocation = async () => {
    if (!cameraDevice || isCapturing) return;
    setIsCapturing(true);
    try {
      const photo = await photoOutput.capturePhotoToFile(
        { flashMode: flash, enableShutterSound: false },
        {}
      );
      const photoUri = photo.filePath.startsWith("file://")
        ? photo.filePath
        : `file://${photo.filePath}`;
      const managedUri = await ensurePhotoInAppStorage(photoUri, "image/jpeg");
      let permission = await MediaLibrary.requestPermissionsAsync(false, ["photo"]).catch(() => null);
      if (!permission?.granted && permission?.status !== "granted") {
        permission = await LegacyMediaLibrary.requestPermissionsAsync().catch(() => null);
      }
      if (!permission?.granted && permission?.status !== "granted") {
        Alert.alert("Photo captured", "Enable photo library access to save this image to your device gallery.");
        return;
      }
      try {
        if (typeof MediaLibrary.Asset?.create === "function") await MediaLibrary.Asset.create(managedUri);
        else await LegacyMediaLibrary.createAssetAsync(managedUri);
      } catch {
        await LegacyMediaLibrary.saveToLibraryAsync(managedUri);
      }
    } catch (error) {
      console.error("Ungeotagged capture error:", error);
      Alert.alert("Error", "The photo could not be saved. Please try again.");
    } finally {
      setIsCapturing(false);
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
          params: {
            uri: managedUri,
            needsLocation: "true",
            timestamp: timestamp.toString(),
            width: asset.width.toString(),
            height: asset.height.toString(),
          },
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
        <View style={previewFrameStyle}>
          {cameraDevice ? (
            <GestureDetector gesture={cameraFocusGesture}>
              <View className="flex-1" collapsable={false}>
                <VisionCamera
                  style={{ flex: 1 }}
                  ref={cameraRef}
                  device={cameraDevice}
                  outputs={[photoOutput]}
                  isActive={isScreenFocused && cameraPermission?.granted === true}
                  onPreviewStarted={() => {
                    previewActiveRef.current = true;
                    const controller = cameraRef.current?.controller;
                    if (controller && cameraDevice) {
                      setSessionZoomLimits({
                        deviceId: cameraDevice.id,
                        min: controller.minZoom,
                        max: controller.maxZoom,
                      });
                      const activeZoom = Math.min(
                        Math.max(zoomRef.current, controller.minZoom),
                        controller.maxZoom
                      );
                      zoomRef.current = activeZoom;
                      setZoom(activeZoom);
                      void controller.setZoom(activeZoom).catch(() => undefined);
                    } else {
                      setDesiredZoom(zoomRef.current, true);
                    }
                  }}
                  onPreviewStopped={() => {
                    previewActiveRef.current = false;
                  }}
                  resizeMode="cover"
                  enableNativeZoomGesture={false}
                />
                {focusPoint ? (
                  <View
                    pointerEvents="none"
                    className="absolute h-14 w-14 rounded-xl border-2 border-[#facc15]"
                    style={{
                      left: focusPoint.x - 28,
                      top: focusPoint.y - 28,
                    }}
                  />
                ) : null}
              </View>
            </GestureDetector>
          ) : null}
        </View>

      {/* Floating Zoom Indicator Pill */}
      {Math.abs(zoom - 1) > 0.05 && (
        <View
          pointerEvents="none"
          className="absolute top-[84px] z-40 self-center rounded-[14px] border border-white/15 bg-black/65 px-3 py-1"
        >
          <Text className="text-xs font-bold text-[#facc15]">
            {zoom.toFixed(1)}x
          </Text>
        </View>
      )}

      {/* Optional Rule-of-Thirds Grid */}
      {showGrid && (
        <View style={previewFrameStyle} pointerEvents="none">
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
            <View className="flex-row items-center gap-2">
              <TouchableOpacity
                className="h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55"
                onPress={handleTogglePhotoAspectRatio}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Photo ratio ${switcherLabel}. Tap to switch ratio.`}
              >
                <Text className="text-[11px] font-bold tabular-nums text-white">{switcherLabel}</Text>
              </TouchableOpacity>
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
          maxZoom={maximumZoom}
          onSetZoom={handleSetZoom}
          hasUltraWideLens={hasUltraWideLens}
          isUltraWideSelected={isUltraWideSelected}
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
