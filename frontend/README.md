# Nepal Flood Alert Frontend

React + Vite frontend and Capacitor Android app.

## API and Socket.IO URLs

The frontend requires both `VITE_API_URL` and `VITE_SOCKET_URL`. These are public server addresses, not credentials. Do not put MongoDB URLs, JWT secrets, email passwords, or other secrets in frontend variables.

For a browser on the same computer as a backend using the default port:

```env
VITE_API_URL=http://localhost:3000/api
VITE_SOCKET_URL=http://localhost:3000
```

For an Android phone on the same Wi-Fi, use the computer's LAN IPv4 address and the backend's actual `PORT`. In this checkout, `backend/.env` uses port `5000` and the frontend `.env` is set to:

```env
VITE_API_URL=http://192.168.1.76:5000/api
VITE_SOCKET_URL=http://192.168.1.76:5000
```

Replace `192.168.1.76` with the computer's current Wi-Fi IPv4 address if it changes. On Windows, find it with `ipconfig`. `localhost` inside the Android app means the phone itself, not the computer.

Copy `.env.example` to `.env` if you need a starting point. Vite reads these variables when it starts or builds, so restart the Vite server or rebuild the app after changing them.

## Local development

Start MongoDB and the backend in one terminal:

```powershell
cd backend
npm start
```

Start Vite in another terminal:

```powershell
cd frontend
npm run dev
```

The backend's `/health` endpoint reports server and MongoDB status. For a phone to reach the backend, both devices must be on the same network and Windows Firewall must permit inbound connections to the backend port on the private network.

## Build a local Android debug APK

The debug Android manifest permits cleartext HTTP for local-LAN testing. The release manifest does not; production builds must use HTTPS.

```powershell
cd frontend
npm run build -- --mode development
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

The APK is written under `android/app/build/outputs/apk/debug/`. Install that debug APK on a phone connected to the same Wi-Fi as the backend computer.

## Vercel and Render production settings

Set these frontend environment variables in Vercel before building. Replace the example host with the HTTPS URL Render gives your backend:

```env
VITE_API_URL=https://your-render-service.onrender.com/api
VITE_SOCKET_URL=https://your-render-service.onrender.com
```

Set these backend environment variables in Render:

```env
NODE_ENV=production
CORS_ORIGINS=https://your-project.vercel.app
```

Add your Vercel custom domain to `CORS_ORIGINS` too, if you use one. Render supplies `PORT` automatically. Keep MongoDB, JWT, and email credentials only in Render's backend environment variables. Build the Android release with the same HTTPS `VITE_` values; do not use the local HTTP values for a release APK.

To build a production Android release locally, provide the real Render URL in the current PowerShell session before building:

```powershell
$env:VITE_API_URL = "https://your-render-service.onrender.com/api"
$env:VITE_SOCKET_URL = "https://your-render-service.onrender.com"
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleRelease
```

Configure an Android signing key before distributing a release APK.

## Android connectivity checklist

- The Android manifest includes `android.permission.INTERNET`.
- A debug APK permits cleartext HTTP so it can contact a local-LAN backend. Release builds disable cleartext traffic.
- The Capacitor Android WebView origin is allowed by backend CORS; the backend also allows the local Vite development origins.
- Production Vercel-to-Render requests use HTTPS, avoiding mixed content.
- Keep the API and Socket.IO host and port pointed at the same backend service unless they are intentionally deployed separately.
- Offline chat messages remain in IndexedDB and synchronize after the phone reconnects to the backend.

If you change the API URL, rebuild the web assets and run `npx cap sync android` before rebuilding or reinstalling the APK.

## Nearby offline chat

The Android app supports chat without internet using Wi-Fi Direct. One phone taps **Start group**; other phones tap **Find nearby chats** and join the host. Enable Wi-Fi and grant the nearby-device permission when prompted. Keep the app open on the host while the group is chatting. This is a local group relay, not Bluetooth mesh, and it is not available in the browser/PWA.

Messages are stored on each phone. Sign in while online first; an unreachable backend no longer clears the saved session. When a phone reconnects to the backend, messages authored on that phone synchronize into the shared emergency chat; messages received from other phones are not re-submitted as if they were authored locally. Build and install a fresh Android APK after changing the native plugin or permissions.
