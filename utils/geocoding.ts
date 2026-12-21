import * as Location from "expo-location";
import { AddressDetails } from "@/types";

const REVERSE_GEOCODE_CACHE_MS = 10 * 60 * 1000;
const EMPTY_RESULT_CACHE_MS = 30 * 1000;
const REVERSE_GEOCODE_CACHE_LIMIT = 256;
const reverseGeocodeCache = new Map<
  string,
  { expiresAt: number; value: AddressDetails | null }
>();
const pendingReverseGeocodes = new Map<string, Promise<AddressDetails | null>>();
// Convert ISO country code (e.g. "IN", "US", "FR") to flag emoji
//
export function getCountryFlag(countryCode?: string | null): string {
  if (!countryCode || countryCode.length !== 2) return "";
  const codePoints = countryCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}
// Get country flag image URL from FlagCDN (high-resolution PNG that renders reliably on all devices)
//
export function getCountryFlagUrl(countryCode?: string | null): string | null {
  if (!countryCode || countryCode.length !== 2) return null;
  return `https://flagcdn.com/w80/${countryCode.toLowerCase()}.png`;
}
// Calculate Esri World Imagery satellite tile URL for given lat/lon/zoom
//
export function getSatelliteTileUrl(
  latitude: number,
  longitude: number,
  zoom: number = 16
): string {
  const x = Math.floor(((longitude + 180) / 360) * Math.pow(2, zoom));
  const latRad = (latitude * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
  return `https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`;
}
// Calculate Esri World Street Map tile URL for clean road/street map preview
//
export function getStreetMapTileUrl(
  latitude: number,
  longitude: number,
  zoom: number = 15
): string {
  const x = Math.floor(((longitude + 180) / 360) * Math.pow(2, zoom));
  const latRad = (latitude * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
  return `https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/${zoom}/${y}/${x}`;
}
// Reverse geocode coordinates to structured AddressDetails
//
export async function reverseGeocodeDetails(
  latitude: number,
  longitude: number
): Promise<AddressDetails | null> {
  // Four decimal places (~11 m) absorb GPS jitter while preserving useful street-level detail.
  const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  const cached = reverseGeocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const pending = pendingReverseGeocodes.get(key);
  if (pending) return pending;

  const request = fetchReverseGeocodeDetails(latitude, longitude);
  pendingReverseGeocodes.set(key, request);
  const result = await request;
  pendingReverseGeocodes.delete(key);

  reverseGeocodeCache.set(key, {
    value: result,
    expiresAt: Date.now() + (result ? REVERSE_GEOCODE_CACHE_MS : EMPTY_RESULT_CACHE_MS),
  });
  if (reverseGeocodeCache.size > REVERSE_GEOCODE_CACHE_LIMIT) {
    const oldestKey = reverseGeocodeCache.keys().next().value;
    if (oldestKey) reverseGeocodeCache.delete(oldestKey);
  }
  return result;
}

async function fetchReverseGeocodeFromNominatim(
  latitude: number,
  longitude: number
): Promise<AddressDetails | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
      `&lat=${encodeURIComponent(latitude.toString())}` +
      `&lon=${encodeURIComponent(longitude.toString())}` +
      `&addressdetails=1`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "GeoTagCamera/1.0 (mobile-app)",
        Accept: "application/json",
      },
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      display_name?: string;
      name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city_district?: string;
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state_district?: string;
        state?: string;
        region?: string;
        postcode?: string;
        country?: string;
        country_code?: string;
      };
    };

    const addr = data.address ?? {};
    const countryCode = addr.country_code?.toUpperCase() || undefined;
    const flag = getCountryFlag(countryCode);
    const flagUrl = getCountryFlagUrl(countryCode);

    const cityOrLocality =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.city_district ||
      addr.county ||
      addr.state_district ||
      data.name ||
      "";
    const region = addr.state || addr.region || "";
    const country = addr.country || "";

    const titleParts = [cityOrLocality, region, country].filter(Boolean);
    const titleWithoutFlag = titleParts.join(", ");
    const title = `${titleWithoutFlag}${flag ? ` ${flag}` : ""}`;

    const streetParts: string[] = [];
    if (data.name && data.name !== addr.road && data.name !== cityOrLocality) {
      streetParts.push(data.name);
    }
    if (addr.road) streetParts.push(addr.road);
    if (addr.neighbourhood) streetParts.push(addr.neighbourhood);
    if (addr.suburb && addr.suburb !== cityOrLocality) {
      streetParts.push(addr.suburb);
    }
    if (cityOrLocality) streetParts.push(cityOrLocality);
    if (region && region !== cityOrLocality) streetParts.push(region);
    if (addr.postcode) streetParts.push(addr.postcode);

    const uniqueParts = [...new Set(streetParts.filter(Boolean))];
    const streetAddress =
      uniqueParts.join(", ") || data.display_name || titleWithoutFlag;

    if (!streetAddress && !titleWithoutFlag) return null;

    return {
      fullAddress: streetAddress,
      title: title || streetAddress,
      titleWithoutFlag: titleWithoutFlag || streetAddress,
      streetAddress: streetAddress || title,
      city: cityOrLocality || undefined,
      region: region || undefined,
      country: country || undefined,
      countryCode,
      flag,
      flagUrl: flagUrl || undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchReverseGeocodeDetails(
  latitude: number,
  longitude: number
): Promise<AddressDetails | null> {
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });

    if (results.length > 0) {
      const place = results[0];
      const flag = getCountryFlag(place.isoCountryCode);

      const cityOrLocality =
        place.city || place.subregion || place.district || place.name || "";
      const region = place.region || "";
      const country = place.country || "";

      // Title: "Agra, Uttar Pradesh, India"
      const titleParts = [cityOrLocality, region, country].filter(Boolean);
      const titleWithoutFlag = titleParts.join(", ");
      const flagUrl = getCountryFlagUrl(place.isoCountryCode);
      const title = `${titleWithoutFlag}${flag ? ` ${flag}` : ""}`;

      // Street line: "P.S. Sikandar Pur, Saiyan, Agra, Uttar Pradesh 283125"
      const streetParts: string[] = [];
      if (
        place.name &&
        place.name !== place.street &&
        place.name !== cityOrLocality
      ) {
        streetParts.push(place.name);
      }
      if (place.street) streetParts.push(place.street);
      if (place.district && place.district !== cityOrLocality) {
        streetParts.push(place.district);
      }
      if (cityOrLocality) streetParts.push(cityOrLocality);
      if (region && region !== cityOrLocality) streetParts.push(region);
      if (place.postalCode) streetParts.push(place.postalCode);

      const uniqueParts = [...new Set(streetParts)];
      const streetAddress = uniqueParts.join(", ") || title;

      return {
        fullAddress: streetAddress,
        title: title || streetAddress,
        titleWithoutFlag: titleWithoutFlag || streetAddress,
        streetAddress: streetAddress || title,
        city: cityOrLocality,
        region,
        country,
        countryCode: place.isoCountryCode || undefined,
        flag,
        flagUrl: flagUrl || undefined,
      };
    }

    return fetchReverseGeocodeFromNominatim(latitude, longitude);
  } catch (error) {
    // Native Android Geocoder can be unavailable ("Geocoder is not running"); fall back to OSM Nominatim.
    const fallback = await fetchReverseGeocodeFromNominatim(latitude, longitude);
    if (fallback) return fallback;
    console.warn("Reverse geocode details failed:", error);
    return null;
  }
}
// Reverse geocode coordinates to a human-readable address
//
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<string | null> {
  const details = await reverseGeocodeDetails(latitude, longitude);
  return details ? details.fullAddress : null;
}
// Forward geocode an address to coordinates
//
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

export interface LocationSuggestion {
  latitude: number;
  longitude: number;
  label: string;
  detail: string;
}
// Resolve multiple native geocoder matches for a location search.
export async function searchLocationSuggestions(
  query: string
): Promise<LocationSuggestion[]> {
  try {
    const results = await Location.geocodeAsync(query);
    const unique = results.filter(
      (result, index, all) =>
        all.findIndex(
          (candidate) =>
            candidate.latitude === result.latitude &&
            candidate.longitude === result.longitude
        ) === index
    );

    return Promise.all(
      unique.slice(0, 5).map(async ({ latitude, longitude }) => {
        const address = await reverseGeocodeDetails(latitude, longitude);
        return {
          latitude,
          longitude,
          label: address?.titleWithoutFlag || address?.fullAddress || query,
          detail:
            address?.streetAddress ||
            `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        };
      })
    );
  } catch (error) {
    console.warn("Location suggestions failed:", error);
    return [];
  }
}
