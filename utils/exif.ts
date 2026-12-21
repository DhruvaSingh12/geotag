import { File } from "expo-file-system";
import * as LegacyFileSystem from "expo-file-system/legacy";
import * as LegacyMediaLibrary from "expo-media-library/legacy";
import piexif from "piexifjs";
import { GeoLocation } from "@/types";

export function getExifTimestamp(
  exif?: Record<string, unknown> | null
): number | null {
  const value = exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime;
  if (typeof value !== "string") return null;
  const match = value.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const timestamp = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function rationalToNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.includes(",")) {
      const parts = trimmed.split(",").map((part) => rationalToNumber(part));
      if (parts.length >= 3 && parts.slice(0, 3).every((part) => part != null)) {
        return parts[0]! + parts[1]! / 60 + parts[2]! / 3600;
      }
      return null;
    }
    if (trimmed.includes("/")) {
      const [numStr, denStr] = trimmed.split("/");
      const num = Number(numStr);
      const den = Number(denStr);
      return Number.isFinite(num) && Number.isFinite(den) && den !== 0 ? num / den : null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (Array.isArray(value)) {
    if (value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number") {
      return value[1] === 0 ? null : value[0] / value[1];
    }
    if (value.length >= 3) {
      const parts = value.slice(0, 3).map(rationalToNumber);
      if (parts.some((part) => part == null)) return null;
      return parts[0]! + parts[1]! / 60 + parts[2]! / 3600;
    }
  }
  if (value && typeof value === "object" && "numerator" in value && "denominator" in value) {
    const numerator = Number((value as { numerator: unknown }).numerator);
    const denominator = Number((value as { denominator: unknown }).denominator);
    return denominator ? numerator / denominator : null;
  }
  return null;
}

function isUsableGpsCoordinate(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
  // Android's ImagePicker returns (0, 0) when GPS attributes fail double parsing or are redacted.
  if (Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6) return false;
  return true;
}

// Read GPS coordinates from Expo picker EXIF or a file's embedded JPEG EXIF.
export async function getExifLocation(
  uri: string,
  exif?: Record<string, unknown> | null
): Promise<GeoLocation | null> {
  const fromObject = (data: Record<string, unknown>): GeoLocation | null => {
    const latitude = rationalToNumber(data.GPSLatitude);
    const longitude = rationalToNumber(data.GPSLongitude);
    if (latitude == null || longitude == null) return null;
    const latRef = String(data.GPSLatitudeRef ?? "N").toUpperCase();
    const lonRef = String(data.GPSLongitudeRef ?? "E").toUpperCase();
    const signedLatitude = latRef.startsWith("S") ? -Math.abs(latitude) : Math.abs(latitude);
    const signedLongitude = lonRef.startsWith("W") ? -Math.abs(longitude) : Math.abs(longitude);
    if (!isUsableGpsCoordinate(signedLatitude, signedLongitude)) return null;
    return { latitude: signedLatitude, longitude: signedLongitude, altitude: rationalToNumber(data.GPSAltitude) };
  };

  const pickerLocation = exif ? fromObject(exif) : null;
  if (pickerLocation) return pickerLocation;
  try {
    const base64 = await readImageAsBase64(uri);
    if (!base64.startsWith("/9j/")) return null;
    const parsed = piexif.load(`data:image/jpeg;base64,${base64}`);
    const gps: Record<string, unknown> = {};
    for (const [name, tag] of Object.entries(piexif.GPSIFD)) {
      gps[name] = parsed.GPS?.[tag];
    }
    const location = fromObject(gps);
    if (!location) return null;
    const altitudeRef = parsed.GPS?.[piexif.GPSIFD.GPSAltitudeRef];
    if (altitudeRef === 1 && location.altitude != null) location.altitude = -location.altitude;
    return location;
  } catch (error) {
    console.warn("Could not read image GPS EXIF:", error);
    return null;
  }
}

