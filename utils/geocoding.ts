import * as Location from "expo-location";

/**
 * Reverse geocode coordinates to a human-readable address
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<string | null> {
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });

    if (results.length > 0) {
      const place = results[0];
      const parts: string[] = [];

      if (place.name && place.name !== place.street) {
        parts.push(place.name);
      }
      if (place.street) {
        parts.push(place.street);
      }
      if (place.city) {
        parts.push(place.city);
      }
      if (place.region) {
        parts.push(place.region);
      }
      if (place.country) {
        parts.push(place.country);
      }

      // Deduplicate and join
      const unique = [...new Set(parts)];
      return unique.join(", ");
    }

    return null;
  } catch (error) {
    console.warn("Reverse geocoding failed:", error);
    return null;
  }
}

/**
 * Forward geocode an address to coordinates
 */
export async function forwardGeocode(
  address: string
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const results = await Location.geocodeAsync(address);

    if (results.length > 0) {
      return {
        latitude: results[0].latitude,
        longitude: results[0].longitude,
      };
    }

    return null;
  } catch (error) {
    console.warn("Forward geocoding failed:", error);
    return null;
  }
}
