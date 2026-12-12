import { useState, useEffect, useRef, useCallback } from "react";
import * as Location from "expo-location";
import { GeoLocation, LocationState } from "@/types";
import { reverseGeocodeDetails } from "@/utils/geocoding";

const MIN_GEOCODE_DISTANCE_METERS = 100;
const MIN_GEOCODE_INTERVAL_MS = 15_000;

function distanceBetweenMeters(first: GeoLocation, second: GeoLocation): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(first.latitude)) *
      Math.cos(radians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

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
  const [permissionRefresh, setPermissionRefresh] = useState(0);
  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const lastGeocodedRef = useRef<{ location: GeoLocation; at: number } | null>(null);
  const isManualOverrideRef = useRef(isManualOverride);
  isManualOverrideRef.current = isManualOverride;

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
        lastGeocodedRef.current = { location: geo, at: Date.now() };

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
            if (isManualOverrideRef.current) {
              setState((prev: LocationState) => ({
                ...prev,
                location: prev.location
                  ? { ...prev.location, heading: loc.coords.heading }
                  : prev.location,
              }));
              return;
            }

            const updatedGeo: GeoLocation = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              altitude: loc.coords.altitude,
              accuracy: loc.coords.accuracy,
              heading: loc.coords.heading,
              speed: loc.coords.speed,
            };
            setState((prev: LocationState) => ({
              ...prev,
              location: updatedGeo,
              isLoading: false,
              error: null,
            }));

            const previous = lastGeocodedRef.current;
            const mayGeocode =
              !previous ||
              (Date.now() - previous.at >= MIN_GEOCODE_INTERVAL_MS &&
                distanceBetweenMeters(previous.location, updatedGeo) >=
                  MIN_GEOCODE_DISTANCE_METERS);
            if (!mayGeocode) return;

            lastGeocodedRef.current = { location: updatedGeo, at: Date.now() };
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
  }, [permissionRefresh]);

  const requestLocationPermission = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      const granted = status === "granted";
      setHasPermission(granted);
      if (granted) {
        setState((prev) => ({ ...prev, isLoading: true, error: null }));
        setPermissionRefresh((value) => value + 1);
      }
      return granted;
    } catch {
      setHasPermission(false);
      setState((prev) => ({ ...prev, isLoading: false, error: "Location permission unavailable" }));
      return false;
    }
  }, []);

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
      lastGeocodedRef.current = { location: geo, at: Date.now() };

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
      lastGeocodedRef.current = { location: geo, at: Date.now() };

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
    requestLocationPermission,
    refreshLocation,
    setCustomLocation,
    setNote,
  };
}
