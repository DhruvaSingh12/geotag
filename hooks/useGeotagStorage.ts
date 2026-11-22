import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GeotaggedPhoto } from "@/types";

const STORAGE_KEY = "@geotag_photos";

/**
 * Hook for managing geotagged photos in AsyncStorage
 */
export function useGeotagStorage() {
  const [photos, setPhotos] = useState<GeotaggedPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load photos from storage
  useEffect(() => {
    loadPhotos();
  }, []);

  const loadPhotos = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: GeotaggedPhoto[] = JSON.parse(stored);
        // Sort by timestamp descending (newest first)
        parsed.sort((a, b) => b.timestamp - a.timestamp);
        setPhotos(parsed);
      }
    } catch (error) {
      console.error("Failed to load photos:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Save a new geotagged photo
  const savePhoto = useCallback(
    async (photo: GeotaggedPhoto) => {
      try {
        const updated = [photo, ...photos];
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to save photo:", error);
      }
    },
    [photos]
  );

  // Update an existing photo (e.g., after editing location)
  const updatePhoto = useCallback(
    async (id: string, updates: Partial<GeotaggedPhoto>) => {
      try {
        const updated = photos.map((p) =>
          p.id === id ? { ...p, ...updates } : p
        );
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to update photo:", error);
      }
    },
    [photos]
  );

  // Delete a photo record
  const deletePhoto = useCallback(
    async (id: string) => {
      try {
        const updated = photos.filter((p) => p.id !== id);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to delete photo:", error);
      }
    },
    [photos]
  );

  // Get the last captured photo
  const lastPhoto = photos.length > 0 ? photos[0] : null;

  return {
    photos,
    lastPhoto,
    isLoading,
    savePhoto,
    updatePhoto,
    deletePhoto,
    refreshPhotos: loadPhotos,
  };
}
