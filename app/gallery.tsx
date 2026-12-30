import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  FlatList,
  SectionList,
  Image,
  TouchableOpacity,
  Alert,
  TextInput,
  ActivityIndicator,
  Dimensions,
  Platform,
  PixelRatio,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as LegacyMediaLibrary from "expo-media-library/legacy";
import { captureRef, releaseCapture } from "react-native-view-shot";
import { AppIcon as Ionicons } from "@/components/AppIcon";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotaggedPhoto } from "@/types";
import { generateId } from "@/utils/formatters";
import { embedGpsExif, getExifTimestamp, resolveImportedPhotoLocation } from "@/utils/exif";
import { deleteManagedPhoto, ensurePhotoInAppStorage } from "@/utils/photoFiles";
import { reverseGeocodeDetails } from "@/utils/geocoding";
import { useLocation } from "@/hooks/useLocation";
import { getGalleryViewState, setGalleryViewState } from "@/utils/galleryNavigation";
import { GeotagOverlay } from "@/components/GeotagOverlay";

const COLUMN_COUNT = 3;
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface AlbumGroup {
  id: string;
  title: string;
  count: number;
  coverUri: string;
  photos: GeotaggedPhoto[];
  badge?: boolean;
}

interface PhotoDateSection {
  title: string;
  data: GeotaggedPhoto[][];
}

type TabType = "pictures" | "albums";

