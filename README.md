# GeoTag Camera

### 1. Camera-First Experience

- Opens directly to the full-bleed camera viewfinder by default (just like the stock camera app).
- Standard camera controls: shutter button, flip camera (front/back), flash toggle (`off`/`on`/`auto`), and rule-of-thirds grid.
- **Last Clicked Image Preview**: Dedicated live thumbnail on the **bottom right** displaying the most recent geotagged photo. Tapping it directly opens the photo preview.

### 2. Live & Automatic Geotagging

- Real-time GPS coordinate acquisition (Latitude, Longitude, Altitude, Compass Heading, Accuracy).
- Automatic reverse geocoding translates raw GPS numbers into street address, neighborhood, city, and country.
- Floating semi-transparent **Location Badge** at the top showing current fix and address.
- Live HUD Geotag overlay rendered on the viewfinder before and during photo capture.
- Node.js (v20+)
- Expo Go installed on a physical device (iOS or Android)

### 3. Pre, Live, and Post-Capture Tag Customization

- **Before clicking**: Tap the Location Badge or Tag button to search any location, enter custom coordinates, or add project notes/tags.
- **During clicking**: View live telemetry and quick-sync GPS before pressing the shutter.
- **After clicking**: In the Preview screen, edit or adjust the location, note, or timestamp, and open coordinates directly in Google Maps / Apple Maps.

### 4. Tagging Existing Photos

- Tap **"Geotag Existing Photo"** (or the import button in the gallery) to select any image from the device library.
- Automatically reads existing EXIF GPS metadata if present, or allows applying current GPS / custom location.

## Architecture & Tech Stack

- **Framework**: Expo SDK 58 (`newArchEnabled: true`), React Native 0.88.1, React 19.3.0
- **Router**: Expo Router 58 (`expo-router/entry`) with typed routes
- **Styling**: NativeWind 4.2.6 + TailwindCSS 3.4.19 with HSL color tokens
- **Camera & Sensors**: `expo-camera`, `expo-location`
- **File System & Storage**: `expo-file-system`, `@react-native-async-storage/async-storage`
- **Media & Gallery**: `expo-media-library`, `expo-image-picker`
- **EXIF**: `piexifjs`
- **Icons**: `lucide-react-native`
- **Gestures & Animations**: `react-native-gesture-handler`, `react-native-reanimated`, `react-native-worklets`
