import { describe, expect, it } from "vitest";
import { firebaseConfigFromEnv } from "./firebase";

const env = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo.appspot.com",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abc",
};

describe("firebaseConfigFromEnv", () => {
  it("builds the Firebase options from the six settings", () => {
    expect(firebaseConfigFromEnv(env)).toEqual({
      apiKey: "key",
      authDomain: "demo.firebaseapp.com",
      projectId: "demo",
      storageBucket: "demo.appspot.com",
      messagingSenderId: "123",
      appId: "1:123:web:abc",
    });
  });

  it("names the first missing setting and how to fix it", () => {
    expect(() => firebaseConfigFromEnv({ ...env, NEXT_PUBLIC_FIREBASE_PROJECT_ID: undefined })).toThrow(
      "Missing Firebase setting NEXT_PUBLIC_FIREBASE_PROJECT_ID: add it to .env.local",
    );
  });

  it("treats a blank setting as missing", () => {
    expect(() => firebaseConfigFromEnv({ ...env, NEXT_PUBLIC_FIREBASE_API_KEY: "  " })).toThrow(
      "Missing Firebase setting NEXT_PUBLIC_FIREBASE_API_KEY: add it to .env.local",
    );
  });
});
