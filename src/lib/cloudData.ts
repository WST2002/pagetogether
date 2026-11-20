import { deleteUser, getAuth, signInAnonymously } from "firebase/auth";
import { addDoc, collection, deleteDoc, getDocs, getFirestore, query, where } from "firebase/firestore";
import { fetchAndActivate, getRemoteConfig, getString } from "firebase/remote-config";
import { CLOUD_MODELS } from "./ai/models";
import { getFirebase } from "./firebase";
import { parseModelList, WEEK_MS, type ProgressEntry } from "./progress";

export async function ensureSignedIn(): Promise<string> {
  const auth = getAuth(getFirebase().app);
  if (auth.currentUser) return auth.currentUser.uid;
  return (await signInAnonymously(auth)).user.uid;
}

const progressOf = (uid: string) => collection(getFirestore(getFirebase().app), "users", uid, "progress");

export async function recordProgress(entry: ProgressEntry): Promise<void> {
  await addDoc(progressOf(await ensureSignedIn()), entry);
}

export async function loadWeek(now: number): Promise<ProgressEntry[]> {
  const snapshot = await getDocs(query(progressOf(await ensureSignedIn()), where("at", ">=", now - WEEK_MS)));
  return snapshot.docs.map((doc) => doc.data() as ProgressEntry);
}

export async function deleteCloudData(): Promise<void> {
  const auth = getAuth(getFirebase().app);
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return;
  const snapshot = await getDocs(progressOf(user.uid));
  await Promise.all(snapshot.docs.map((doc) => deleteDoc(doc.ref)));
  await deleteUser(user);
}

let modelsPromise: Promise<string[]> | undefined;

// Lets the model list change during judging without a redeploy; never waits more than 3 s.
export function cloudModels(): Promise<string[]> {
  modelsPromise ??= (async () => {
    try {
      const config = getRemoteConfig(getFirebase().app);
      config.settings.minimumFetchIntervalMillis = 10 * 60_000;
      config.defaultConfig = { cloud_models: JSON.stringify(CLOUD_MODELS) };
      await Promise.race([fetchAndActivate(config), new Promise((resolve) => setTimeout(resolve, 3000))]);
      return parseModelList(getString(config, "cloud_models"), CLOUD_MODELS);
    } catch {
      return [...CLOUD_MODELS];
    }
  })();
  return modelsPromise;
}
