import * as FileSystem from "expo-file-system";
import piexif from "piexifjs";
import { GeoLocation } from "@/types";

/**
 * Convert decimal degrees to EXIF-compatible rational values [degrees, minutes, seconds]
 */
function decimalToDMSRational(decimal: number): [[number, number], [number, number], [number, number]] {
  const absolute = Math.abs(decimal);
  const degrees = Math.floor(absolute);
  const minutesFloat = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = Math.round((minutesFloat - minutes) * 60 * 100);

  return [
    [degrees, 1],
    [minutes, 1],
    [seconds, 100],
  ];
}

/**
 * Embed GPS EXIF metadata into a JPEG image file.
 * Reads the file, inserts GPS EXIF data, and writes it back.
 *
 * @param uri - The file URI of the JPEG image
 * @param location - The GPS coordinates to embed
 * @returns The URI of the geotagged image (same path, overwritten)
 */
export async function embedGpsExif(
  uri: string,
  location: GeoLocation
): Promise<string> {
  try {
    // Read the image file as base64
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const dataUri = `data:image/jpeg;base64,${base64}`;

    // Try to load existing EXIF; create new if none
    let exifObj: Record<string, Record<string, unknown>>;
    try {
      exifObj = piexif.load(dataUri);
    } catch {
      exifObj = { "0th": {}, Exif: {}, GPS: {}, "1st": {} };
    }

    // Build GPS EXIF data
    const gpsIfd: Record<number, unknown> = {};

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
    }

    // Timestamp
    const now = new Date();
    gpsIfd[piexif.GPSIFD.GPSDateStamp] = now
      .toISOString()
      .split("T")[0]
      .replace(/-/g, ":");
    gpsIfd[piexif.GPSIFD.GPSTimeStamp] = [
      [now.getUTCHours(), 1],
      [now.getUTCMinutes(), 1],
      [now.getUTCSeconds(), 1],
    ];

    exifObj.GPS = gpsIfd;

    // Dump the EXIF data and insert it into the image
    const exifBytes = piexif.dump(exifObj);
    const newDataUri = piexif.insert(exifBytes, dataUri);

    // Extract the new base64 data (remove the data URI prefix)
    const newBase64 = newDataUri.replace(/^data:image\/jpeg;base64,/, "");

    // Write the geotagged image back
    await FileSystem.writeAsStringAsync(uri, newBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });

    return uri;
  } catch (error) {
    console.error("Failed to embed GPS EXIF:", error);
    throw error;
  }
}
