# Unsigned iOS build

The GitHub Actions workflow builds an unsigned iPhone IPA. It has not yet been verified on an iPhone; installation with Sideloadly and a free Apple ID may require additional signing or entitlement changes. Expo Go cannot run the native LiveKit video-call module.

Before running the workflow, add the following repository secrets in GitHub under Settings → Secrets and variables → Actions. Copy the corresponding values from the local `.env` without committing that file:

- `EXPO_PUBLIC_FIREBASE_API_KEY`
- `EXPO_PUBLIC_FIREBASE_APP_ID`
- `EXPO_PUBLIC_BACKEND_API_URL`
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID`
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_FIRESTORE_DATABASE_ID`
- `EXPO_PUBLIC_AUDIUS_API_KEY` (if used)
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (if Google sign-in is used)

The first three are required by the workflow; configure the remaining Firebase values to match the existing app. `EXPO_PUBLIC_` values are embedded in the built app and are readable by its users, even when entered as GitHub Secrets. Keep private service credentials only on the backend; enforce access using backend authorization and Firebase security rules.

Run **Build Beyounge iOS (Unsigned IPA)** from the repository's Actions tab, then download the `Beyounge-unsigned-ipa` artifact. The local backend and its Cloudflare tunnel must be available for API calls when the app uses the development backend URL. A real iOS–Android video-call test still requires a successfully installed native build and two signed-in devices.
