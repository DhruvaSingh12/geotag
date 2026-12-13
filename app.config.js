export default {
  expo: {
    name: "GeoTag",
    slug: "geotag",
    owner: "dhruva12",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "geotag",
    userInterfaceStyle: "dark",
    newArchEnabled: true,
    splash: {
      image: "./assets/images/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#000000",
    },
    ios: {
      supportsTablet: false,
      bundleIdentifier: "com.dhruva12.geotag",
      infoPlist: {
        NSCameraUsageDescription:
          "GeoTag needs access to your camera to take geotagged photos.",
        NSLocationWhenInUseUsageDescription:
          "GeoTag needs your location to embed GPS coordinates into your photos.",
        NSPhotoLibraryUsageDescription:
          "GeoTag needs access to your photo library to save and geotag photos.",
        NSPhotoLibraryAddUsageDescription:
          "GeoTag needs permission to save geotagged photos to your library.",
      },
    },
    android: {
      package: "com.dhruva12.geotag",
      adaptiveIcon: {
        foregroundImage: "./assets/images/icon.png",
        backgroundColor: "#000000",
      },
      edgeToEdgeEnabled: true,
      permissions: [
        "CAMERA",
        "ACCESS_FINE_LOCATION",
        "ACCESS_COARSE_LOCATION",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE",
        "READ_MEDIA_IMAGES",
      ],
    },
    web: {
      bundler: "metro",
      output: "static",
      favicon: "./assets/images/favicon.png",
    },
    plugins: [
      "expo-router",
      "expo-splash-screen",
      "expo-sharing",
      [
        "expo-camera",
        {
          cameraPermission:
            "Allow GeoTag to access your camera to take geotagged photos.",
        },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "Allow GeoTag to access your location to geotag photos.",
        },
      ],
      [
        "expo-media-library",
        {
          photosPermission:
            "Allow GeoTag to access your photos to add geotags.",
          savePhotosPermission:
            "Allow GeoTag to save geotagged photos to your library.",
          isAccessMediaLocationEnabled: true,
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission:
            "Allow GeoTag to access your photos to add geotags to existing images.",
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      eas: {
        projectId: "4b97655f-3e52-4a8d-8228-fb3ca3f96928",
      },
    },
  },
};
