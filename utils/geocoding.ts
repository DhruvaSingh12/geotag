import * as Location from "expo-location";
import { AddressDetails } from "@/types";

/**
 * Convert ISO country code (e.g. "IN", "US", "FR") to flag emoji
 */
export function getCountryFlag(countryCode?: string | null): string {
  if (!countryCode || countryCode.length !== 2) return "";
  const codePoints = countryCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

/**
 * Get country flag image URL from FlagCDN (high-resolution PNG that renders reliably on all devices)
 */
export function getCountryFlagUrl(countryCode?: string | null): string | null {
  if (!countryCode || countryCode.length !== 2) return null;
  return `https://flagcdn.com/w80/${countryCode.toLowerCase()}.png`;
}

/**
 * Calculate Esri World Imagery satellite tile URL for given lat/lon/zoom
 */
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

/**
 * Calculate Esri World Street Map tile URL for clean road/street map preview
 */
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

/**
 * Reverse geocode coordinates to structured AddressDetails
 */
export async function reverseGeocodeDetails(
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

    return null;
  } catch (error) {
    console.warn("Reverse geocode details failed:", error);
    return null;
  }
}

/**
 * Reverse geocode coordinates to a human-readable address
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<string | null> {
  const details = await reverseGeocodeDetails(latitude, longitude);
  return details ? details.fullAddress : null;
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
