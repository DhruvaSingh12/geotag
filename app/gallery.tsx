import React from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ArrowLeft, Camera, MapPin, Tag, Plus } from "lucide-react-native";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotaggedPhoto } from "@/types";
import { generateId } from "@/utils/formatters";
import { embedGpsExif } from "@/utils/exif";
import { useLocation } from "@/hooks/useLocation";

const { width } = Dimensions.get("window");
const COLUMN_COUNT = 3;
const ITEM_SIZE = (width - 4) / COLUMN_COUNT;

export default function GalleryScreen() {
  const router = useRouter();
  const { photos, isLoading, savePhoto } = useGeotagStorage();
  const { location, address } = useLocation();

  const handlePhotoPress = (photo: GeotaggedPhoto) => {
    router.push({
      pathname: "/preview",
      params: { photoId: photo.id, uri: photo.uri },
    });
  };

  const handlePickExisting = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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

  const renderItem = ({ item }: { item: GeotaggedPhoto }) => (
    <TouchableOpacity
      style={{ width: ITEM_SIZE, height: ITEM_SIZE }}
      className="p-[1px]"
      onPress={() => handlePhotoPress(item)}
      activeOpacity={0.8}
    >
      <Image
        source={{ uri: item.uri }}
        className="w-full h-full bg-zinc-900"
        resizeMode="cover"
      />
      {/* Geotag Indicator Pill */}
      <View className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/75 backdrop-blur-sm rounded-md px-1.5 py-1">
        <View className="flex-row items-center">
          <MapPin size={9} color="#60a5fa" />
          <Text
            className="text-white text-[9px] ml-1 font-semibold flex-1"
            numberOfLines={1}
          >
            {item.address?.split(",")[0] || "Tagged"}
          </Text>
        </View>
        {item.note ? (
          <View className="flex-row items-center mt-0.5">
            <Tag size={8} color="#93c5fd" />
            <Text
              className="text-blue-300 text-[8px] ml-1 font-medium flex-1"
              numberOfLines={1}
            >
              {item.note}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <View className="flex-1 bg-black">
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-white/10">
          <TouchableOpacity
            className="w-10 h-10 rounded-full bg-white/10 items-center justify-center"
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <ArrowLeft size={20} color="#ffffff" />
          </TouchableOpacity>

          <Text className="text-white text-base font-bold">
            Geotagged Photos ({photos.length})
          </Text>

          <View className="flex-row gap-2">
            <TouchableOpacity
              className="w-10 h-10 rounded-full bg-white/10 items-center justify-center"
              onPress={handlePickExisting}
              activeOpacity={0.7}
            >
              <Plus size={20} color="#ffffff" />
            </TouchableOpacity>

            <TouchableOpacity
              className="w-10 h-10 rounded-full bg-blue-600 items-center justify-center"
              onPress={() => router.push("/")}
              activeOpacity={0.7}
            >
              <Camera size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Gallery Grid or Empty State */}
        {photos.length === 0 && !isLoading ? (
          <View className="flex-1 items-center justify-center px-8">
            <View className="w-20 h-20 rounded-full bg-white/5 items-center justify-center mb-4 border border-white/10">
              <Camera size={36} color="#64748b" />
            </View>
            <Text className="text-white text-lg font-bold">
              No Geotagged Photos
            </Text>
            <Text className="text-gray-400 text-center text-sm mt-1.5 leading-5 max-w-xs">
              Take photos with the camera or import existing photos to add location geotags.
            </Text>

            <View className="flex-row gap-3 mt-6">
              <TouchableOpacity
                className="bg-white/10 rounded-xl px-5 py-3 border border-white/10"
                onPress={handlePickExisting}
                activeOpacity={0.7}
              >
                <Text className="text-white font-medium text-sm">
                  Import Photo
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                className="bg-blue-600 rounded-xl px-5 py-3"
                onPress={() => router.push("/")}
                activeOpacity={0.7}
              >
                <Text className="text-white font-semibold text-sm">
                  Open Camera
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <FlatList
            data={photos}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            numColumns={COLUMN_COUNT}
            contentContainerStyle={{ paddingBottom: 24 }}
          />
        )}
      </SafeAreaView>
    </View>
  );
}
