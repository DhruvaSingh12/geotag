export interface AddressDetails {
  fullAddress: string;
  title: string;
  titleWithoutFlag?: string;
  streetAddress: string;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  flag?: string;
  flagUrl?: string;
}

export interface GeotaggedPhoto {
  id: string;
  uri: string;
  timestamp: number;
  location: GeoLocation;
  address?: string;
  addressDetails?: AddressDetails;
  note?: string;
  width?: number;
  height?: number;
  exifStatus?: "embedded" | "failed" | "unsupported";
}

export interface GeoLocation {
  latitude: number;
  longitude: number;
  altitude?: number | null;
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
}

export interface LocationState {
  location: GeoLocation | null;
  address: string | null;
  addressDetails?: AddressDetails | null;
  note: string;
  isLoading: boolean;
  error: string | null;
}

export type CameraFacing = "front" | "back";
export type FlashMode = "off" | "on" | "auto";

export interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
  base64?: string;
}
