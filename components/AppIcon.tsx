import React from "react";
import { HugeiconsIcon } from "@hugeicons/react-native";
import {
  AddCircleIcon, Album02Icon, ArrowLeft01Icon, ArrowUp01Icon, Camera01Icon,
  CameraRotated01Icon, CheckIcon, Cancel01Icon, Download01Icon, GridViewIcon, Image01Icon,
  InformationCircleIcon, Layers01Icon, Location01Icon, Location02Icon,
  LockOpenIcon, MapsLocation01Icon, PencilEdit01Icon, Search01Icon,
  Share08Icon, Tag01Icon, RefreshCwIcon, Delete02Icon, FlashIcon, FlashOffIcon,
  Image02Icon, Navigation01Icon,
} from "@hugeicons/core-free-icons";

const ICONS = {
  "add-circle-outline": AddCircleIcon,
  "albums-outline": Album02Icon,
  "arrow-up-outline": ArrowUp01Icon,
  "camera-outline": Camera01Icon,
  "camera-reverse-outline": CameraRotated01Icon,
  checkmark: CheckIcon,
  "chevron-back": ArrowLeft01Icon,
  close: Cancel01Icon,
  "close-circle": Cancel01Icon,
  "close-outline": Cancel01Icon,
  "download-outline": Download01Icon,
  "grid-outline": GridViewIcon,
  "images-outline": Image01Icon,
  images: Image02Icon,
  "information-circle-outline": InformationCircleIcon,
  "layers-outline": Layers01Icon,
  location: Location01Icon,
  "location-outline": Location02Icon,
  "map-outline": MapsLocation01Icon,
  "pencil-outline": PencilEdit01Icon,
  "pricetag-outline": Tag01Icon,
  "search-outline": Search01Icon,
  search: Search01Icon,
  "share-social-outline": Share08Icon,
  "trash-outline": Delete02Icon,
  "lock-open-outline": LockOpenIcon,
  "refresh-outline": RefreshCwIcon,
  "flash-outline": FlashIcon,
  "flash-off-outline": FlashOffIcon,
  pin: Location01Icon,
  navigate: Navigation01Icon,
} as const;

type Props = { name: keyof typeof ICONS; size: number; color: string };
export function AppIcon({ name, size, color }: Props) {
  return <HugeiconsIcon icon={ICONS[name]} size={size} color={color} strokeWidth={1.8} />;
}


