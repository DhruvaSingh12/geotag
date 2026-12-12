import * as FileSystem from "expo-file-system/legacy";

const PHOTO_FOLDER = "GeoTag/";
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif"]);

function getExtension(uri: string, mimeType?: string | null): string {
  const mimeExtension = mimeType?.toLowerCase().split("/")[1];
  const normalizedMimeExtension = mimeExtension === "jpeg" ? "jpg" : mimeExtension;
  if (normalizedMimeExtension && ALLOWED_EXTENSIONS.has(normalizedMimeExtension)) {
    return normalizedMimeExtension;
  }

  const cleanUri = uri.split(/[?#]/, 1)[0];
  const extension = cleanUri.match(/\.([a-z\d]{1,5})$/i)?.[1]?.toLowerCase();
  return extension && ALLOWED_EXTENSIONS.has(extension) ? extension : "jpg";
}

function getManagedDirectory(): string {
  if (!FileSystem.documentDirectory) {
    throw new Error("App photo storage is unavailable on this platform.");
  }
  return `${FileSystem.documentDirectory}${PHOTO_FOLDER}`;
}

export function isManagedPhotoUri(uri: string): boolean {
  try {
    return uri.startsWith(getManagedDirectory());
  } catch {
    return false;
  }
}

export function isTemporaryPhotoUri(uri: string): boolean {
  return Boolean(FileSystem.cacheDirectory && uri.startsWith(FileSystem.cacheDirectory));
}

/** Copy a photo into durable app storage, leaving its source untouched. */
export async function ensurePhotoInAppStorage(
  uri: string,
  mimeType?: string | null
): Promise<string> {
  if (isManagedPhotoUri(uri)) return uri;

  const directory = getManagedDirectory();
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

  const extension = getExtension(uri, mimeType);
  const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${extension}`;
  const destination = `${directory}${uniqueName}`;
  await FileSystem.copyAsync({ from: uri, to: destination });
  return destination;
}

/** Delete only app-owned photo copies; never remove a library/source URI. */
export async function deleteManagedPhoto(uri: string): Promise<void> {
  if (!isManagedPhotoUri(uri)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}
