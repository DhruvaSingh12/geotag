import { GeoLocation } from "@/types";

/**
 * Format coordinates as degrees, minutes, seconds (DMS)
 */
export function toDMS(decimal: number, isLat: boolean): string {
  const absolute = Math.abs(decimal);
  const degrees = Math.floor(absolute);
  const minutesNotTruncated = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesNotTruncated);
  const seconds = ((minutesNotTruncated - minutes) * 60).toFixed(1);

  const direction = isLat
    ? decimal >= 0
      ? "N"
      : "S"
    : decimal >= 0
      ? "E"
      : "W";

  return `${degrees}°${minutes}'${seconds}"${direction}`;
}

/**
 * Format coordinates as a readable string
 */
export function formatCoordinates(location: GeoLocation): string {
  return `${toDMS(location.latitude, true)}  ${toDMS(location.longitude, false)}`;
}

/**
 * Format coordinates as simple decimal
 */
export function formatDecimal(location: GeoLocation): string {
  return `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`;
}

/**
 * Format altitude
 */
export function formatAltitude(altitude: number | null | undefined): string {
  if (altitude == null) return "";
  return `${Math.round(altitude)}m`;
}

/**
 * Format accuracy
 */
export function formatAccuracy(accuracy: number | null | undefined): string {
  if (accuracy == null) return "";
  return `±${Math.round(accuracy)}m`;
}

/**
 * Format a timestamp to a readable date/time
 */
export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Generate a unique ID
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}