export async function resolveImportedPhotoLocation(
  managedUri: string,
  asset: {
    assetId?: string | null;
    fileName?: string | null;
    width?: number;
    height?: number;
    exif?: Record<string, unknown> | null;
  }
): Promise<GeoLocation | null> {
  const fromExif = await getExifLocation(managedUri, asset.exif);
  if (fromExif) return fromExif;

  try {
    let permission = await LegacyMediaLibrary.getPermissionsAsync(false, ["photo"]).catch(() => null);
    if (!permission?.granted && permission?.status !== "granted") {
      permission = await LegacyMediaLibrary.requestPermissionsAsync(false, ["photo"]).catch(() => null);
    }
    if (!permission?.granted && permission?.status !== "granted") {
      return null;
    }

    let targetAssetId = asset.assetId ?? null;

    // Android's picker often returns assetId: null and strips GPS from the picked copy.
    // Match the original MediaStore asset by EXIF timestamp, filename, or dimensions.
    if (!targetAssetId) {
      const exifTimestamp = getExifTimestamp(asset.exif);
      const queryOptions: LegacyMediaLibrary.AssetsOptions = {
        first: 25,
        mediaType: "photo",
        resolveWithFullInfo: true,
        ...(exifTimestamp
          ? {
              createdAfter: exifTimestamp - 15_000,
              createdBefore: exifTimestamp + 15_000,
            }
          : {}),
      };

      const page = await LegacyMediaLibrary.getAssetsAsync(queryOptions);
      const match =
        page.assets.find((item) => {
          if (asset.fileName && item.filename === asset.fileName) return true;
          if (
            asset.width &&
            asset.height &&
            ((item.width === asset.width && item.height === asset.height) ||
              (item.width === asset.height && item.height === asset.width))
          ) {
            return true;
          }
          return false;
        }) ?? (page.assets.length === 1 ? page.assets[0] : undefined);

      if (match) {
        if (
          match.location &&
          isUsableGpsCoordinate(match.location.latitude, match.location.longitude)
        ) {
          return {
            latitude: match.location.latitude,
            longitude: match.location.longitude,
            altitude: null,
          };
        }
        targetAssetId = match.id;
      }
    }

    if (!targetAssetId) return null;

    const info = await LegacyMediaLibrary.getAssetInfoAsync(targetAssetId);
    if (
      info.location &&
      isUsableGpsCoordinate(info.location.latitude, info.location.longitude)
    ) {
      return {
        latitude: info.location.latitude,
        longitude: info.location.longitude,
        altitude: null,
      };
    }

    if (info.exif && typeof info.exif === "object") {
      return await getExifLocation(
        info.localUri ?? managedUri,
        info.exif as Record<string, unknown>
      );
    }
  } catch (error) {
    console.warn("Could not read GPS location from MediaLibrary asset:", error);
  }

  return null;
}

// Base64 characters lookup table
const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";

// Convert base64 string to a true binary Uint8Array
function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof globalThis.atob === "function") {
    const binaryString = globalThis.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  // Pure JavaScript fallback for environments without atob
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  let bufferLength = cleaned.length * 0.75;
  if (cleaned.endsWith("==")) bufferLength -= 2;
  else if (cleaned.endsWith("=")) bufferLength -= 1;
  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const enc1 = BASE64_CHARS.indexOf(cleaned.charAt(i));
    const enc2 = BASE64_CHARS.indexOf(cleaned.charAt(i + 1));
    const enc3 = BASE64_CHARS.indexOf(cleaned.charAt(i + 2));
    const enc4 = BASE64_CHARS.indexOf(cleaned.charAt(i + 3));
    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;
    bytes[p++] = chr1;
    if (enc3 !== 64 && p < bufferLength) bytes[p++] = chr2;
    if (enc4 !== 64 && p < bufferLength) bytes[p++] = chr3;
  }
  return bytes;
}
// Convert decimal degrees to EXIF-compatible rational values [degrees, minutes, seconds]
function decimalToDMSRational(
  decimal: number
): [[number, number], [number, number], [number, number]] {
  const absolute = Math.abs(decimal);
  let degrees = Math.floor(absolute);
  const minutesFloat = (absolute - degrees) * 60;
  let minutes = Math.floor(minutesFloat);
  let seconds = Math.round((minutesFloat - minutes) * 60 * 1000);
  if (seconds >= 60_000) {
    seconds = 0;
    minutes += 1;
  }
  if (minutes >= 60) {
    minutes = 0;
    degrees += 1;
  }

  return [
    [degrees, 1],
    [minutes, 1],
    [seconds, 1000],
  ];
}
// Read image file content as base64 string using legacy or modern FileSystem API
async function readImageAsBase64(uri: string): Promise<string> {
  try {
    return await LegacyFileSystem.readAsStringAsync(uri, {
      encoding: LegacyFileSystem.EncodingType.Base64,
    });
  } catch (legacyErr) {
    try {
      const file = new File(uri);
      if (file && typeof file.base64 === "function") {
        const base64 = await file.base64();
        if (base64) return base64;
      }
    } catch {
      // ignore
    }
    throw legacyErr;
  }
}
// Write binary bytes back to image file using Base64 encoding
async function writeImageBinary(uri: string, newBase64: string): Promise<void> {
  try {
    await LegacyFileSystem.writeAsStringAsync(uri, newBase64, {
      encoding: LegacyFileSystem.EncodingType.Base64,
    });
  } catch (legacyErr) {
    try {
      const file = new File(uri);
      const binaryBytes = base64ToUint8Array(newBase64);
      if (file && typeof file.write === "function") {
        await file.write(binaryBytes);
        return;
      }
    } catch {
      // ignore
    }
    throw legacyErr;
  }
}
// Embed GPS EXIF metadata into a JPEG image file.
// Reads the file, inserts GPS EXIF data, and writes it back as binary JPEG bytes.
// @param uri - The file URI of the JPEG image
// @param location - The GPS coordinates to embed
// @returns The URI of the geotagged image (same path, overwritten)

