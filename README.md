# GeoTag Camera 📍📷

A modern, camera-first React Native application built with **Expo SDK 57**, **NativeWind 4 (TailwindCSS)**, and **TypeScript**, following the exact architecture patterns from the `chess-rn` project.

---

## 🌟 Key Features

### 1. Camera-First Experience
- Opens directly to the full-bleed camera viewfinder by default (just like the stock camera app).
- Standard camera controls: shutter button, flip camera (front/back), flash toggle (off/on/auto), and rule-of-thirds grid.
- **Last Clicked Image Preview**: Dedicated live thumbnail on the **bottom right** displaying the most recent geotagged photo. Tapping it directly opens the photo preview.

### 2. Live & Automatic Geotagging
- Real-time GPS coordinate acquisition (Latitude, Longitude, Altitude, Compass Heading, Accuracy).
- Automatic reverse geocoding translates raw GPS numbers into street address, neighborhood, city, and country.
- Floating semi-transparent **Location Badge** at the top showing current fix and address.
- Live HUD Geotag overlay rendered on the viewfinder before and during photo capture.

### 3. Pre, Live, and Post-Capture Tag Customization
- **Before clicking**: Tap the Location Badge or Tag button to search any location, enter custom coordinates, or add project notes/tags.
- **During clicking**: View live telemetry and quick-sync GPS before pressing the shutter.
- **After clicking**: In the Preview screen, edit or adjust the location, note, or timestamp, and open coordinates directly in Google Maps / Apple Maps.

### 4. Tagging Existing Photos
- Tap **"Geotag Existing Photo"** (or the import button in the gallery) to select any image from the device library.
- Automatically reads existing EXIF GPS metadata if present, or allows applying current GPS / custom location.

### 5. Dual Geotag Persistence
- **Physical Visual Stamping**: Automatically stamps the geotag card (coordinates, address, telemetry, date/time, notes) onto exported images using `react-native-view-shot`.
- **Hardware EXIF Embedding**: Writes standard EXIF GPS tags (`GPSLatitude`, `GPSLongitude`, `GPSAltitude`, `GPSTimeStamp`, `GPSDateStamp`) directly into the JPEG file using `piexifjs`.

---

## 🏗️ Architecture & Tech Stack

Directly mirrored from `chess-rn`:

- **Framework**: Expo SDK 57 (`newArchEnabled: true`), React Native 0.86.3, React 19.2.3
- **Router**: Expo Router (`expo-router/entry`) with typed routes
- **Styling**: NativeWind 4.2.6 + TailwindCSS 3.4.19 with HSL color tokens
- **Camera & Sensors**: `expo-camera`, `expo-location`
- **File System & Storage**: `expo-file-system`, `@react-native-async-storage/async-storage`
- **Media & Gallery**: `expo-media-library`, `expo-image-picker`
- **EXIF & Watermark**: `piexifjs`, `react-native-view-shot`
- **Icons**: `lucide-react-native`
- **Gestures & Animations**: `react-native-gesture-handler`, `react-native-reanimated`

---

## 📁 Directory Structure

```
geotag/
├── app/
│   ├── _layout.tsx           # Global Root layout with GestureHandler & SafeArea
│   ├── index.tsx             # Fullscreen Camera Screen (App Entry)
│   ├── preview.tsx           # Photo Preview with edit, save, share & map link
│   └── gallery.tsx           # Gallery grid of all geotagged photos
├── components/
│   ├── CameraControls.tsx    # Shutter, flip, flash, grid, & bottom-right thumbnail
│   ├── GeotagOverlay.tsx     # HUD & stamped watermark overlay card
│   ├── LocationBadge.tsx     # Live GPS pill on camera top bar
│   ├── LocationEditor.tsx    # Modal to search places, edit coordinates & notes
│   └── PermissionsGate.tsx   # Camera & Location permission request screen
├── hooks/
│   ├── useLocation.ts        # Real-time GPS watch, reverse geocode & override
│   └── useGeotagStorage.ts   # Persistent local photo metadata store
├── utils/
│   ├── exif.ts               # EXIF GPS metadata injector (piexifjs)
│   ├── geocoding.ts          # Forward & reverse geocoding via expo-location
│   └── formatters.ts         # DMS & decimal coordinates, altitude, dates
├── types/
│   ├── index.ts              # GeotaggedPhoto, GeoLocation, Camera types
│   └── piexifjs.d.ts         # TypeScript module definition for piexifjs
├── assets/
│   └── images/               # App icons & splash screen
├── app.config.js             # Expo config with native permissions & plugins
├── babel.config.js           # Babel preset with NativeWind & Reanimated
├── metro.config.js           # Metro bundler with NativeWind integration
├── tailwind.config.js        # TailwindCSS config
├── tsconfig.json             # TypeScript config with @/* path aliases
├── global.css                # Tailwind base styles and CSS variables
└── package.json              # Project dependencies & scripts
```

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Development Server
```bash
npm run start
```

### 3. Run on Android / iOS
```bash
# Android
npm run android

# iOS (macOS required)
npm run ios
```
