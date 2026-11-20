import { getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";

type Env = Record<string, string | undefined>;

const SETTINGS = {
  apiKey: "API_KEY",
  authDomain: "AUTH_DOMAIN",
  projectId: "PROJECT_ID",
  storageBucket: "STORAGE_BUCKET",
  messagingSenderId: "MESSAGING_SENDER_ID",
  appId: "APP_ID",
} as const;

export function firebaseConfigFromEnv(env: Env): FirebaseOptions {
  const config: Record<string, string> = {};
  for (const [field, suffix] of Object.entries(SETTINGS)) {
    const name = `NEXT_PUBLIC_FIREBASE_${suffix}`;
    const value = env[name]?.trim();
    if (!value) throw new Error(`Missing Firebase setting ${name}: add it to .env.local`);
    config[field] = value;
  }
  return config;
}

// Next.js only inlines NEXT_PUBLIC_* values written out in full, so they are listed by name.
const publicEnv: Env = {
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let instance: { app: FirebaseApp; ai: AI } | undefined;

export function getFirebase(): { app: FirebaseApp; ai: AI } {
  if (instance) return instance;
  const app = getApps()[0] ?? initializeApp(firebaseConfigFromEnv(publicEnv));
  const debugToken = process.env.NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN;
  if (debugToken) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_KEY;
  if (!siteKey) throw new Error("Missing App Check setting NEXT_PUBLIC_RECAPTCHA_KEY: add it to .env.local");
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
  instance = { app, ai: getAI(app, { backend: new GoogleAIBackend() }) };
  return instance;
}
