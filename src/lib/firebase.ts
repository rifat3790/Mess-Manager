let loading: ReturnType<typeof load> | undefined;

/**
 * Firebase is large, so it is loaded after the page is already on screen. A failed download is
 * tried again and never remembered, so that one bad moment cannot block the login until a reload.
 */
export const loadAuth = () =>
  (loading ??= load()
    .catch(() => new Promise((resolve) => setTimeout(resolve, 800)).then(load))
    .catch((error) => {
      loading = undefined;
      throw error;
    }));

async function load() {
  const [{ getApps, initializeApp }, sdk] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    });
  return { auth: sdk.getAuth(app), sdk };
}
