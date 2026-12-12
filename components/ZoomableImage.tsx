import React, { useState, useCallback, useEffect } from "react";
import { Dimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
} from "react-native-reanimated";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface ZoomableImageProps {
  uri: string;
  resizeMode?: "cover" | "contain";
  onSingleTap?: () => void;
  onZoomChange?: (isZoomed: boolean) => void;
}

export function ZoomableImage({
  uri,
  resizeMode = "cover",
  onSingleTap,
  onZoomChange,
}: ZoomableImageProps) {
  const [isZoomed, setIsZoomed] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const hasNotifiedZoom = useSharedValue(false);

  const notifyZoom = useCallback(
    (zoomed: boolean) => {
      setIsZoomed(zoomed);
      if (onZoomChange) {
        onZoomChange(zoomed);
      }
    },
    [onZoomChange]
  );

  const handleSingleTap = useCallback(() => {
    if (onSingleTap) {
      onSingleTap();
    }
  }, [onSingleTap]);

  useEffect(() => {
    scale.value = 1;
    savedScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    hasNotifiedZoom.value = false;
    notifyZoom(false);
  }, [uri, notifyZoom]);

  const resetZoom = () => {
    "worklet";
    scale.value = withTiming(1, { duration: 220 });
    savedScale.value = 1;
    hasNotifiedZoom.value = false;
    translateX.value = withTiming(0, { duration: 220 });
    translateY.value = withTiming(0, { duration: 220 });
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
    runOnJS(notifyZoom)(false);
  };

  // Double tap to toggle 1x <-> 2.5x zoom
  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(250)
    .onEnd((e) => {
      if (scale.value > 1.2) {
        resetZoom();
      } else {
        const targetScale = 2.5;
        scale.value = withTiming(targetScale, { duration: 220 });
        savedScale.value = targetScale;
        hasNotifiedZoom.value = true;

        // Center zoom near tap position, clamped to bounds
        const maxTranslateX = (SCREEN_WIDTH * (targetScale - 1)) / 2;
        const maxTranslateY = (SCREEN_HEIGHT * (targetScale - 1)) / 2;
        const rawX = (SCREEN_WIDTH / 2 - e.x) * (targetScale - 1);
        const rawY = (SCREEN_HEIGHT / 2 - e.y) * (targetScale - 1);
        const focusX = Math.min(Math.max(rawX, -maxTranslateX), maxTranslateX);
        const focusY = Math.min(Math.max(rawY, -maxTranslateY), maxTranslateY);

        translateX.value = withTiming(focusX, { duration: 220 });
        translateY.value = withTiming(focusY, { duration: 220 });
        savedTranslateX.value = focusX;
        savedTranslateY.value = focusY;
        runOnJS(notifyZoom)(true);
      }
    });

  // Single tap to toggle controls
  const singleTapGesture = Gesture.Tap()
    .numberOfTaps(1)
    .onEnd(() => {
      runOnJS(handleSingleTap)();
    });

  // Pinch to zoom in/out (2 fingers)
  const pinchGesture = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
      hasNotifiedZoom.value = scale.value > 1.05;
    })
    .onUpdate((e) => {
      const newScale = savedScale.value * e.scale;
      if (newScale >= 1 && newScale <= 5) {
        scale.value = newScale;
        if (newScale > 1.05 && !hasNotifiedZoom.value) {
          hasNotifiedZoom.value = true;
          runOnJS(notifyZoom)(true);
        }
      }
    })
    .onEnd(() => {
      if (scale.value <= 1.05) {
        resetZoom();
      } else {
        savedScale.value = scale.value;
        hasNotifiedZoom.value = true;
      }
    });

  // Pan to explore zoomed image 
  const panGesture = Gesture.Pan()
    .enabled(isZoomed)
    .averageTouches(true)
    .onStart(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((e) => {
      if (scale.value > 1.05) {
        const maxTranslateX = (SCREEN_WIDTH * (scale.value - 1)) / 2;
        const maxTranslateY = (SCREEN_HEIGHT * (scale.value - 1)) / 2;

        const nextX = savedTranslateX.value + e.translationX;
        const nextY = savedTranslateY.value + e.translationY;

        translateX.value = Math.min(Math.max(nextX, -maxTranslateX), maxTranslateX);
        translateY.value = Math.min(Math.max(nextY, -maxTranslateY), maxTranslateY);
      }
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const composedGestures = Gesture.Simultaneous(
    pinchGesture,
    panGesture,
    Gesture.Exclusive(doubleTapGesture, singleTapGesture)
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composedGestures}>
      <Animated.View className="absolute inset-0">
        <Animated.Image
          source={{ uri }}
          className="absolute inset-0"
          style={animatedStyle}
          resizeMode={resizeMode}
        />
      </Animated.View>
    </GestureDetector>
  );
}