export default function GalleryScreen() {
  const router = useRouter();
  const { photos, isLoading, savePhoto, deletePhotos } = useGeotagStorage();
  const { addressDetails } = useLocation();

  const [selectedTab, setSelectedTab] = useState<TabType>(() => getGalleryViewState().tab);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(() => getGalleryViewState().albumId);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(() => new Set());
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchExportPhoto, setBatchExportPhoto] = useState<GeotaggedPhoto | null>(null);
  const [batchExportSize, setBatchExportSize] = useState<{ width: number; height: number } | null>(null);
  const batchExportRef = useRef<React.ComponentRef<typeof View>>(null);
  const batchExportLoaded = useRef(false);
  const batchExportLaidOut = useRef(false);

  useEffect(() => {
    setGalleryViewState({ tab: selectedTab, albumId: activeAlbumId });
  }, [selectedTab, activeAlbumId]);

  useFocusEffect(
    useCallback(() => {
      const savedState = getGalleryViewState();
      setSelectedTab(savedState.tab);
      setActiveAlbumId(savedState.albumId);
    }, [])
  );

  // Group photos into Albums (matching the Samsung One UI Gallery structure)
  const albums = useMemo<AlbumGroup[]>(() => {
    if (photos.length === 0) return [];

    const result: AlbumGroup[] = [];

    // 1. Recent album (all photos sorted newest first)
    const sorted = [...photos].sort((a, b) => b.timestamp - a.timestamp);
    result.push({
      id: "recent",
      title: "Recent",
      count: sorted.length,
      coverUri: sorted[0].uri,
      photos: sorted,
      badge: true,
    });

    // Group by city or locality.
    const locationMap = new Map<string, GeotaggedPhoto[]>();
    for (const p of sorted) {
      let city =
        p.addressDetails?.city ||
        p.addressDetails?.region ||
        (p.address ? p.address.split(",")[0].trim() : null) ||
        "Geotagged";
      if (!city || city === "undefined") city = "Geotagged";

      if (!locationMap.has(city)) {
        locationMap.set(city, []);
      }
      locationMap.get(city)!.push(p);
    }

    // Add top location albums
    for (const [cityName, cityPhotos] of locationMap.entries()) {
      result.push({
        id: `loc_${cityName}`,
        title: cityName,
        count: cityPhotos.length,
        coverUri: cityPhotos[0].uri,
        photos: cityPhotos,
      });
    }

    // Group by custom note or tag.
    const tagMap = new Map<string, GeotaggedPhoto[]>();
    for (const p of sorted) {
      if (p.note) {
        const tag = p.note.trim();
        if (!tagMap.has(tag)) {
          tagMap.set(tag, []);
        }
        tagMap.get(tag)!.push(p);
      }
    }

    for (const [tagName, tagPhotos] of tagMap.entries()) {
      result.push({
        id: `tag_${tagName}`,
        title: `#${tagName}`,
        count: tagPhotos.length,
        coverUri: tagPhotos[0].uri,
        photos: tagPhotos,
        badge: true,
      });
    }

    return result;
  }, [photos]);

  // Filter photos based on search query
  const matchesSearch = useCallback(
    (p: GeotaggedPhoto) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return Boolean(
        p.address?.toLowerCase().includes(q) ||
          p.addressDetails?.city?.toLowerCase().includes(q) ||
          p.addressDetails?.region?.toLowerCase().includes(q) ||
          p.addressDetails?.country?.toLowerCase().includes(q) ||
          p.addressDetails?.streetAddress?.toLowerCase().includes(q) ||
          p.addressDetails?.title?.toLowerCase().includes(q) ||
          p.addressDetails?.titleWithoutFlag?.toLowerCase().includes(q) ||
          p.note?.toLowerCase().includes(q)
      );
    },
    [searchQuery]
  );

  const filteredPhotos = useMemo(() => {
    return photos
      .filter(matchesSearch)
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [photos, matchesSearch]);

  const photoDateSections = useMemo<PhotoDateSection[]>(() => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
    const grouped = new Map<string, { title: string; photos: GeotaggedPhoto[] }>();

    for (const photo of filteredPhotos) {
      const capturedAt = new Date(photo.timestamp);
      const key = `${capturedAt.getFullYear()}-${capturedAt.getMonth()}-${capturedAt.getDate()}`;
      const title = key === todayKey
        ? `Today · ${capturedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
        : key === yesterdayKey
          ? `Yesterday · ${capturedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
          : capturedAt.toLocaleDateString(undefined, {
              month: "long",
              day: "numeric",
              ...(capturedAt.getFullYear() !== today.getFullYear() ? { year: "numeric" as const } : {}),
            });
      const section = grouped.get(key) ?? { title, photos: [] };
      section.photos.push(photo);
      grouped.set(key, section);
    }

    return [...grouped.values()].map(({ title, photos: sectionPhotos }) => ({
      title,
      data: Array.from(
        { length: Math.ceil(sectionPhotos.length / COLUMN_COUNT) },
        (_, rowIndex) => sectionPhotos.slice(rowIndex * COLUMN_COUNT, (rowIndex + 1) * COLUMN_COUNT)
      ),
    }));
  }, [filteredPhotos]);

  // Active album details if one is selected
  const activeAlbum = useMemo(() => {
    if (!activeAlbumId) return null;
    return albums.find((a) => a.id === activeAlbumId) || null;
  }, [albums, activeAlbumId]);

  const filteredAlbumPhotos = useMemo(() => {
    if (!activeAlbum) return [];
    return activeAlbum.photos.filter(matchesSearch);
  }, [activeAlbum, matchesSearch]);

  const visiblePhotos = activeAlbum
    ? filteredAlbumPhotos
    : selectedTab === "pictures" || (isSearching && searchQuery.trim().length > 0)
      ? filteredPhotos
      : [];

  const togglePhotoSelection = (photoId: string) => {
    const next = new Set(selectedPhotoIds);
    if (next.has(photoId)) next.delete(photoId);
    else next.add(photoId);
    setSelectedPhotoIds(next);
    setIsSelectionMode(next.size > 0);
  };

  const exitSelectionMode = () => {
    setIsSelectionMode(false);
    setSelectedPhotoIds(new Set());
  };

  const toggleSelectAll = () => {
    const allVisibleSelected =
      visiblePhotos.length > 0 && visiblePhotos.every((photo) => selectedPhotoIds.has(photo.id));
    setSelectedPhotoIds(
      allVisibleSelected ? new Set() : new Set(visiblePhotos.map((photo) => photo.id))
    );
    setIsSelectionMode(!allVisibleSelected);
  };

  const handleDeleteSelected = () => {
    const selectedPhotos = photos.filter((photo) => selectedPhotoIds.has(photo.id));
    if (!selectedPhotos.length) return;

    Alert.alert(
      "Delete selected photos?",
      `Delete ${selectedPhotos.length} ${selectedPhotos.length === 1 ? "photo" : "photos"} from GeoTag? Copies already saved in your device gallery will remain.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deletePhotos(selectedPhotos.map((photo) => photo.id));
              await Promise.all(
                selectedPhotos.map((photo) => deleteManagedPhoto(photo.uri).catch((error) => {
                  console.warn("Could not clean up a deleted photo file:", error);
                }))
              );
              exitSelectionMode();
            } catch {
              Alert.alert("Could not delete photos", "Your selected photos could not be removed. Please try again.");
            }
          },
        },
      ]
    );
  };

  const captureGeotaggedPhoto = async (photo: GeotaggedPhoto) => {
    if (!photo.location) return photo.uri;
    const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      Image.getSize(photo.uri, (width, height) => resolve({ width, height }), reject);
    });
    batchExportLoaded.current = false;
    batchExportLaidOut.current = false;
    setBatchExportSize(dimensions);
    setBatchExportPhoto(photo);
    const startedAt = Date.now();
    while (!batchExportLoaded.current || !batchExportLaidOut.current) {
      if (Date.now() - startedAt > 15000) throw new Error("Image export timed out");
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const uri = await captureRef(batchExportRef, { format: "jpg", quality: 1, result: "tmpfile" });
    await embedGpsExif(uri, photo.location, photo.timestamp);
    setBatchExportPhoto(null);
    setBatchExportSize(null);
    return uri;
  };

  const handleSaveSelected = async () => {
    const selected = photos.filter((photo) => selectedPhotoIds.has(photo.id));
    if (!selected.length || isBatchProcessing) return;
    setIsBatchProcessing(true);
    setBatchProgress(0);
    const temporaryUris: string[] = [];
    try {
      let permission = await MediaLibrary.requestPermissionsAsync(false, ["photo"]).catch(() => null);
      if (!permission?.granted && permission?.status !== "granted") {
        permission = await LegacyMediaLibrary.requestPermissionsAsync().catch(() => null);
      }
      if (!permission?.granted && permission?.status !== "granted") {
        Alert.alert("Permission denied", "Photo library access is required to save photos.");
        return;
      }
      let saved = 0;
      for (const [index, photo] of selected.entries()) {
        const uri = photo.location ? await captureGeotaggedPhoto(photo) : photo.uri;
        if (uri !== photo.uri) temporaryUris.push(uri);
        const managedUri = await ensurePhotoInAppStorage(uri, "image/jpeg");
        if (managedUri !== uri) temporaryUris.push(uri);
        try {
          if (typeof MediaLibrary.Asset?.create === "function") await MediaLibrary.Asset.create(managedUri);
          else await LegacyMediaLibrary.createAssetAsync(managedUri);
        } catch {
          await LegacyMediaLibrary.saveToLibraryAsync(managedUri);
        }
        saved++;
        setBatchProgress(index + 1);
      }
      Alert.alert("Saved", `${saved} ${saved === 1 ? "photo was" : "photos were"} saved to your device gallery.`);
      exitSelectionMode();
    } catch (error) {
      console.error("Batch save failed:", error);
      Alert.alert("Save failed", "Some selected photos could not be saved.");
    } finally {
      temporaryUris.forEach((uri) => releaseCapture(uri));
      setBatchExportPhoto(null);
      setBatchExportSize(null);
      setIsBatchProcessing(false);
    }
  };

  // Open photo in preview
  const handlePhotoPress = (photo: GeotaggedPhoto) => {
    if (isSelectionMode) {
      togglePhotoSelection(photo.id);
      return;
    }
    setGalleryViewState({ tab: selectedTab, albumId: activeAlbumId });
    router.push({
      pathname: "/preview",
      params: {
        photoId: photo.id,
        uri: photo.uri,
        returnTab: selectedTab,
        returnAlbumId: activeAlbumId ?? "",
      },
    });
  };

  // Pick existing photo from device library
  const handlePickExisting = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
        exif: true,
        legacy: Platform.OS === "android",
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const managedUri = await ensurePhotoInAppStorage(asset.uri, asset.mimeType);
        const timestamp = getExifTimestamp(asset.exif) ?? Date.now();

      let photoLocation = await resolveImportedPhotoLocation(managedUri, asset);
      let photoAddress: string | null | undefined;
      let photoAddressDetails: typeof addressDetails = null;
      if (photoLocation) {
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
          params: {
            photoId: newPhoto.id,
            uri: managedUri,
            returnTab: selectedTab,
            returnAlbumId: activeAlbumId ?? "",
          },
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
            returnTab: selectedTab,
            returnAlbumId: activeAlbumId ?? "",
          },
        });
      }
      }
    } catch (error) {
      console.error("Gallery photo import error:", error);
      Alert.alert("Import failed", "The selected photo could not be copied into GeoTag.");
    }
  };

  // Render an Album Card (Samsung One UI gallery style)
  const renderAlbumCard = ({ item }: { item: AlbumGroup }) => (
    <TouchableOpacity
      className="mb-[10px] h-[40vw] w-1/3 overflow-hidden rounded-[18px] px-[5px]"
      onPress={() => setActiveAlbumId(item.id)}
      activeOpacity={0.8}
    >
      {item.count >= 4 ? (
        <View className="h-full w-full flex-row flex-wrap overflow-hidden rounded-[13px] bg-[#1c1c1e]">
          {item.photos.slice(0, 4).map((photo) => (
            <Image
              key={photo.id}
              source={{ uri: photo.uri }}
              className="h-1/2 w-1/2 border-[1px] border-[#0c0d10]"
              resizeMode="cover"
            />
          ))}
        </View>
      ) : (
        <Image
          source={{ uri: item.coverUri }}
          className="h-full w-full rounded-[13px] bg-[#1c1c1e]"
          resizeMode="cover"
        />
      )}


      {item.badge && (
        <View
          className="absolute right-[7px] top-[7px] rounded-md bg-black/45 p-[3px]"
        >
          <Ionicons name="layers-outline" size={11} color="#ffffff" />
        </View>
      )}


      <View
        className="absolute bottom-0 left-0 right-0 bg-black/65 px-2 py-[7px]"
      >
        <Text
          className="text-[12.5px] font-bold leading-4 text-white"
          numberOfLines={1}
        >
          {item.title}
        </Text>
        <Text
          className="mt-px text-[10.5px] text-[#d1d5db]"
        >
          {item.count}
        </Text>
      </View>
    </TouchableOpacity>
  );

  // Render standard photo grid item
  const renderPhotoItem = ({ item }: { item: GeotaggedPhoto }) => (
    <TouchableOpacity
      className="mb-[10px] aspect-square w-1/3 overflow-hidden rounded-xl px-[5px]"
      onPress={() => handlePhotoPress(item)}
      onLongPress={() => togglePhotoSelection(item.id)}
      delayLongPress={300}
      activeOpacity={0.8}
    >
      <Image
        source={{ uri: item.uri }}
        className="h-full w-full rounded-xl bg-[#1c1c1e]"
        resizeMode="cover"
      />
      {isSelectionMode ? (
        <View className={`absolute right-[9px] top-[9px] h-6 w-6 items-center justify-center rounded-full border ${selectedPhotoIds.has(item.id) ? "border-[#c3d7ff] bg-[#c3d7ff]" : "border-white/70 bg-black/40"}`}>
          {selectedPhotoIds.has(item.id) ? (
            <Ionicons name="checkmark" size={17} color="#101318" />
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );

  return (
    <View className="flex-1 bg-[#0c0d10]">
      {batchExportPhoto && batchExportSize ? (() => {
        const isLandscape = batchExportSize.width > batchExportSize.height;
        const displayScale = Math.min(SCREEN_WIDTH / batchExportSize.width, SCREEN_HEIGHT / batchExportSize.height);
        const displayWidth = batchExportSize.width * displayScale;
        const exportWidth = batchExportSize.width / PixelRatio.get();
        const exportHeight = batchExportSize.height / PixelRatio.get();
        const exportScale = exportWidth / displayWidth;
        const stripHeight = isLandscape ? 130 * exportScale : 0;
        const canvasHeight = exportHeight + stripHeight;
        const overlayWidth = Math.max(80, displayWidth - 32);
        return (
          <View
            ref={batchExportRef}
            className="absolute overflow-hidden"
            style={{ left: 0, top: 0, width: exportWidth, height: canvasHeight, zIndex: -1 }}
            collapsable={false}
            pointerEvents="none"
          >
            {stripHeight > 0 ? <View className="absolute bottom-0 left-0 bg-black" style={{ width: exportWidth, height: stripHeight }} /> : null}
            <Image
              source={{ uri: batchExportPhoto.uri }}
              style={{ position: "absolute", left: 0, top: 0, width: exportWidth, height: exportHeight }}
              resizeMode="stretch"
              onLayout={() => { batchExportLaidOut.current = true; }}
              onLoad={() => { batchExportLoaded.current = true; }}
            />
            {batchExportPhoto.location ? (
              <View
                className="absolute"
                style={{
                  width: overlayWidth,
                  left: (exportWidth - overlayWidth) / 2,
                  bottom: (isLandscape ? 8 : 4) * exportScale + 55 * (exportScale - 1),
                  transform: [{ scale: exportScale }],
                }}
              >
                <GeotagOverlay
                  location={batchExportPhoto.location}
                  address={batchExportPhoto.address}
                  addressDetails={batchExportPhoto.addressDetails}
                  note={batchExportPhoto.note}
                  timestamp={batchExportPhoto.timestamp}
                />
              </View>
            ) : null}
          </View>
        );
      })() : null}
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>

        <View
          className="flex-row items-center justify-between px-4 py-[10px]"
        >

          {isSelectionMode ? (
            <View className="flex-1 flex-row items-center justify-between">
              <View className="flex-row items-center">
                <TouchableOpacity
                  onPress={exitSelectionMode}
                  className="mr-3 h-10 w-10 items-center justify-center"
                  accessibilityRole="button"
                  accessibilityLabel="Cancel selection"
                >
                  <Ionicons name="close" size={24} color="#f0f1f4" />
                </TouchableOpacity>
                <Text className="text-[17px] font-semibold text-white">
                  {isBatchProcessing ? `${batchProgress} / ${selectedPhotoIds.size}` : `${selectedPhotoIds.size} selected`}
                </Text>
              </View>
              <View className="flex-row items-center gap-3">
                <TouchableOpacity onPress={toggleSelectAll} accessibilityRole="button">
                  <Text className="text-[13px] font-semibold text-[#c3d7ff]">
                    {visiblePhotos.length > 0 && visiblePhotos.every((photo) => selectedPhotoIds.has(photo.id))
                      ? "Deselect all"
                      : "Select all"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSaveSelected}
                  disabled={selectedPhotoIds.size === 0 || isBatchProcessing}
                  className="h-10 w-9 items-center justify-center"
                  accessibilityRole="button"
                  accessibilityLabel="Save selected photos to device gallery"
                >
                  {isBatchProcessing ? <ActivityIndicator size="small" color="#c3d7ff" /> : <Ionicons name="download-outline" size={21} color={selectedPhotoIds.size ? "#c3d7ff" : "#686d76"} />}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleDeleteSelected}
                  disabled={selectedPhotoIds.size === 0 || isBatchProcessing}
                  className="h-10 w-10 items-center justify-center"
                  accessibilityRole="button"
                  accessibilityLabel="Delete selected photos"
                >
                  <Ionicons
                    name="trash-outline"
                    size={21}
                    color={selectedPhotoIds.size ? "#ffb4ab" : "#686d76"}
                  />
                </TouchableOpacity>
              </View>
            </View>
          ) : activeAlbum ? (
            <View className="flex-row items-center">
              <TouchableOpacity
                onPress={() => setActiveAlbumId(null)}
                className="mr-[10px] h-[38px] w-[38px] items-center justify-center"
              >
                <Ionicons name="chevron-back" size={22} color="#ffffff" />
              </TouchableOpacity>
              <View>
                <Text
                  className="text-[17px] font-bold text-white"
                >
                  {activeAlbum.title}
                </Text>
                <Text className="text-xs text-[#94a3b8]">
                  {activeAlbum.count} photos
                </Text>
              </View>
            </View>
          ) : isSearching ? (
            <View
              className="mr-[10px] h-10 flex-1 flex-row items-center rounded-[20px] bg-white/10 px-3"
            >
              <Ionicons name="search-outline" size={16} color="#94a3b8" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search city, tag or address..."
                placeholderTextColor="#94a3b8"
                className="ml-2 flex-1 text-[13px] text-white"
                autoFocus
              />
              <TouchableOpacity
                onPress={() => {
                  setIsSearching(false);
                  setSearchQuery("");
                }}
              >
                <Ionicons name="close-outline" size={18} color="#94a3b8" />
              </TouchableOpacity>
            </View>
          ) : (
            <View className="flex-row items-center">
              <TouchableOpacity
                onPress={() => {
                  if (router.canGoBack()) router.back();
                  else router.replace("/");
                }}
                className="mr-1 h-10 w-10 items-center justify-center"
                accessibilityRole="button"
                accessibilityLabel="Back to camera"
              >
                <Ionicons name="chevron-back" size={22} color="#f0f1f4" />
              </TouchableOpacity>
              <View>
                <Text className="text-[24px] font-bold text-[#f0f1f4]">
                  Gallery
                </Text>
              </View>
            </View>
          )}


          {!isSearching && !isSelectionMode && (
            <View className="flex-row items-center gap-[14px]">
              <TouchableOpacity
                onPress={handlePickExisting}
                className="h-10 w-10 items-center justify-center rounded-full bg-[#202227]"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Import photo"
              >
                <Ionicons name="add-circle-outline" size={24} color="#dbe6ff" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsSearching(true)}
                className="h-10 w-10 items-center justify-center rounded-full bg-[#202227]"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Search photos"
              >
                <Ionicons name="search-outline" size={20} color="#ffffff" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push("/privacy")}
                className="h-10 w-10 items-center justify-center rounded-full bg-[#202227]"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Privacy Policy"
              >
                <Ionicons name="information-circle-outline" size={20} color="#dbe6ff" />
              </TouchableOpacity>

            </View>
          )}
        </View>


        {photos.length === 0 && !isLoading ? (
          <View className="flex-1 items-center justify-center px-6">
            <View className="mb-4 h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-white/[0.06]">
              <Ionicons name="camera-outline" size={38} color="#64748b" />
            </View>
            <Text
              className="text-lg font-bold text-white"
            >
              No Geotagged Photos
            </Text>
            <Text
              className="mt-1.5 max-w-[260px] text-center text-[13px] leading-[18px] text-[#94a3b8]"
            >
              Take a photo or import one to add a location and keep it here.
            </Text>

            <View className="mt-[22px] flex-row gap-3">
              <TouchableOpacity
                className="rounded-[14px] bg-white/10 px-[18px] py-3"
                onPress={handlePickExisting}
              >
                <Text className="font-semibold text-white">
                  Import Photo
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                className="rounded-[14px] bg-[#a9c7ff] px-[18px] py-3"
                onPress={() => router.push("/")}
              >
                <Text className="font-bold text-[#151a23]">
                  Open Camera
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : activeAlbum ? (
          <FlatList
            data={filteredAlbumPhotos}
            keyExtractor={(item) => item.id}
            renderItem={renderPhotoItem}
            numColumns={COLUMN_COUNT}
            contentContainerClassName="px-3 mt-4 pb-[110px]"
            ListEmptyComponent={
              <View className="items-center justify-center py-16">
                <Text className="text-sm text-[#94a3b8]">No matching photos in this album.</Text>
              </View>
            }
          />
        ) : isSearching && searchQuery.trim().length > 0 ? (
          <FlatList
            data={filteredPhotos}
            keyExtractor={(item) => item.id}
            renderItem={renderPhotoItem}
            numColumns={COLUMN_COUNT}
            contentContainerClassName="px-3 mt-4 pb-[110px]"
            ListEmptyComponent={
              <View className="items-center justify-center py-16">
                <Text className="text-sm text-[#94a3b8]">No matching photos found.</Text>
              </View>
            }
          />
        ) : selectedTab === "albums" ? (
          <FlatList
            data={albums}
            keyExtractor={(item) => item.id}
            renderItem={renderAlbumCard}
            numColumns={COLUMN_COUNT}
            contentContainerClassName="px-3 mt-4 pb-[110px]"
          />
        ) : (
          <SectionList
            sections={photoDateSections}
            keyExtractor={(row, index) => `${row[0]?.id ?? "empty"}-${index}`}
            renderSectionHeader={({ section }) => (
              <Text className="px-4 pb-2 pt-4 text-[15px] font-semibold text-white">
                {section.title}
              </Text>
            )}
            renderItem={({ item: row }) => (
              <View className="flex-row">
                {row.map((photo) => (
                  <React.Fragment key={photo.id}>{renderPhotoItem({ item: photo })}</React.Fragment>
                ))}
                {row.length < COLUMN_COUNT ? (
                  <View className="w-1/3" />
                ) : null}
                {row.length < COLUMN_COUNT - 1 ? (
                  <View className="w-1/3" />
                ) : null}
              </View>
            )}
            contentContainerClassName="px-3 pb-[110px]"
            stickySectionHeadersEnabled={false}
          />
        )}


        {!isSelectionMode ? <View className="absolute bottom-[22px] left-5 right-5 items-center">
          <View className="flex-row items-center rounded-[36px] border border-white/[0.12] bg-[#202023]/95 px-[14px] py-[7px] shadow-lg">

            <TouchableOpacity
              onPress={() => {
                setActiveAlbumId(null);
                setSelectedTab("pictures");
              }}
              className={`items-center rounded-full px-[14px] py-[5px] ${selectedTab === "pictures" && !activeAlbum ? "bg-[#a9c7ff]/[0.18]" : ""}`}
            >
              <Ionicons
                name={selectedTab === "pictures" ? "images" : "images-outline"}
                size={20}
                color={selectedTab === "pictures" ? "#c3d7ff" : "#94a3b8"}
              />
              <Text className={`mt-0.5 text-[10px] ${selectedTab === "pictures" ? "font-bold text-[#c3d7ff]" : "font-medium text-[#94a3b8]"}`}>
                Pictures
              </Text>
            </TouchableOpacity>


            <TouchableOpacity
              onPress={() => {
                setActiveAlbumId(null);
              setSelectedTab("albums");
              }}
              className={`items-center rounded-full px-4 py-[5px] ${selectedTab === "albums" || activeAlbum ? "bg-[#a9c7ff]/[0.18]" : ""}`}
            >
              <Ionicons
              name="albums-outline"
                size={20}
                color={
                  selectedTab === "albums" || activeAlbum
                  ? "#c3d7ff"
                    : "#94a3b8"
                }
              />
              <Text className={`mt-0.5 text-[10px] ${selectedTab === "albums" || activeAlbum ? "font-bold text-[#c3d7ff]" : "font-medium text-[#94a3b8]"}`}>
                Albums
              </Text>
            </TouchableOpacity>


          </View>
        </View> : null}


      </SafeAreaView>
    </View>
  );
}
