import { useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { GeotaggedPhoto } from "@/types";
import {
  deleteManagedPhoto,
  ensurePhotoInAppStorage,
  isManagedPhotoUri,
  isTemporaryPhotoUri,
} from "@/utils/photoFiles";

const STORAGE_KEY = "@geotag_photos";
const migratingUris = new Set<string>();

async function readStoredPhotos(): Promise<GeotaggedPhoto[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const parsed: GeotaggedPhoto[] = JSON.parse(stored);
  return parsed.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * Hook for managing geotagged photos in AsyncStorage
 */
export function useGeotagStorage() {
  const [photos, setPhotos] = useState<GeotaggedPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const migrateCachedPhotos = useCallback(async (snapshot: GeotaggedPhoto[]) => {
    for (const photo of snapshot) {
      if (isManagedPhotoUri(photo.uri) || !isTemporaryPhotoUri(photo.uri) || migratingUris.has(photo.uri)) {
        continue;
      }

      migratingUris.add(photo.uri);
      let managedUri: string | null = null;
      try {
        managedUri = await ensurePhotoInAppStorage(photo.uri);
        const latest = await readStoredPhotos();
        const current = latest.find((item) => item.id === photo.id);
        if (!current || current.uri !== photo.uri) {
          await deleteManagedPhoto(managedUri);
          continue;
        }

        const updated = latest.map((item) =>
          item.id === photo.id ? { ...item, uri: managedUri! } : item
        );
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        if (managedUri) await deleteManagedPhoto(managedUri).catch(() => undefined);
        console.warn("Could not migrate a cached photo into permanent app storage:", error);
      } finally {
        migratingUris.delete(photo.uri);
      }
    }
  }, []);

  // Load photos from storage
  const loadPhotos = useCallback(async () => {
    try {
      const parsed = await readStoredPhotos();
      setPhotos(parsed);
      void migrateCachedPhotos(parsed);
    } catch (error) {
      console.error("Failed to load photos:", error);
    } finally {
      setIsLoading(false);
    }
  }, [migrateCachedPhotos]);

  useFocusEffect(
    useCallback(() => {
      void loadPhotos();
    }, [loadPhotos])
  );

  // Save a new geotagged photo
  const savePhoto = useCallback(
    async (photo: GeotaggedPhoto) => {
      try {
        const existing = await readStoredPhotos();
        const updated = [photo, ...existing.filter((item) => item.id !== photo.id)];
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to save photo:", error);
        throw error;
      }
    },
    []
  );

  // Update an existing photo (e.g., after editing location)
  const updatePhoto = useCallback(
    async (id: string, updates: Partial<GeotaggedPhoto>) => {
      try {
        const existing = await readStoredPhotos();
        const updated = existing.map((p) =>
          p.id === id ? { ...p, ...updates } : p
        );
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to update photo:", error);
        throw error;
      }
    },
    []
  );

  // Delete a photo record
  const deletePhoto = useCallback(
    async (id: string) => {
      try {
        const existing = await readStoredPhotos();
        const updated = existing.filter((p) => p.id !== id);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setPhotos(updated);
      } catch (error) {
        console.error("Failed to delete photo:", error);
        throw error;
      }
    },
    []
  );

  const deletePhotos = useCallback(async (ids: string[]) => {
    try {
      const idsToDelete = new Set(ids);
      const existing = await readStoredPhotos();
      const updated = existing.filter((photo) => !idsToDelete.has(photo.id));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setPhotos(updated);
    } catch (error) {
      console.error("Failed to delete photos:", error);
      throw error;
    }
  }, []);

  // Get the last captured photo
  const lastPhoto = photos.length > 0 ? photos[0] : null;

  return {
    photos,
    lastPhoto,
    isLoading,
    savePhoto,
    updatePhoto,
    deletePhoto,
    deletePhotos,
    refreshPhotos: loadPhotos,
  };
}