export async function embedGpsExif(
  uri: string,
  location: GeoLocation,
  timestamp: number = Date.now()
): Promise<{ uri: string; status: "embedded" | "failed" | "unsupported" }> {
  try {
    // Read the image file as base64
    const base64 = await readImageAsBase64(uri);

    // piexifjs only supports JPEG. Avoid writing a JPEG payload over another image format.
    if (!base64.startsWith("/9j/")) {
      return { uri, status: "unsupported" };
    }

    const dataUri = `data:image/jpeg;base64,${base64}`;

    // Try to load existing EXIF; create new if none
    let exifObj: Record<string, Record<string, unknown>>;
    try {
      exifObj = piexif.load(dataUri);
    } catch {
      exifObj = { "0th": {}, Exif: {}, GPS: {}, "1st": {} };
    }

    if (!exifObj || typeof exifObj !== "object") {
      exifObj = { "0th": {}, Exif: {}, GPS: {}, "1st": {} };
    }

    // Build GPS EXIF data
    const gpsIfd: Record<number, unknown> = { ...exifObj.GPS };

    // Latitude
    gpsIfd[piexif.GPSIFD.GPSLatitudeRef] = location.latitude >= 0 ? "N" : "S";
    gpsIfd[piexif.GPSIFD.GPSLatitude] = decimalToDMSRational(location.latitude);

    // Longitude
    gpsIfd[piexif.GPSIFD.GPSLongitudeRef] =
      location.longitude >= 0 ? "E" : "W";
    gpsIfd[piexif.GPSIFD.GPSLongitude] = decimalToDMSRational(
      location.longitude
    );

    // Altitude (if available)
    if (location.altitude != null) {
      gpsIfd[piexif.GPSIFD.GPSAltitudeRef] = location.altitude >= 0 ? 0 : 1;
      gpsIfd[piexif.GPSIFD.GPSAltitude] = [
        Math.round(Math.abs(location.altitude) * 100),
        100,
      ];
    } else {
      delete gpsIfd[piexif.GPSIFD.GPSAltitudeRef];
      delete gpsIfd[piexif.GPSIFD.GPSAltitude];
    }

    if (location.heading != null) {
      gpsIfd[piexif.GPSIFD.GPSImgDirectionRef] = "T";
      gpsIfd[piexif.GPSIFD.GPSImgDirection] = [
        [Math.round((((location.heading % 360) + 360) % 360) * 100), 100],
      ];
    } else {
      delete gpsIfd[piexif.GPSIFD.GPSImgDirectionRef];
      delete gpsIfd[piexif.GPSIFD.GPSImgDirection];
    }

    // Timestamp
    const capturedAt = new Date(timestamp);
    gpsIfd[piexif.GPSIFD.GPSDateStamp] = capturedAt
      .toISOString()
      .split("T")[0]
      .replace(/-/g, ":");
    gpsIfd[piexif.GPSIFD.GPSTimeStamp] = [
      [capturedAt.getUTCHours(), 1],
      [capturedAt.getUTCMinutes(), 1],
      [capturedAt.getUTCSeconds(), 1],
    ];

    exifObj.GPS = gpsIfd;

    // Dump the EXIF data and insert it into the image
    const exifBytes = piexif.dump(exifObj);
    const newDataUri = piexif.insert(exifBytes, dataUri);

    // Extract the new base64 data (remove the data URI prefix)
    const newBase64 = newDataUri.replace(/^data:image\/jpeg;base64,/, "");

    // Write binary bytes back to disk (NOT text!)
    await writeImageBinary(uri, newBase64);

    return { uri, status: "embedded" };
  } catch (error) {
    console.error("Failed to embed GPS EXIF:", error);
    return { uri, status: "failed" };
  }
}
