import React, { useState, useRef, useMemo, useEffect } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Alert,
  Modal,
  Linking,
  ActivityIndicator,
  Dimensions,
  FlatList,
  PixelRatio,
  NativeSyntheticEvent,
  NativeScrollEvent,
  PanResponder,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as MediaLibrary from "expo-media-library";
import * as LegacyMediaLibrary from "expo-media-library/legacy";
import * as Location from "expo-location";
import * as Sharing from "expo-sharing";
import { Ionicons } from "@expo/vector-icons";
import { captureRef, releaseCapture } from "react-native-view-shot";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotagOverlay } from "@/components/GeotagOverlay";
import { LocationEditor } from "@/components/LocationEditor";
import { ZoomableImage } from "@/components/ZoomableImage";
import { embedGpsExif } from "@/utils/exif";
import { deleteManagedPhoto, ensurePhotoInAppStorage } from "@/utils/photoFiles";
import { reverseGeocodeDetails, getStreetMapTileUrl } from "@/utils/geocoding";
import {
  formatGpsCoordinates,
  generateId,
} from "@/utils/formatters";
import { GeoLocation, GeotaggedPhoto } from "@/types";
import { setGalleryViewState } from "@/utils/galleryNavigation";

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

export default function PreviewScreen() {
  const router = useRouter();
  const exportFrameRef = useRef<React.ComponentRef<typeof View>>(null);
  const exportImageLoadedRef = useRef(false);
  const exportImageLaidOutRef = useRef(false);
  const params = useLocalSearchParams<{
    photoId?: string;
    uri: string;
    width?: string;
    height?: string;
    needsLocation?: string;
    timestamp?: string;
    returnTab?: string;
    returnAlbumId?: string;
  }>();

  const { photos, updatePhoto, deletePhoto, savePhoto } = useGeotagStorage();

  // Put the selected photo first so FlatList always opens the exact tapped image.
  const displayPhotos = useMemo<GeotaggedPhoto[]>(() => {
    const selectedPhoto = photos.find(
      (photo) =>
        (params.photoId && photo.id === params.photoId) ||
        (params.uri && photo.uri === params.uri)
    );
    if (selectedPhoto) {
      return [selectedPhoto, ...photos.filter((photo) => photo.id !== selectedPhoto.id)];
    }
    if (!params.uri) return photos;

    const routePhoto: GeotaggedPhoto = {
      id: params.photoId || "temp",
      uri: params.uri,
      timestamp: Number(params.timestamp) || Date.now(),
      location: { latitude: 0, longitude: 0 },
      width: Number(params.width) || undefined,
      height: Number(params.height) || undefined,
    };
    return [routePhoto, ...photos];
  }, [photos, params.photoId, params.uri, params.timestamp, params.width, params.height]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showLocationEditor, setShowLocationEditor] = useState(
    params.needsLocation === "true"
  );
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const previewPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gestureState) =>
        gestureState.y0 > SCREEN_HEIGHT - 180 &&
        gestureState.dy < -12 &&
        Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.2,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy < -60 || gestureState.vy < -0.65) setShowInfoSheet(true);
      },
    })
  ).current;
  const infoSheetPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gestureState) =>
        gestureState.dy > 12 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.15,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 60 || gestureState.vy > 0.65) setShowInfoSheet(false);
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;
  const [isSaving, setIsSaving] = useState(false);
  const [isCurrentPhotoZoomed, setIsCurrentPhotoZoomed] = useState(false);
  const [measuredImageSizes, setMeasuredImageSizes] = useState<Record<string, { width: number; height: number }>>({});
  const measuredImageSizesRef = useRef<Record<string, { width: number; height: number }>>({});
  const requestedImageSizesRef = useRef(new Set<string>());

  const flatListRef = useRef<FlatList<GeotaggedPhoto>>(null);

  // Active photo being viewed
  const currentPhoto = displayPhotos[activeIndex] || displayPhotos[0];

  useEffect(() => {
    const preloadStart = Math.max(0, activeIndex - 1);
    const preloadEnd = Math.min(displayPhotos.length, activeIndex + 4);
    displayPhotos.slice(preloadStart, preloadEnd).forEach((photo) => {
      if (!photo.uri || requestedImageSizesRef.current.has(photo.uri)) return;
      requestedImageSizesRef.current.add(photo.uri);
      Image.getSize(
        photo.uri,
        (width, height) => {
          const size = { width, height };
          measuredImageSizesRef.current[photo.uri] = size;
          setMeasuredImageSizes((current) => ({ ...current, [photo.uri]: size }));
        },
        () => {
          const size = {
            width: photo.width ?? SCREEN_WIDTH,
            height: photo.height ?? SCREEN_HEIGHT,
          };
          measuredImageSizesRef.current[photo.uri] = size;
          setMeasuredImageSizes((current) => ({ ...current, [photo.uri]: size }));
        }
      );
    });
  }, [displayPhotos, activeIndex]);

  const photoWidth =
    measuredImageSizes[currentPhoto?.uri ?? ""]?.width ?? currentPhoto?.width ?? SCREEN_WIDTH;
  const photoHeight =
    measuredImageSizes[currentPhoto?.uri ?? ""]?.height ?? currentPhoto?.height ?? SCREEN_HEIGHT;
  const displayedPhotoScale = Math.min(
    SCREEN_WIDTH / photoWidth,
    SCREEN_HEIGHT / photoHeight
  );
  const displayedPhotoWidth = photoWidth * displayedPhotoScale;
  const exportWidth = photoWidth / PixelRatio.get();
  const exportImageHeight = photoHeight / PixelRatio.get();
  const exportScale = exportWidth / displayedPhotoWidth;
  const exportOverlayWidth = Math.max(80, displayedPhotoWidth - 32);
  const isCurrentPhotoLandscape = photoWidth > photoHeight;
  const landscapeExportStripHeight = isCurrentPhotoLandscape && currentPhoto?.location && currentPhoto.id !== "temp"
    ? 130 * exportScale
    : 0;
  const exportCanvasHeight = exportImageHeight + landscapeExportStripHeight;
  // Street map tile URL for Info Sheet
  const streetMapUrl = useMemo(() => {
    if (!currentPhoto?.location || currentPhoto.id === "temp") return null;
    return getStreetMapTileUrl(
      currentPhoto.location.latitude,
      currentPhoto.location.longitude,
      15
    );
  }, [currentPhoto]);

  // Open location in Google Maps
  const handleOpenInMaps = () => {
    if (!currentPhoto?.location || currentPhoto.id === "temp") return;
    const url = `https://www.google.com/maps/search/?api=1&query=${currentPhoto.location.latitude},${currentPhoto.location.longitude}`;
    Linking.openURL(url).catch(() => {
      Alert.alert("Error", "Unable to open Google Maps.");
    });
  };

  // Save active photo to device library
  const handleSaveToGallery = async () => {
    if (!currentPhoto) return;
    let capturedExportUri: string | null = null;
    try {
      if (!measuredImageSizesRef.current[currentPhoto.uri]) {
        const size = await new Promise<{ width: number; height: number }>(
          (resolve, reject) => {
            Image.getSize(
              currentPhoto.uri,
              (width, height) => resolve({ width, height }),
              reject
            );
          }
        );
        measuredImageSizesRef.current[currentPhoto.uri] = size;
        requestedImageSizesRef.current.add(currentPhoto.uri);
        setMeasuredImageSizes((current) => ({ ...current, [currentPhoto.uri]: size }));
      }

      setIsSaving(true);
      exportImageLoadedRef.current = false;
      exportImageLaidOutRef.current = false;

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

      // Flatten the visible geotag card onto the exported copy. Keep the GeoTag
      // source photo untouched so the preview does not show a duplicate card.
      const hasVisibleGeotag = !!currentPhoto.location && currentPhoto.id !== "temp";
      if (hasVisibleGeotag) {
        const waitStartedAt = Date.now();
        while (!exportImageLoadedRef.current || !exportImageLaidOutRef.current) {
          if (Date.now() - waitStartedAt > 15000) {
            throw new Error("The full-resolution photo was not ready to export.");
          }
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
      }
      const exportUri = hasVisibleGeotag
        ? await captureRef(exportFrameRef, {
            format: "jpg",
            quality: 1,
            result: "tmpfile",
          })
        : currentPhoto.uri;
      if (hasVisibleGeotag) capturedExportUri = exportUri;
      const managedUri = await ensurePhotoInAppStorage(exportUri, "image/jpeg");
      const exifResult = hasVisibleGeotag
        ? await embedGpsExif(managedUri, currentPhoto.location!, currentPhoto.timestamp)
        : null;
      if (currentPhoto.id !== "temp" && exifResult) {
        await updatePhoto(currentPhoto.id, { exifStatus: exifResult.status });
      }

      // Save using Asset.create or legacy fallback
      let saved = false;
      try {
        if (typeof MediaLibrary.Asset?.create === "function") {
          await MediaLibrary.Asset.create(managedUri);
          saved = true;
        }
      } catch (assetErr) {
        console.warn("Asset.create fallback:", assetErr);
      }

      if (!saved) {
        try {
          await LegacyMediaLibrary.createAssetAsync(managedUri);
          saved = true;
        } catch {
          await LegacyMediaLibrary.saveToLibraryAsync(managedUri);
          saved = true;
        }
      }

      Alert.alert(
        "Saved",
        exifResult?.status === "embedded"
          ? "A copy was saved to your device gallery with GPS metadata."
          : exifResult?.status === "unsupported"
            ? "A copy was saved, but this image format does not support GeoTag's GPS metadata writer."
            : exifResult?.status === "failed"
              ? "A copy was saved, but GPS metadata could not be written."
              : "A copy was saved to your device gallery."
      );
    } catch (error) {
      console.error("Save to gallery error:", error);
      Alert.alert("Error", "Failed to save photo to library.");
    } finally {
      if (capturedExportUri) releaseCapture(capturedExportUri);
      setIsSaving(false);
      setShowInfoSheet(false);
    }
  };

  // Share active photo
  const handleShare = async () => {
    if (!currentPhoto || isSaving) return;
    let capturedShareUri: string | null = null;
    try {
      const hasVisibleGeotag = !!currentPhoto.location && currentPhoto.id !== "temp";
      let shareUri = currentPhoto.uri;

      if (hasVisibleGeotag) {
        if (!measuredImageSizesRef.current[currentPhoto.uri]) {
          const size = await new Promise<{ width: number; height: number }>(
            (resolve, reject) => {
              Image.getSize(
                currentPhoto.uri,
                (width, height) => resolve({ width, height }),
                reject
              );
            }
          );
          measuredImageSizesRef.current[currentPhoto.uri] = size;
          requestedImageSizesRef.current.add(currentPhoto.uri);
          setMeasuredImageSizes((current) => ({ ...current, [currentPhoto.uri]: size }));
        }

        exportImageLoadedRef.current = false;
        exportImageLaidOutRef.current = false;
        setIsSaving(true);

        const waitStartedAt = Date.now();
        while (!exportImageLoadedRef.current || !exportImageLaidOutRef.current) {
          if (Date.now() - waitStartedAt > 15000) {
            throw new Error("The geotagged image was not ready to share.");
          }
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );

        shareUri = await captureRef(exportFrameRef, {
          format: "jpg",
          quality: 1,
          result: "tmpfile",
        });
        capturedShareUri = shareUri;
        await embedGpsExif(shareUri, currentPhoto.location!, currentPhoto.timestamp);
      }

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert("Sharing unavailable", "Image sharing is not available on this device.");
        return;
      }

      const mimeType = shareUri.toLowerCase().split(/[?#]/, 1)[0].endsWith(".png")
        ? "image/png"
        : "image/jpeg";
      await Sharing.shareAsync(shareUri, {
        mimeType,
        dialogTitle: "Share geotagged photo",
        UTI: mimeType === "image/png" ? "public.png" : "public.jpeg",
      });
    } catch (error) {
      console.error("Share photo error:", error);
      Alert.alert("Share failed", "The geotagged image could not be shared.");
    } finally {
      if (capturedShareUri) releaseCapture(capturedShareUri);
      setIsSaving(false);
    }
  };

  // Delete active photo
  const handleDelete = () => {
    if (!currentPhoto) return;
    Alert.alert("Remove photo", "Remove this copy from GeoTag? Any original or copy already saved in your device gallery will remain.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            if (currentPhoto.id !== "temp") await deletePhoto(currentPhoto.id);
          } catch {
            Alert.alert("Could not remove photo", "Your photo record could not be updated.");
            return;
          }
          try {
            await deleteManagedPhoto(currentPhoto.uri);
          } catch (error) {
            console.warn("Could not clean up the app photo copy:", error);
          }
          const nextPhoto =
            displayPhotos[activeIndex - 1] ?? displayPhotos[activeIndex + 1];
          if (!nextPhoto) {
            router.back();
            return;
          }

          setActiveIndex(0);
          router.replace({
            pathname: "/preview",
            params: {
              photoId: nextPhoto.id,
              uri: nextPhoto.uri,
              timestamp: nextPhoto.timestamp.toString(),
              returnTab: params.returnTab,
              returnAlbumId: params.returnAlbumId,
            },
          });
        },
      },
    ]);
  };

  // Update location/tag after capture
  const handleUpdateLocation = async (lat: number, lon: number, newNote?: string) => {
    if (!currentPhoto) return;
    try {
      const managedUri = await ensurePhotoInAppStorage(currentPhoto.uri);
      const newLocation: GeoLocation = {
        latitude: lat,
        longitude: lon,
        altitude: currentPhoto.location?.altitude ?? null,
        heading: currentPhoto.location?.heading ?? null,
        accuracy: null,
      };

      const details = await reverseGeocodeDetails(lat, lon);
      const exifResult = await embedGpsExif(
        managedUri,
        newLocation,
        currentPhoto.timestamp
      );
      const updates: Partial<GeotaggedPhoto> = {
        uri: managedUri,
        location: newLocation,
        address: details?.fullAddress ?? undefined,
        addressDetails: details ?? undefined,
        note: newNote !== undefined ? newNote : currentPhoto.note,
        exifStatus: exifResult.status,
      };

      if (currentPhoto.id === "temp") {
        const savedPhoto: GeotaggedPhoto = {
          ...currentPhoto,
          ...updates,
          id: generateId(),
        };
        await savePhoto(savedPhoto);
        router.replace({
          pathname: "/preview",
          params: {
            photoId: savedPhoto.id,
            uri: savedPhoto.uri,
            returnTab: params.returnTab,
            returnAlbumId: params.returnAlbumId,
          },
        });
      } else if (currentPhoto.id) {
        await updatePhoto(currentPhoto.id, updates);
      }

      if (exifResult.status !== "embedded") {
        Alert.alert(
          "Location saved",
          exifResult.status === "unsupported"
            ? "The location is saved in GeoTag, but this image format does not support GPS EXIF metadata."
            : "The location is saved in GeoTag, but GPS metadata could not be written to the image."
        );
      }
      setShowLocationEditor(false);
    } catch (error) {
      console.error("Could not update photo location:", error);
      Alert.alert("Could not update location", "Your photo was left unchanged. Check available storage and try again.");
    }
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
  const renderItem = ({ item }: { item: GeotaggedPhoto }) => {
    const measuredSize = measuredImageSizes[item.uri];
    const hasMeasuredDimensions = !!measuredSize;
    const itemWidth = measuredSize?.width ?? item.width ?? SCREEN_WIDTH;
    const itemHeight = measuredSize?.height ?? item.height ?? SCREEN_HEIGHT;
    const isLandscape = itemWidth > itemHeight;
    const hasGeotag = !!item.location && item.id !== "temp";
    const landscapeTagStripHeight = isLandscape && hasGeotag ? 130 : 0;
    const itemScale = Math.min(
      SCREEN_WIDTH / itemWidth,
      (SCREEN_HEIGHT - landscapeTagStripHeight) / itemHeight
    );
    const itemFrameWidth = itemWidth * itemScale;
    const itemFrameHeight = itemHeight * itemScale;
    const itemCanvasHeight = itemFrameHeight + landscapeTagStripHeight;
    const itemOverlayScale = Math.min(1, Math.max(0.35, (itemFrameHeight - 20) / 110));

    return (
    <View
      className="h-screen w-screen bg-black"
      collapsable={false}
    >
      <View
        className="absolute"
        style={{
          width: itemFrameWidth,
          height: itemCanvasHeight,
          left: (SCREEN_WIDTH - itemFrameWidth) / 2,
          top: (SCREEN_HEIGHT - itemCanvasHeight) / 2,
          backgroundColor: "#000000",
        }}
        collapsable={false}
      >
        {hasMeasuredDimensions ? (
          <View
            className="absolute left-0 top-0"
            style={{ width: itemFrameWidth, height: itemFrameHeight }}
          >
            <ZoomableImage
              uri={item.uri}
              resizeMode="contain"
              fitToBounds={isSaving}
              onSingleTap={() => setControlsVisible((prev) => !prev)}
              onZoomChange={setIsCurrentPhotoZoomed}
            />
          </View>
        ) : null}

        {hasMeasuredDimensions && item.location && item.id !== "temp" && (
        <View
          className="absolute left-4 right-4 z-40"
          pointerEvents="none"
          style={{
            bottom: isLandscape ? 8 : 4,
            transform: [{ scale: isSaving ? itemOverlayScale : 1 }],
          }}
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
    </View>
    );
  };

  return (
    <View {...previewPanResponder.panHandlers} className="flex-1 bg-black">
      {/* Horizontal Swipe FlatList to explore images (disabled when zoomed in) */}
      <FlatList
        ref={flatListRef}
        data={displayPhotos}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        horizontal
        style={{ zIndex: 1 }}
        pagingEnabled
        scrollEnabled={!isCurrentPhotoZoomed}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={0}
        onMomentumScrollEnd={onScrollEnd}
        getItemLayout={(_, index) => ({
          length: SCREEN_WIDTH,
          offset: SCREEN_WIDTH * index,
          index,
        })}
      />

      {isSaving && currentPhoto?.location && currentPhoto.id !== "temp" ? (
        <View
          ref={exportFrameRef}
          className="absolute overflow-hidden"
          style={{
            left: 0,
            top: 0,
            width: exportWidth,
            height: exportCanvasHeight,
            zIndex: 0,
          }}
          collapsable={false}
          pointerEvents="none"
        >
          {landscapeExportStripHeight > 0 ? (
            <View
              className="absolute left-0 bottom-0"
              style={{ width: exportWidth, height: landscapeExportStripHeight, backgroundColor: "#000000" }}
            />
          ) : null}
          <Image
            source={{ uri: currentPhoto.uri }}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: exportWidth,
              height: exportImageHeight,
            }}
            resizeMode="stretch"
            onLayout={() => {
              exportImageLaidOutRef.current = true;
            }}
            onLoad={() => {
              exportImageLoadedRef.current = true;
            }}
          />
          <View
            className="absolute"
            style={{
              width: exportOverlayWidth,
              left: (exportWidth - exportOverlayWidth) / 2,
              bottom: (isCurrentPhotoLandscape ? 8 : 4) * exportScale + 55 * (exportScale - 1),
              transform: [{ scale: exportScale }],
            }}
            pointerEvents="none"
          >
            <GeotagOverlay
              location={currentPhoto.location}
              address={currentPhoto.address}
              addressDetails={currentPhoto.addressDetails}
              note={currentPhoto.note}
              timestamp={currentPhoto.timestamp || Date.now()}
            />
          </View>
        </View>
      ) : null}

      {/* Top Header Bar (Samsung One UI: minimal < and pill) */}
      {controlsVisible && (
        <SafeAreaView
          className="absolute left-0 right-0 top-0 z-30 flex-row items-center justify-between px-4 pt-[6px]"
          edges={["top"]}
          pointerEvents="box-none"
        >
          {/* Back Button */}
          <TouchableOpacity
            className="h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/45"
            onPress={() => {
              if (params.returnTab === "pictures" || params.returnTab === "albums") {
                setGalleryViewState({
                  tab: params.returnTab,
                  albumId: params.returnAlbumId || null,
                });
              }
              if (router.canGoBack()) router.back();
              else router.replace("/gallery");
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={24} color="#ffffff" />
          </TouchableOpacity>

          {/* Top Right Actions Pill (Samsung One UI style) */}
          <View
            className="flex-row items-center gap-3 rounded-3xl border border-white/15 bg-black/45 px-2 py-[5px]"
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

            {/* Open Google Maps */}
            {currentPhoto?.location && (
              <TouchableOpacity
                onPress={handleOpenInMaps}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="map-outline" size={20} color="#ffffff" />
              </TouchableOpacity>
            )}

          </View>
        </SafeAreaView>
      )}

      {/* Floating Bottom Navigation Dock (Matching Samsung One UI Viewer) */}
      {controlsVisible && (
        <View
          className="absolute bottom-8 left-0 right-0 z-30 items-center"
          pointerEvents="box-none"
        >
          <View className="w-[88%] max-w-[380px] flex-row items-center justify-between rounded-[36px] border border-white/[0.12] bg-[#1c1c1e]/95 px-[22px] py-3 shadow-lg">
            {/* Edit location and note */}
            <TouchableOpacity
              onPress={() => setShowLocationEditor(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="pencil-outline" size={22} color="#ffffff" />
            </TouchableOpacity>

            {/* Photo details */}
            <TouchableOpacity
              onPress={() => setShowInfoSheet(true)}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="information-circle-outline" size={24} color="#ffffff" />
            </TouchableOpacity>

            {/* Share */}
            <TouchableOpacity
              onPress={handleShare}
              disabled={isSaving}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="share-social-outline" size={22} color="#ffffff" />
            </TouchableOpacity>

            {/* Delete */}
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
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShowLocationEditor(false)}
      >
        <LocationEditor
          currentLocation={currentPhoto?.id === "temp" ? null : (currentPhoto?.location ?? null)}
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
        <View
          {...infoSheetPanResponder.panHandlers}
          className="flex-1 bg-black/45"
        >
          {/* Top backdrop showing preview image, tap to dismiss */}
          <TouchableOpacity
            className="flex-1"
            activeOpacity={1}
            onPress={() => setShowInfoSheet(false)}
          />

          {/* Bottom Info Sheet (Pure black #000 matching Samsung One UI) */}
          <View className="rounded-t-[28px] border-t border-white/[0.08] bg-black px-[22px] pb-8 pt-5">

            {/* Line 1: Date & Time on left, 'Edit' in blue on right */}
            <View className="mb-1 flex-row items-center justify-between">
              <Text className="text-base font-bold text-white">
                {formatDetailsDate(currentPhoto?.timestamp || Date.now())}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setShowInfoSheet(false);
                  setShowLocationEditor(true);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text className="text-[15px] font-semibold text-[#3b82f6]">
                  Edit
                </Text>
              </TouchableOpacity>
            </View>

            <View className="mb-[18px] mt-2">
              <Text className="mb-[5px] text-[10px] font-bold tracking-[1.2px] text-[#a9c7ff]">
                PHOTO
              </Text>
              <Text className="text-[13px] text-[#e5e7eb]" numberOfLines={1}>
                {currentPhoto?.uri.split("/").pop() || "Image"}
              </Text>
              {currentPhoto?.width && currentPhoto?.height ? (
                <Text className="mt-[3px] text-xs text-[#9ca3af]">
                  {currentPhoto.width} × {currentPhoto.height} pixels
                </Text>
              ) : null}
              <View className="mt-[10px] flex-row items-center">
                <Ionicons
                  name={currentPhoto?.exifStatus === "embedded" ? "checkmark-circle" : "alert-circle"}
                  size={15}
                  color={currentPhoto?.exifStatus === "embedded" ? "#9fc6a3" : "#f4c987"}
                />
                <Text className="ml-1.5 flex-1 text-[11px] text-[#c4c7ce]">
                  {currentPhoto?.exifStatus === "embedded"
                    ? "GPS metadata embedded in image"
                    : currentPhoto?.exifStatus === "unsupported"
                      ? "GPS metadata not supported by this format"
                      : currentPhoto?.exifStatus === "failed"
                        ? "GPS metadata could not be written"
                        : currentPhoto?.id === "temp"
                          ? "Add a location to write GPS metadata"
                          : "GPS metadata status not verified"}
                </Text>
              </View>
            </View>

            {/* Section 3: Map Card with Pin Thumbnail & Address Bar */}
            {currentPhoto?.location && currentPhoto.id !== "temp" && (
              <TouchableOpacity
                className="mb-4 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1c1c1e]"
                onPress={handleOpenInMaps}
                activeOpacity={0.8}
              >
                {/* Map Preview Area */}
                <View className="relative h-[120px] w-full bg-[#27272a]">
                  {streetMapUrl && (
                    <Image
                      source={{ uri: streetMapUrl }}
                      className="h-full w-full"
                      resizeMode="cover"
                    />
                  )}

                  {/* Centered Speech Bubble Callout Marker with Photo Thumbnail */}
                  <View
                    pointerEvents="none"
                    className="absolute inset-0 items-center justify-center"
                  >
                    <View
                      className="h-11 w-11 rounded-lg bg-white p-0.5 shadow-md"
                    >
                      <Image
                        source={{ uri: currentPhoto.uri }}
                        className="h-full w-full rounded-md"
                        resizeMode="cover"
                      />
                    </View>
                    {/* Little triangle arrow pointing down */}
                    <View
                      className="h-0 w-0 self-center border-x-[5px] border-x-transparent border-t-[6px] border-t-white"
                    />
                  </View>
                </View>

                {/* Dark Address Bar below Map */}
                <View className="border-t border-white/[0.06] bg-[#161618] px-[14px] py-[10px]">
                  <Text
                    className="text-xs leading-4 text-[#f1f5f9]"
                    numberOfLines={2}
                  >
                    {currentPhoto.address || formatGpsCoordinates(currentPhoto.location)}
                  </Text>
                </View>
              </TouchableOpacity>
            )}

          </View>
        </View>
      </Modal>


    </View>
  );
}
