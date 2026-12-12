export type GalleryTab = "pictures" | "albums";

export interface GalleryViewState {
  tab: GalleryTab;
  albumId: string | null;
}

let galleryViewState: GalleryViewState = {
  tab: "albums",
  albumId: null,
};

export function getGalleryViewState(): GalleryViewState {
  return galleryViewState;
}

export function setGalleryViewState(state: GalleryViewState): void {
  galleryViewState = state;
}
