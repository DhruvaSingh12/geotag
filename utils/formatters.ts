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
 * Format coordinates as Lat XX.XXXXXX° Long YY.YYYYYY° (as shown in standard geotags)
 */
export function formatGpsCoordinates(location: GeoLocation): string {
  return `Lat ${location.latitude.toFixed(6)}°  Long ${location.longitude.toFixed(6)}°`;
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
 * Format a timestamp to a readable date/time with GMT offset (e.g. 11/12/2025 12:02 PM GMT +05:30)
 */
export function formatGmtTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (n: number) => n.toString().padStart(2, "0");

  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = pad(date.getMinutes());
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const strHours = pad(hours);

  // Timezone offset in minutes (GMT offset)
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offsetHours = pad(Math.floor(absOffset / 60));
  const offsetMins = pad(absOffset % 60);
  const gmt = `GMT ${sign}${offsetHours}:${offsetMins}`;

  return `${day}/${month}/${year} ${strHours}:${minutes} ${ampm} ${gmt}`;
}

/**
 * Standard date formatter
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
