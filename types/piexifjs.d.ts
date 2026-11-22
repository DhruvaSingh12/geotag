declare module "piexifjs" {
  export const GPSIFD: {
    GPSVersionID: number;
    GPSLatitudeRef: number;
    GPSLatitude: number;
    GPSLongitudeRef: number;
    GPSLongitude: number;
    GPSAltitudeRef: number;
    GPSAltitude: number;
    GPSTimeStamp: number;
    GPSDateStamp: number;
    [key: string]: number;
  };

  export function load(data: string): Record<string, Record<string, any>>;
  export function dump(exifObj: Record<string, any>): string;
  export function insert(exifBytes: string, imageBase64OrDataUri: string): string;
  export function remove(imageBase64OrDataUri: string): string;

  const piexif: {
    GPSIFD: typeof GPSIFD;
    load: typeof load;
    dump: typeof dump;
    insert: typeof insert;
    remove: typeof remove;
  };

  export default piexif;
}
