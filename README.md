# Halloween Candy Map

A neighborhood candy-rating map for Halloween night.

This app was inspired by my mom's "million dollar app idea," so I wanted to make it for her. It was built in 2.5 hours with GPT-5.5.

## What it does

- Finds nearby houses using your current location.
- Shows those houses on a Halloween-themed map.
- Lets neighbors pick a display name and rate each candy stop from 1 to 5.
- Stores ratings locally through the included backend API.
- Uses OpenStreetMap/Overpass data for nearby house footprints and addresses.

## Tech stack

- Expo + React Native
- TypeScript
- React Native Maps
- NativeWind / Tailwind CSS
- Node HTTP backend
- OpenStreetMap Overpass API

## Prerequisites

- Node.js and npm
- Expo-compatible iOS simulator, Android emulator, or Expo Go on a physical device
- Location permission enabled for the app

## Install

```sh
npm install
```

## Run the backend

Start the API server in one terminal:

```sh
npm run server
```

By default, it listens on `http://localhost:3000` and stores ratings in `server/data/ratings.json`.

Optional backend environment variables:

```sh
PORT=4000 npm run server
RATINGS_DATA_FILE=./server/data/local-ratings.json npm run server
OVERPASS_ENDPOINT=https://overpass-api.de/api/interpreter npm run server
```

If you change `PORT`, use the same port in `EXPO_PUBLIC_API_BASE_URL` when starting Expo.

## Run the app

Start Expo in a second terminal with the backend URL exposed to the native app.

### iOS simulator

```sh
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3000 npm run ios
```

### Android emulator

```sh
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000 npm run android
```

### Physical device with Expo Go

Use your computer's LAN IP address, not `localhost`:

```sh
EXPO_PUBLIC_API_BASE_URL=http://<your-computer-LAN-IP>:3000 npm start
```

Then scan the Expo QR code with Expo Go. Your phone and computer must be on the same network.

If you change `EXPO_PUBLIC_API_BASE_URL`, fully restart Expo/Expo Go so the new value is bundled.

## Useful commands

```sh
npm run start     # Start Expo
npm run ios       # Start Expo for iOS
npm run android   # Start Expo for Android
npm run server    # Start the local API server
npm run check     # Type-check the project
npm run test      # Run tests
```

## Notes

The app needs the backend running before map data and ratings can load. The first neighborhood lookup calls Overpass, so results depend on network access and OpenStreetMap coverage for the area.
