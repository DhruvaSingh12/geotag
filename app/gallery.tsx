import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  TextInput,
  Modal,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotaggedPhoto } from "@/types";
import { generateId } from "@/utils/formatters";
import { embedGpsExif } from "@/utils/exif";
import { useLocation } from "@/hooks/useLocation";

const { width } = Dimensions.get("window");
const COLUMN_COUNT = 3;
const HORIZONTAL_PADDING = 12;
const GAP = 10;
const ITEM_WIDTH =
  (width - HORIZONTAL_PADDING * 2 - GAP * (COLUMN_COUNT - 1)) / COLUMN_COUNT;
const ITEM_HEIGHT = Math.round(ITEM_WIDTH * 1.35);

interface AlbumGroup {
  id: string;
  title: string;
  count: number;
  coverUri: string;
  photos: GeotaggedPhoto[];
  badge?: boolean;
}

type TabType = "pictures" | "albums" | "collections";

export default function GalleryScreen() {
  const router = useRouter();
  const { photos, isLoading, savePhoto } = useGeotagStorage();
  const { location, address, addressDetails } = useLocation();

  const [selectedTab, setSelectedTab] = useState<TabType>("albums");
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showMenu, setShowMenu] = useState(false);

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

    // 2. Camera album (all photos taken via camera)
    result.push({
      id: "camera",
      title: "Camera",
      count: sorted.length,
      coverUri: sorted[0].uri,
      photos: sorted,
    });

    // 3. Group by City / Locality (e.g. Modinagar, Agra, etc.)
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

    // 4. Group by custom note/tag if available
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
  const filteredPhotos = useMemo(() => {
    if (!searchQuery.trim()) return photos;
    const q = searchQuery.toLowerCase();
    return photos.filter(
      (p) =>
        p.address?.toLowerCase().includes(q) ||
        p.addressDetails?.city?.toLowerCase().includes(q) ||
        p.addressDetails?.title?.toLowerCase().includes(q) ||
        p.note?.toLowerCase().includes(q)
    );
  }, [photos, searchQuery]);

  // Active album details if one is selected
  const activeAlbum = useMemo(() => {
    if (!activeAlbumId) return null;
    return albums.find((a) => a.id === activeAlbumId) || null;
  }, [albums, activeAlbumId]);

  // Open photo in preview
  const handlePhotoPress = (photo: GeotaggedPhoto) => {
    router.push({
      pathname: "/preview",
      params: { photoId: photo.id, uri: photo.uri },
    });
  };

  // Pick existing photo from device library
  const handlePickExisting = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.9,
      exif: true,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];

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
  };

  // Render an Album Card (Samsung One UI gallery style)
  const renderAlbumCard = ({ item }: { item: AlbumGroup }) => (
    <TouchableOpacity
      style={{
        width: ITEM_WIDTH,
        height: ITEM_HEIGHT,
        marginBottom: GAP,
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: "#1c1c1e",
      }}
      onPress={() => setActiveAlbumId(item.id)}
      activeOpacity={0.8}
    >
      <Image
        source={{ uri: item.coverUri }}
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
      />

      {/* Top right icon badge if multi-photo or tagged */}
      {item.badge && (
        <View
          style={{
            position: "absolute",
            top: 7,
            right: 7,
            backgroundColor: "rgba(0,0,0,0.45)",
            borderRadius: 6,
            padding: 3,
          }}
        >
          <Ionicons name="layers-outline" size={11} color="#ffffff" />
        </View>
      )}

      {/* Bottom gradient / dark scrim for text legibility */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 8,
          paddingVertical: 7,
          backgroundColor: "rgba(0,0,0,0.65)",
        }}
      >
        <Text
          style={{
            color: "#ffffff",
            fontSize: 12.5,
            fontWeight: "700",
            lineHeight: 16,
          }}
          numberOfLines={1}
        >
          {item.title}
        </Text>
        <Text
          style={{
            color: "#d1d5db",
            fontSize: 10.5,
            fontWeight: "400",
            marginTop: 1,
          }}
        >
          {item.count}
        </Text>
      </View>
    </TouchableOpacity>
  );

  // Render standard photo grid item
  const renderPhotoItem = ({ item }: { item: GeotaggedPhoto }) => (
    <TouchableOpacity
      style={{
        width: ITEM_WIDTH,
        height: ITEM_WIDTH,
        marginBottom: GAP,
        borderRadius: 12,
        overflow: "hidden",
        backgroundColor: "#1c1c1e",
      }}
      onPress={() => handlePhotoPress(item)}
      activeOpacity={0.8}
    >
      <Image
        source={{ uri: item.uri }}
        style={{ width: "100%", height: "100%" }}
        resizeMode="cover"
      />
      {/* Small location pill on photo */}
      <View
        style={{
          position: "absolute",
          bottom: 4,
          left: 4,
          right: 4,
          backgroundColor: "rgba(0,0,0,0.7)",
          borderRadius: 6,
          paddingHorizontal: 5,
          paddingVertical: 2,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Ionicons name="location-sharp" size={9} color="#60a5fa" />
        <Text
          style={{
            color: "#ffffff",
            fontSize: 9,
            fontWeight: "600",
            marginLeft: 3,
            flex: 1,
          }}
          numberOfLines={1}
        >
          {item.addressDetails?.city || item.address?.split(",")[0] || "Tagged"}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        {/* Top Header Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingVertical: 10,
          }}
        >
          {/* Left Title / Back */}
          {activeAlbum ? (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <TouchableOpacity
                onPress={() => setActiveAlbumId(null)}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: "rgba(255,255,255,0.1)",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="chevron-back" size={22} color="#ffffff" />
              </TouchableOpacity>
              <View>
                <Text
                  style={{ color: "#ffffff", fontSize: 17, fontWeight: "700" }}
                >
                  {activeAlbum.title}
                </Text>
                <Text style={{ color: "#94a3b8", fontSize: 12 }}>
                  {activeAlbum.count} photos
                </Text>
              </View>
            </View>
          ) : isSearching ? (
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "rgba(255,255,255,0.1)",
                borderRadius: 20,
                paddingHorizontal: 12,
                height: 40,
                marginRight: 10,
              }}
            >
              <Ionicons name="search-outline" size={16} color="#94a3b8" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search city, tag or address..."
                placeholderTextColor="#94a3b8"
                style={{
                  flex: 1,
                  color: "#ffffff",
                  fontSize: 13,
                  marginLeft: 8,
                }}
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
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: "rgba(255,255,255,0.1)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="chevron-back" size={22} color="#ffffff" />
            </TouchableOpacity>
          )}

          {/* Right Header Action Icons (+, Search, More) */}
          {!isSearching && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <TouchableOpacity
                onPress={handlePickExisting}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="add" size={24} color="#ffffff" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsSearching(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="search-outline" size={20} color="#ffffff" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowMenu(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color="#ffffff" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Section Header: "Essential albums" + "View all" (when on Albums tab) */}
        {!activeAlbum && !isSearching && selectedTab === "albums" && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: 14,
            }}
          >
            <Text
              style={{
                color: "#ffffff",
                fontSize: 18,
                fontWeight: "700",
                letterSpacing: -0.3,
              }}
            >
              Essential albums
            </Text>
            <TouchableOpacity onPress={() => setSelectedTab("pictures")}>
              <Text
                style={{
                  color: "#3b82f6",
                  fontSize: 13,
                  fontWeight: "600",
                }}
              >
                View all
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Content Area */}
        {photos.length === 0 && !isLoading ? (
          /* Empty State */
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 24,
            }}
          >
            <View
              style={{
                width: 80,
                height: 80,
                borderRadius: 40,
                backgroundColor: "rgba(255,255,255,0.06)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.1)",
              }}
            >
              <Ionicons name="camera-outline" size={38} color="#64748b" />
            </View>
            <Text
              style={{ color: "#ffffff", fontSize: 18, fontWeight: "700" }}
            >
              No Geotagged Photos
            </Text>
            <Text
              style={{
                color: "#94a3b8",
                textAlign: "center",
                fontSize: 13,
                marginTop: 6,
                lineHeight: 18,
                maxWidth: 260,
              }}
            >
              Click photos with camera or import photos to build your geotagged albums.
            </Text>

            <View style={{ flexDirection: "row", gap: 12, marginTop: 22 }}>
              <TouchableOpacity
                style={{
                  backgroundColor: "rgba(255,255,255,0.1)",
                  borderRadius: 14,
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                }}
                onPress={handlePickExisting}
              >
                <Text style={{ color: "#ffffff", fontWeight: "600" }}>
                  Import Photo
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  backgroundColor: "#2563eb",
                  borderRadius: 14,
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                }}
                onPress={() => router.push("/")}
              >
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>
                  Open Camera
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : activeAlbum ? (
          /* Single Album Photo Grid */
          <FlatList
            data={activeAlbum.photos}
            keyExtractor={(item) => item.id}
            renderItem={renderPhotoItem}
            numColumns={COLUMN_COUNT}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{
              paddingHorizontal: HORIZONTAL_PADDING,
              paddingBottom: 110,
            }}
          />
        ) : selectedTab === "albums" ? (
          /* Albums Grid (Matching Screenshot) */
          <FlatList
            data={albums}
            keyExtractor={(item) => item.id}
            renderItem={renderAlbumCard}
            numColumns={COLUMN_COUNT}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{
              paddingHorizontal: HORIZONTAL_PADDING,
              paddingBottom: 110,
            }}
          />
        ) : selectedTab === "pictures" ? (
          /* Pictures Grid (All Photos Chronological) */
          <FlatList
            data={filteredPhotos}
            keyExtractor={(item) => item.id}
            renderItem={renderPhotoItem}
            numColumns={COLUMN_COUNT}
            columnWrapperStyle={{ gap: GAP }}
            contentContainerStyle={{
              paddingHorizontal: HORIZONTAL_PADDING,
              paddingBottom: 110,
            }}
          />
        ) : (
          /* Collections Tab (Grouped by Tags / Locations) */
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: HORIZONTAL_PADDING,
              paddingBottom: 110,
            }}
          >
            {albums
              .filter((a) => a.id.startsWith("loc_") || a.id.startsWith("tag_"))
              .map((col) => (
                <TouchableOpacity
                  key={col.id}
                  onPress={() => setActiveAlbumId(col.id)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    backgroundColor: "#18181b",
                    borderRadius: 16,
                    padding: 10,
                    marginBottom: 10,
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.08)",
                  }}
                >
                  <Image
                    source={{ uri: col.coverUri }}
                    style={{ width: 60, height: 60, borderRadius: 12 }}
                    resizeMode="cover"
                  />
                  <View style={{ marginLeft: 14, flex: 1 }}>
                    <Text
                      style={{
                        color: "#ffffff",
                        fontSize: 15,
                        fontWeight: "700",
                      }}
                    >
                      {col.title}
                    </Text>
                    <Text
                      style={{
                        color: "#94a3b8",
                        fontSize: 12,
                        marginTop: 2,
                      }}
                    >
                      {col.count} geotagged {col.count === 1 ? "photo" : "photos"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
          </ScrollView>
        )}

        {/* Floating Bottom Navigation Pill (Samsung One UI style) */}
        <View
          style={{
            position: "absolute",
            bottom: 22,
            left: 20,
            right: 20,
            alignItems: "center",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "rgba(32, 32, 35, 0.94)",
              borderRadius: 36,
              paddingVertical: 7,
              paddingHorizontal: 14,
              borderWidth: 1,
              borderColor: "rgba(255, 255, 255, 0.12)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.4,
              shadowRadius: 10,
              elevation: 8,
            }}
          >
            {/* 1. Pictures Tab */}
            <TouchableOpacity
              onPress={() => {
                setActiveAlbumId(null);
                setSelectedTab("pictures");
              }}
              style={{
                alignItems: "center",
                paddingHorizontal: 14,
                paddingVertical: 5,
                borderRadius: 20,
                backgroundColor:
                  selectedTab === "pictures" && !activeAlbum
                    ? "rgba(255, 255, 255, 0.16)"
                    : "transparent",
              }}
            >
              <Ionicons
                name={selectedTab === "pictures" ? "images" : "images-outline"}
                size={20}
                color={selectedTab === "pictures" ? "#ffffff" : "#94a3b8"}
              />
              <Text
                style={{
                  color: selectedTab === "pictures" ? "#ffffff" : "#94a3b8",
                  fontSize: 10,
                  fontWeight: selectedTab === "pictures" ? "700" : "500",
                  marginTop: 2,
                }}
              >
                Pictures
              </Text>
            </TouchableOpacity>

            {/* 2. Albums Tab (Active Pill Highlight) */}
            <TouchableOpacity
              onPress={() => {
                setActiveAlbumId(null);
                setSelectedTab("albums");
              }}
              style={{
                alignItems: "center",
                paddingHorizontal: 16,
                paddingVertical: 5,
                borderRadius: 20,
                backgroundColor:
                  selectedTab === "albums" || activeAlbum
                    ? "rgba(255, 255, 255, 0.18)"
                    : "transparent",
              }}
            >
              <Ionicons
                name={selectedTab === "albums" || activeAlbum ? "albums" : "albums-outline"}
                size={20}
                color={
                  selectedTab === "albums" || activeAlbum
                    ? "#ffffff"
                    : "#94a3b8"
                }
              />
              <Text
                style={{
                  color:
                    selectedTab === "albums" || activeAlbum
                      ? "#ffffff"
                      : "#94a3b8",
                  fontSize: 10,
                  fontWeight:
                    selectedTab === "albums" || activeAlbum ? "700" : "500",
                  marginTop: 2,
                }}
              >
                Albums
              </Text>
            </TouchableOpacity>

            {/* 3. Collections Tab */}
            <TouchableOpacity
              onPress={() => {
                setActiveAlbumId(null);
                setSelectedTab("collections");
              }}
              style={{
                alignItems: "center",
                paddingHorizontal: 14,
                paddingVertical: 5,
                borderRadius: 20,
                backgroundColor:
                  selectedTab === "collections" && !activeAlbum
                    ? "rgba(255, 255, 255, 0.16)"
                    : "transparent",
              }}
            >
              <Ionicons
                name={selectedTab === "collections" ? "bookmark" : "bookmark-outline"}
                size={20}
                color={selectedTab === "collections" ? "#ffffff" : "#94a3b8"}
              />
              <Text
                style={{
                  color: selectedTab === "collections" ? "#ffffff" : "#94a3b8",
                  fontSize: 10,
                  fontWeight: selectedTab === "collections" ? "700" : "500",
                  marginTop: 2,
                }}
              >
                Collections
              </Text>
            </TouchableOpacity>

            {/* 4. Menu Tab */}
            <TouchableOpacity
              onPress={() => setShowMenu(true)}
              style={{
                alignItems: "center",
                paddingHorizontal: 14,
                paddingVertical: 5,
                borderRadius: 20,
              }}
            >
              <Ionicons name="menu-outline" size={20} color="#94a3b8" />
              <Text
                style={{
                  color: "#94a3b8",
                  fontSize: 10,
                  fontWeight: "500",
                  marginTop: 2,
                }}
              >
                Menu
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Menu Sheet Modal */}
        <Modal
          visible={showMenu}
          transparent
          animationType="fade"
          onRequestClose={() => setShowMenu(false)}
        >
          <TouchableOpacity
            style={{
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.6)",
              justifyContent: "flex-end",
            }}
            activeOpacity={1}
            onPress={() => setShowMenu(false)}
          >
            <View
              style={{
                backgroundColor: "#202024",
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                padding: 20,
                borderTopWidth: 1,
                borderColor: "rgba(255,255,255,0.1)",
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: "rgba(255,255,255,0.3)",
                  alignSelf: "center",
                  marginBottom: 16,
                }}
              />
              <Text
                style={{
                  color: "#ffffff",
                  fontSize: 17,
                  fontWeight: "700",
                  marginBottom: 16,
                }}
              >
                Gallery Options
              </Text>

              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                }}
                onPress={() => {
                  setShowMenu(false);
                  router.push("/");
                }}
              >
                <Ionicons name="camera-outline" size={20} color="#60a5fa" />
                <Text
                  style={{
                    color: "#ffffff",
                    fontSize: 15,
                    marginLeft: 14,
                    fontWeight: "600",
                  }}
                >
                  Open Camera
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                }}
                onPress={() => {
                  setShowMenu(false);
                  handlePickExisting();
                }}
              >
                <Ionicons name="add-circle-outline" size={20} color="#34d399" />
                <Text
                  style={{
                    color: "#ffffff",
                    fontSize: 15,
                    marginLeft: 14,
                    fontWeight: "600",
                  }}
                >
                  Import Photo & Add Geotag
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                }}
                onPress={() => {
                  setShowMenu(false);
                  setSelectedTab("collections");
                }}
              >
                <Ionicons name="location-outline" size={20} color="#f59e0b" />
                <Text
                  style={{
                    color: "#ffffff",
                    fontSize: 15,
                    marginLeft: 14,
                    fontWeight: "600",
                  }}
                >
                  View Locations & Tags
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
