import React, { useState, useRef, useCallback } from "react";
import {
  View,
  StyleSheet,
  Modal,
  Alert,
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

import { useLocation } from "@/hooks/useLocation";
import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { CameraControls } from "@/components/CameraControls";
import { LocationBadge } from "@/components/LocationBadge";
import { GeotagOverlay } from "@/components/GeotagOverlay";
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

  // Modals
  const [showLocationEditor, setShowLocationEditor] = useState(false);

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

      // Take the photo with EXIF enabled
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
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
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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
    <View className="flex-1 bg-black">
      {/* Fullscreen camera viewfinder */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing as CameraType}
        flash={flash as ExpoFlashMode}
      />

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
        {/* Top Header Bar: Location Badge */}
        <View className="flex-row items-center justify-between px-4 pt-2">
          <LocationBadge
            location={location}
            address={address}
            note={note}
            isLoading={isLocationLoading}
            isManualOverride={isManualOverride}
            onPress={() => setShowLocationEditor(true)}
            onRefresh={refreshLocation}
          />
        </View>

        {/* Live Geotag Overlay on Viewfinder (before/during capture) */}
        {location && (
          <View className="px-5 mb-2">
            <GeotagOverlay
              location={location}
              address={address}
              note={note}
              timestamp={Date.now()}
            />
          </View>
        )}

        {/* Camera Controls: Shutter (Center), Flip (Left), Last Photo (Right) */}
        <CameraControls
          flashMode={flash}
          facing={facing}
          showGrid={showGrid}
          isCapturing={isCapturing}
          onCapture={handleCapture}
          onFlipCamera={handleFlipCamera}
          onToggleFlash={handleToggleFlash}
          onToggleGrid={handleToggleGrid}
          onOpenLastPhoto={handleOpenLastPhoto}
          onPickExisting={handlePickExisting}
          onOpenNoteEditor={() => setShowLocationEditor(true)}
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
  );
}
