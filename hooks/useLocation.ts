import { useState, useEffect, useRef, useCallback } from "react";
import * as Location from "expo-location";
import { GeoLocation, LocationState } from "@/types";
import { reverseGeocodeDetails } from "@/utils/geocoding";

/**
 * Hook for real-time location tracking with reverse geocoding and custom note
 */
export function useLocation() {
  const [state, setState] = useState<LocationState>({
    location: null,
    address: null,
    addressDetails: null,
    note: "",
    isLoading: true,
    error: null,
  });
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isManualOverride, setIsManualOverride] = useState(false);
  const watchRef = useRef<Location.LocationSubscription | null>(null);

  // Request permission and start watching
  useEffect(() => {
    let mounted = true;

    const startLocationTracking = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!mounted) return;

        if (status !== "granted") {
          setHasPermission(false);
          setState((prev: LocationState) => ({
            ...prev,
            isLoading: false,
            error: "Location permission denied",
          }));
          return;
        }

        setHasPermission(true);

        // Get initial position
        const initialLocation = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (!mounted) return;

        const geo: GeoLocation = {
          latitude: initialLocation.coords.latitude,
          longitude: initialLocation.coords.longitude,
          altitude: initialLocation.coords.altitude,
          accuracy: initialLocation.coords.accuracy,
          heading: initialLocation.coords.heading,
          speed: initialLocation.coords.speed,
        };

        const details = await reverseGeocodeDetails(geo.latitude, geo.longitude);
        if (!mounted) return;

        setState((prev: LocationState) => ({
          ...prev,
          location: geo,
          address: details ? details.fullAddress : null,
          addressDetails: details,
          isLoading: false,
          error: null,
        }));

        // Start watching for location changes
        watchRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 4000,
            distanceInterval: 5,
          },
          async (loc) => {
            if (!mounted) return;
            // Only update coordinates automatically if user hasn't manually overridden
            setState((prev: LocationState) => {
              if (isManualOverride) {
                // Keep heading/accuracy updated if available
                return {
                  ...prev,
                  location: prev.location
                    ? {
                        ...prev.location,
                        heading: loc.coords.heading,
                      }
                    : prev.location,
                };
              }

              const updatedGeo: GeoLocation = {
                latitude: loc.coords.latitude,
                longitude: loc.coords.longitude,
                altitude: loc.coords.altitude,
                accuracy: loc.coords.accuracy,
                heading: loc.coords.heading,
                speed: loc.coords.speed,
              };

              // Schedule reverse geocode asynchronously
              reverseGeocodeDetails(updatedGeo.latitude, updatedGeo.longitude).then(
                (newDetails) => {
                  if (mounted) {
                    setState((current: LocationState) => ({
                      ...current,
                      address: newDetails ? newDetails.fullAddress : current.address,
                      addressDetails: newDetails ?? current.addressDetails,
                    }));
                  }
                }
              );

              return {
                ...prev,
                location: updatedGeo,
                isLoading: false,
                error: null,
              };
            });
          }
        );
      } catch (error) {
        if (!mounted) return;
        setState((prev: LocationState) => ({
          ...prev,
          isLoading: false,
          error: "Failed to get location",
        }));
      }
    };

    startLocationTracking();

    return () => {
      mounted = false;
      if (watchRef.current) {
        watchRef.current.remove();
      }
    };
  }, [isManualOverride]);

  // Manually refresh to live GPS location
  const refreshLocation = useCallback(async () => {
    try {
      setIsManualOverride(false);
      setState((prev: LocationState) => ({ ...prev, isLoading: true }));
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const geo: GeoLocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        altitude: location.coords.altitude,
        accuracy: location.coords.accuracy,
        heading: location.coords.heading,
        speed: location.coords.speed,
      };

      const details = await reverseGeocodeDetails(geo.latitude, geo.longitude);

      setState((prev: LocationState) => ({
        ...prev,
        location: geo,
        address: details ? details.fullAddress : null,
        addressDetails: details,
        isLoading: false,
        error: null,
      }));

      return geo;
    } catch (error) {
      setState((prev: LocationState) => ({
        ...prev,
        isLoading: false,
        error: "Failed to refresh location",
      }));
      return null;
    }
  }, []);

  // Set a custom location and optional note (for manual editing before/during/after)
  const setCustomLocation = useCallback(
    async (latitude: number, longitude: number, note?: string) => {
      setIsManualOverride(true);
      setState((prev: LocationState) => ({ ...prev, isLoading: true }));

      const geo: GeoLocation = {
        latitude,
        longitude,
        altitude: null,
        accuracy: null,
        heading: null,
        speed: null,
      };

      const details = await reverseGeocodeDetails(latitude, longitude);

      setState((prev: LocationState) => ({
        ...prev,
        location: geo,
        address: details ? details.fullAddress : null,
        addressDetails: details,
        note: note !== undefined ? note : prev.note,
        isLoading: false,
        error: null,
      }));
    },
    []
  );

  // Set custom note only
  const setNote = useCallback((note: string) => {
    setState((prev: LocationState) => ({ ...prev, note }));
  }, []);

  return {
    ...state,
    isManualOverride,
    hasPermission,
    refreshLocation,
    setCustomLocation,
    setNote,
  };
}
