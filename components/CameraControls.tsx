import React from "react";
import { ActivityIndicator, Image, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface CameraControlsProps {
  isCapturing: boolean;
  zoom?: number;
  onSetZoom?: (zoom: number) => void;
  hasUltraWideLens?: boolean;
  isUltraWideSelected?: boolean;
  onSelectUltraWide?: () => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  flash?: "off" | "on" | "auto";
  onToggleFlash?: () => void;
  onCapture: () => void;
  onFlipCamera: () => void;
  onOpenLastPhoto: () => void;
  lastPhotoUri?: string | null;
}

export function CameraControls({
  isCapturing,
  zoom = 0,
  onSetZoom,
  hasUltraWideLens = false,
  isUltraWideSelected = false,
  onSelectUltraWide,
  showGrid = false,
  onToggleGrid,
  flash = "off",
  onToggleFlash,
  onCapture,
  onFlipCamera,
  onOpenLastPhoto,
  lastPhotoUri,
}: CameraControlsProps) {
  const zoomOptions = [
    ...(hasUltraWideLens ? [{ label: "0.5×", value: 0, ultraWide: true }] : []),
    { label: "1×", value: 0, ultraWide: false },
    { label: "2×", value: 0.3, ultraWide: false },
    { label: "4×", value: 0.6, ultraWide: false },
  ];

  return (
    <View className="w-full pb-6">
      {onSetZoom ? (
        <View className="mb-4 self-center flex-row items-center gap-2">
          <TouchableOpacity
            className={`h-10 w-10 items-center justify-center rounded-full border border-white/10 ${showGrid ? "bg-blue-600/70" : "bg-black/55"}`}
            onPress={onToggleGrid}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={showGrid ? "Hide camera grid" : "Show camera grid"}
            accessibilityState={{ selected: showGrid }}
          >
            <Ionicons name="grid-outline" size={18} color={showGrid ? "#ffffff" : "#cbd5e1"} />
          </TouchableOpacity>

          <View className="flex-row items-center gap-1 rounded-full border border-white/10 bg-[#141519]/90 p-1">
            {zoomOptions.map((option) => {
            const active = option.ultraWide
              ? isUltraWideSelected
              : !isUltraWideSelected && (option.label === "1×"
                ? zoom < 0.15
                : option.label === "2×"
                  ? zoom >= 0.15 && zoom < 0.45
                  : zoom >= 0.45);
            return (
              <TouchableOpacity
                key={option.label}
                className={`h-9 min-w-12 items-center justify-center rounded-full px-3 ${active ? "bg-[#a9c7ff]" : ""}`}
                onPress={() => option.ultraWide
                  ? onSelectUltraWide?.()
                  : onSetZoom(option.value)}
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={`Set zoom to ${option.label}`}
                accessibilityState={{ selected: active }}
              >
                <Text className={`text-xs font-semibold tabular-nums ${active ? "font-bold text-[#161b25]" : "text-[#e4e6eb]"}`}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
            })}
          </View>

          <TouchableOpacity
            className="h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/55"
            onPress={onToggleFlash}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Flash ${flash}. Tap to change flash mode.`}
          >
            <Ionicons
              name={flash === "off" ? "flash-off-outline" : flash === "on" ? "flash" : "flash-outline"}
              size={18}
              color={flash === "on" ? "#a9c7ff" : flash === "auto" ? "#d5c5ff" : "#ffffff"}
            />
          </TouchableOpacity>
        </View>
      ) : null}

      <View className="flex-row items-center justify-between px-[38px]">
        <TouchableOpacity
          className="h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-[18px] border border-white/20 bg-[#1a1b1f]/90"
          onPress={onOpenLastPhoto}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={lastPhotoUri ? "Open most recent photo" : "Open photo gallery"}
        >
          {lastPhotoUri ? (
            <Image source={{ uri: lastPhotoUri }} className="h-full w-full" resizeMode="cover" />
          ) : (
            <Ionicons name="images-outline" size={23} color="#f0f1f4" />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          className="h-[78px] w-[78px] items-center justify-center rounded-full border-[3px] border-[#f4f4f5] bg-black/50"
          onPress={onCapture}
          disabled={isCapturing}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled: isCapturing, busy: isCapturing }}
        >
          {isCapturing ? <ActivityIndicator size="small" color="#1b1d22" /> : <View className="h-[62px] w-[62px] rounded-full bg-[#f4f4f5]" />}
        </TouchableOpacity>

        <TouchableOpacity
          className="h-[52px] w-[52px] items-center justify-center overflow-hidden rounded-[18px] border border-white/20 bg-[#1a1b1f]/90"
          onPress={onFlipCamera}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Switch camera"
        >
          <Ionicons name="camera-reverse-outline" size={23} color="#f0f1f4" />
        </TouchableOpacity>
      </View>
    </View>
  );
}
