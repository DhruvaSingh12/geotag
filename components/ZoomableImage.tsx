import React from "react";
import { StyleSheet, Dimensions } from "react-native";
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
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const notifyZoom = (isZoomed: boolean) => {
    if (onZoomChange) {
      onZoomChange(isZoomed);
    }
  };

  const handleSingleTap = () => {
    if (onSingleTap) {
      onSingleTap();
    }
  };

  const resetZoom = () => {
    "worklet";
    scale.value = withTiming(1, { duration: 250 });
    savedScale.value = 1;
    translateX.value = withTiming(0, { duration: 250 });
    translateY.value = withTiming(0, { duration: 250 });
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
        scale.value = withTiming(targetScale, { duration: 250 });
        savedScale.value = targetScale;

        // Center zoom near tap position
        const focusX = (SCREEN_WIDTH / 2 - e.x) * (targetScale - 1);
        const focusY = (SCREEN_HEIGHT / 2 - e.y) * (targetScale - 1);
        translateX.value = withTiming(focusX, { duration: 250 });
        translateY.value = withTiming(focusY, { duration: 250 });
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

  // Pinch to zoom in/out
  const pinchGesture = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
    })
    .onUpdate((e) => {
      const newScale = savedScale.value * e.scale;
      if (newScale >= 1 && newScale <= 5) {
        scale.value = newScale;
        if (newScale > 1.05) {
          runOnJS(notifyZoom)(true);
        }
      }
    })
    .onEnd(() => {
      if (scale.value < 1.05) {
        resetZoom();
      } else {
        savedScale.value = scale.value;
      }
    });

  // Pan to explore zoomed image
  const panGesture = Gesture.Pan()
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
      <Animated.View style={StyleSheet.absoluteFill}>
        <Animated.Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, animatedStyle]}
          resizeMode={resizeMode}
        />
      </Animated.View>
    </GestureDetector>
  );
}
