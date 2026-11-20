import { deleteUser, getAuth, signInAnonymously } from "firebase/auth";
import { addDoc, collection, deleteDoc, getDocs, getFirestore, query, where } from "firebase/firestore";
import { fetchAndActivate, getRemoteConfig, getString } from "firebase/remote-config";
import { CLOUD_MODELS } from "./ai/models";
import { getFirebase } from "./firebase";
import type { PageResult } from "./pageResult";

// Only these five fields ever reach Firestore (firestore.rules enforces the same list).
export interface ProgressEntry {
  subject: string;
  topic: string;
  correct: number;
  total: number;
  at: number;
}

const WEEK_MS = 7 * 86_400_000;
const WEAK_BELOW = 0.6;
const MAX_LABEL = 60;

const label = (value: string) => value.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL);

export function progressFromPage(page: PageResult, at: number): ProgressEntry | null {
  const checked = page.items.filter((item) => item.status !== "please-check");
  if (checked.length === 0) return null;
  return {
    subject: label(page.subject),
    topic: label(page.topic),
    correct: checked.filter((item) => item.status === "correct").length,
    total: checked.length,
    at,
  };
}

export function weekSummary(entries: ProgressEntry[], now: number): { strong: string[]; weak: string[] } {
  const totals = new Map<string, { name: string; correct: number; total: number }>();
  for (const entry of entries) {
    if (now - entry.at > WEEK_MS || entry.total <= 0) continue;
    const name = label(entry.topic);
    const key = name.toLowerCase();
    const current = totals.get(key) ?? { name, correct: 0, total: 0 };
    if (/[A-Z]/.test(name) && !/[A-Z]/.test(current.name)) current.name = name;
    current.correct += entry.correct;
    current.total += entry.total;
    totals.set(key, current);
  }
  const strong: string[] = [];
  const weak: string[] = [];
  for (const { name, correct, total } of totals.values()) (correct / total < WEAK_BELOW ? weak : strong).push(name);
  return { strong, weak };
}

export function parseModelList(raw: string, fallback: readonly string[]): string[] {
  try {
    const list = JSON.parse(raw);
    const models = Array.isArray(list) ? list.filter((m): m is string => typeof m === "string" && m.trim().length > 0) : [];
    return models.length ? models : [...fallback];
  } catch {
    return [...fallback];
  }
}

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
