import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface CameraControlsProps {
  isCapturing: boolean;
  zoom?: number;
  onSetZoom?: (zoom: number) => void;
  onCapture: () => void;
  onFlipCamera: () => void;
  onOpenLastPhoto: () => void;
  lastPhotoUri?: string | null;
}

export function CameraControls({
  isCapturing,
  zoom = 0,
  onSetZoom,
  onCapture,
  onFlipCamera,
  onOpenLastPhoto,
  lastPhotoUri,
}: CameraControlsProps) {
  return (
    <View className="w-full">
      {/* Samsung-style Lens / Zoom Selector: [ 1x ] [ 2x ] [ 4x ] */}
      {onSetZoom && (
        <View className="flex-row items-center justify-center mb-2">
          <View className="flex-row items-center bg-black/60 backdrop-blur-md rounded-full px-1.5 py-1 border border-white/15 shadow-lg gap-1">
            <TouchableOpacity
              className={`px-3 py-1 rounded-full items-center justify-center ${
                zoom < 0.12 ? "bg-white/25" : "bg-transparent"
              }`}
              onPress={() => onSetZoom(0)}
              activeOpacity={0.7}
            >
              <Text
                className={`text-xs font-bold ${
                  zoom < 0.12 ? "text-yellow-400" : "text-white/80"
                }`}
              >
                1x
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className={`px-3 py-1 rounded-full items-center justify-center ${
                zoom >= 0.12 && zoom < 0.45 ? "bg-white/25" : "bg-transparent"
              }`}
              onPress={() => onSetZoom(0.25)}
              activeOpacity={0.7}
            >
              <Text
                className={`text-xs font-bold ${
                  zoom >= 0.12 && zoom < 0.45 ? "text-yellow-400" : "text-white/80"
                }`}
              >
                2x
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className={`px-3 py-1 rounded-full items-center justify-center ${
                zoom >= 0.45 ? "bg-white/25" : "bg-transparent"
              }`}
              onPress={() => onSetZoom(0.6)}
              activeOpacity={0.7}
            >
              <Text
                className={`text-xs font-bold ${
                  zoom >= 0.45 ? "text-yellow-400" : "text-white/80"
                }`}
              >
                4x
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Clean Stock Camera Bottom Controls: Thumbnail (Left), Shutter (Center), Flip (Right) */}
      <View className="w-full pb-9 pt-1 px-8 flex-row items-center justify-between">
        {/* BOTTOM LEFT: Gallery / Last Photo Thumbnail */}
        <TouchableOpacity
          className="w-14 h-14 rounded-2xl bg-black/40 backdrop-blur-md overflow-hidden border-2 border-white/30 items-center justify-center active:scale-95 shadow-md"
          onPress={onOpenLastPhoto}
          activeOpacity={0.7}
        >
          {lastPhotoUri ? (
            <Image
              source={{ uri: lastPhotoUri }}
              style={{ width: "100%", height: "100%" }}
              resizeMode="cover"
            />
          ) : (
            <View className="w-full h-full items-center justify-center bg-white/10">
              <Ionicons name="images-outline" size={22} color="#cbd5e1" />
            </View>
          )}
        </TouchableOpacity>

        {/* BOTTOM CENTER: Main Shutter Button */}
        <TouchableOpacity
          className="w-20 h-20 rounded-full border-[4px] border-white items-center justify-center active:scale-95 shadow-xl"
          onPress={onCapture}
          disabled={isCapturing}
          activeOpacity={0.8}
        >
          {isCapturing ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <View className="w-[66px] h-[66px] rounded-full bg-white shadow-md" />
          )}
        </TouchableOpacity>

        {/* BOTTOM RIGHT: Flip Camera */}
        <TouchableOpacity
          className="w-14 h-14 rounded-full bg-black/40 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95 shadow-md"
          onPress={onFlipCamera}
          activeOpacity={0.7}
        >
          <Ionicons name="camera-reverse-outline" size={26} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}
