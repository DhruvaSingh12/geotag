import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from "react-native";
import {
  Zap,
  ZapOff,
  SwitchCamera,
  Grid3X3,
  Image as ImageIcon,
  Tag,
} from "lucide-react-native";
import { FlashMode, CameraFacing } from "@/types";

interface CameraControlsProps {
  flashMode: FlashMode;
  facing: CameraFacing;
  showGrid: boolean;
  isCapturing: boolean;
  onCapture: () => void;
  onFlipCamera: () => void;
  onToggleFlash: () => void;
  onToggleGrid: () => void;
  onOpenLastPhoto: () => void;
  onPickExisting: () => void;
  onOpenNoteEditor: () => void;
  lastPhotoUri?: string | null;
}

export function CameraControls({
  flashMode,
  showGrid,
  isCapturing,
  onCapture,
  onFlipCamera,
  onToggleFlash,
  onToggleGrid,
  onOpenLastPhoto,
  onPickExisting,
  onOpenNoteEditor,
  lastPhotoUri,
}: CameraControlsProps) {
  return (
    <View className="w-full">
      {/* Top right quick controls */}
      <View className="absolute top-2 right-4 z-20 flex-row items-center gap-2.5">
        {/* Flash Mode Toggle */}
        <TouchableOpacity
          className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10"
          onPress={onToggleFlash}
          activeOpacity={0.7}
        >
          {flashMode === "off" ? (
            <ZapOff size={18} color="#cbd5e1" />
          ) : (
            <Zap
              size={18}
              color={flashMode === "auto" ? "#fbbf24" : "#ffffff"}
              fill={flashMode === "on" ? "#ffffff" : "none"}
            />
          )}
        </TouchableOpacity>

        {/* Grid Toggle */}
        <TouchableOpacity
          className={`w-10 h-10 rounded-full ${
            showGrid ? "bg-blue-600/60" : "bg-black/50"
          } backdrop-blur-md items-center justify-center border border-white/10`}
          onPress={onToggleGrid}
          activeOpacity={0.7}
        >
          <Grid3X3 size={18} color={showGrid ? "#ffffff" : "#94a3b8"} />
        </TouchableOpacity>

        {/* Edit Tag / Note Quick Button */}
        <TouchableOpacity
          className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md items-center justify-center border border-white/10"
          onPress={onOpenNoteEditor}
          activeOpacity={0.7}
        >
          <Tag size={18} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      {/* Bottom controls panel */}
      <View className="w-full pb-8 pt-4 px-8">
        {/* Quick action pill: Geotag existing photo */}
        <TouchableOpacity
          className="self-center mb-6 px-4 py-2 rounded-full bg-black/50 backdrop-blur-md border border-white/10 flex-row items-center"
          onPress={onPickExisting}
          activeOpacity={0.7}
        >
          <ImageIcon size={14} color="#60a5fa" />
          <Text className="text-gray-200 text-xs ml-2 font-medium">
            Geotag Existing Photo
          </Text>
        </TouchableOpacity>

        {/* Main 3-Button Shutter Row */}
        <View className="flex-row items-center justify-between">
          {/* BOTTOM LEFT: Camera Flip */}
          <TouchableOpacity
            className="w-14 h-14 rounded-full bg-black/40 backdrop-blur-md items-center justify-center border border-white/20 active:scale-95"
            onPress={onFlipCamera}
            activeOpacity={0.7}
          >
            <SwitchCamera size={24} color="#ffffff" />
          </TouchableOpacity>

          {/* BOTTOM CENTER: Shutter Button */}
          <TouchableOpacity
            className="w-20 h-20 rounded-full border-[4px] border-white items-center justify-center active:scale-95 shadow-lg"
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

          {/* BOTTOM RIGHT: Display of the last clicked image */}
          <TouchableOpacity
            className="w-14 h-14 rounded-2xl bg-black/40 backdrop-blur-md overflow-hidden border-2 border-white/40 items-center justify-center active:scale-95"
            onPress={onOpenLastPhoto}
            activeOpacity={0.7}
          >
            {lastPhotoUri ? (
              <Image
                source={{ uri: lastPhotoUri }}
                className="w-full h-full"
                resizeMode="cover"
              />
            ) : (
              <View className="w-full h-full items-center justify-center bg-white/10">
                <ImageIcon size={22} color="#94a3b8" />
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
