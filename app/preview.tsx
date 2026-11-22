import React, { useState, useRef } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as MediaLibrary from "expo-media-library";
import { captureRef } from "react-native-view-shot";
import {
  ArrowLeft,
  Share2,
  Download,
  Trash2,
  Edit3,
  ExternalLink,
} from "lucide-react-native";

import { useGeotagStorage } from "@/hooks/useGeotagStorage";
import { GeotagOverlay } from "@/components/GeotagOverlay";
import { LocationEditor } from "@/components/LocationEditor";
import { embedGpsExif } from "@/utils/exif";
import { reverseGeocode } from "@/utils/geocoding";
import { GeoLocation } from "@/types";

export default function PreviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    photoId?: string;
    uri: string;
    needsLocation?: string;
  }>();

  const { photos, updatePhoto, deletePhoto } = useGeotagStorage();
  const currentPhoto = photos.find((p) => p.id === params.photoId);

  const [location, setLocation] = useState<GeoLocation | null>(
    currentPhoto?.location ?? null
  );
  const [address, setAddress] = useState<string | null>(
    currentPhoto?.address ?? null
  );
  const [note, setNote] = useState<string | null>(
    currentPhoto?.note ?? null
  );
  const [showLocationEditor, setShowLocationEditor] = useState(
    params.needsLocation === "true"
  );
  const [isSaving, setIsSaving] = useState(false);

  // ViewShot ref to stamp geotag visually onto exported image
  const photoContainerRef = useRef<View>(null);

  // Open location in Google Maps / Apple Maps
  const handleOpenInMaps = () => {
    if (!location) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
    Linking.openURL(url).catch(() => {
      Alert.alert("Error", "Unable to open maps.");
    });
  };

  // Save photo to device's photo library (captures with visual geotag stamp)
  const handleSaveToGallery = async () => {
    try {
      setIsSaving(true);
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Denied",
          "Media library permission is required to save photos."
        );
        return;
      }

      let saveUri = params.uri;

      // Capture stamped photo if possible
      try {
        if (photoContainerRef.current) {
          const stampedUri = await captureRef(photoContainerRef, {
            format: "jpg",
            quality: 0.95,
          });
          if (stampedUri) {
            saveUri = stampedUri;
          }
        }
      } catch (e) {
        console.warn("Could not capture stamped view, saving original:", e);
      }

      // Re-embed EXIF if location exists
      if (location) {
        try {
          await embedGpsExif(saveUri, location);
        } catch {
          // ignore
        }
      }

      await MediaLibrary.saveToLibraryAsync(saveUri);
      Alert.alert("Saved!", "Geotagged photo saved to your gallery.");
    } catch (error) {
      console.error("Save to gallery error:", error);
      Alert.alert("Error", "Failed to save photo to library.");
    } finally {
      setIsSaving(false);
    }
  };

  // Share photo
  const handleShare = async () => {
    try {
      let shareUri = params.uri;
      try {
        if (photoContainerRef.current) {
          const stampedUri = await captureRef(photoContainerRef, {
            format: "jpg",
            quality: 0.9,
          });
          if (stampedUri) {
            shareUri = stampedUri;
          }
        }
      } catch {
        // fallback to original
      }

      const mapLink = location
        ? `\nMap: https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`
        : "";

      const message = `${note ? `[${note}] ` : ""}${
        address || "Geotagged Photo"
      }${mapLink}`;

      await Share.share({
        url: shareUri,
        message,
      });
    } catch {
      // ignore
    }
  };

  // Delete photo
  const handleDelete = () => {
    Alert.alert("Delete Photo", "Are you sure you want to delete this geotagged photo?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (params.photoId) {
            await deletePhoto(params.photoId);
          }
          router.back();
        },
      },
    ]);
  };

  // Save updated location or note after capture
  const handleUpdateLocation = async (lat: number, lon: number, newNote?: string) => {
    const newLocation: GeoLocation = {
      latitude: lat,
      longitude: lon,
      altitude: location?.altitude ?? null,
      heading: location?.heading ?? null,
      accuracy: null,
    };

    setLocation(newLocation);
    if (newNote !== undefined) {
      setNote(newNote || null);
    }

    const newAddress = await reverseGeocode(lat, lon);
    setAddress(newAddress);

    // Re-embed EXIF
    try {
      await embedGpsExif(params.uri, newLocation);
    } catch {
      // ignore
    }

    // Update in persistent storage
    if (params.photoId) {
      await updatePhoto(params.photoId, {
        location: newLocation,
        address: newAddress ?? undefined,
        note: newNote !== undefined ? newNote : (note ?? undefined),
      });
    }

    setShowLocationEditor(false);
  };

  return (
    <View className="flex-1 bg-black">
      {/* Photo Container for Visual Stamping */}
      <View
        ref={photoContainerRef}
        collapsable={false}
        className="flex-1 bg-black justify-center items-center overflow-hidden"
      >
        <Image
          source={{ uri: params.uri }}
          className="w-full h-full"
          resizeMode="contain"
        />

        {/* Visual Geotag Stamp beneath / over photo */}
        {location && (
          <View className="absolute bottom-24 left-4 right-4">
            <GeotagOverlay
              location={location}
              address={address}
              note={note}
              timestamp={currentPhoto?.timestamp ?? Date.now()}
            />
          </View>
        )}
      </View>

      {/* Top action bar */}
      <SafeAreaView
        className="absolute top-0 left-0 right-0 flex-row items-center justify-between px-4 pt-2 z-20"
        edges={["top"]}
      >
        <TouchableOpacity
          className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <ArrowLeft size={22} color="#ffffff" />
        </TouchableOpacity>

        <View className="flex-row items-center gap-2.5">
          {/* Open in Maps */}
          {location && (
            <TouchableOpacity
              className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
              onPress={handleOpenInMaps}
              activeOpacity={0.7}
            >
              <ExternalLink size={19} color="#60a5fa" />
            </TouchableOpacity>
          )}

          {/* Edit Location / Note */}
          <TouchableOpacity
            className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
            onPress={() => setShowLocationEditor(true)}
            activeOpacity={0.7}
          >
            <Edit3 size={19} color="#ffffff" />
          </TouchableOpacity>

          {/* Share */}
          <TouchableOpacity
            className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
            onPress={handleShare}
            activeOpacity={0.7}
          >
            <Share2 size={19} color="#ffffff" />
          </TouchableOpacity>

          {/* Delete */}
          {params.photoId && (
            <TouchableOpacity
              className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
              onPress={handleDelete}
              activeOpacity={0.7}
            >
              <Trash2 size={19} color="#f87171" />
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>

      {/* Bottom Save Action Bar */}
      <SafeAreaView
        className="absolute bottom-0 left-0 right-0 px-6 pb-6 z-20"
        edges={["bottom"]}
      >
        <TouchableOpacity
          className="flex-row items-center justify-center bg-blue-600 rounded-2xl py-4 shadow-xl active:opacity-90"
          onPress={handleSaveToGallery}
          disabled={isSaving}
          activeOpacity={0.8}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Download size={20} color="#ffffff" />
          )}
          <Text className="text-white font-bold text-base ml-2">
            {isSaving ? "Saving to Gallery..." : "Save to Gallery"}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>

      {/* Edit Location / Note Modal */}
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
          onSave={handleUpdateLocation}
          onUseCurrentLocation={() => {}}
          onClose={() => setShowLocationEditor(false)}
        />
      </Modal>
    </View>
  );
}
