import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import type { UserProgress, SkillBands } from '../types/ielts';
import { computeProjectedBands, getTodayIsoDate } from '../utils/ieltsScoring';

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function resolveFirebaseConfig(): FirebaseAppletConfig | null {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  if (envApiKey && envProjectId) {
    return {
      apiKey: envApiKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: envProjectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
      firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)',
    };
  }

  const localModules = import.meta.glob<{ default: FirebaseAppletConfig }>(
    '../../firebase-applet-config.json',
    { eager: true }
  );
  const localConfig = Object.values(localModules)[0]?.default;
  if (localConfig?.apiKey && localConfig?.projectId) {
    return localConfig;
  }
  return null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const resolvedConfig = resolveFirebaseConfig();
const app: FirebaseApp | null = resolvedConfig ? initializeApp(resolvedConfig) : null;
export const isCloudSyncConfigured = Boolean(app);
export const db: Firestore | null = app
  ? getFirestore(app, resolvedConfig?.firestoreDatabaseId || '(default)')
  : null;
export const auth: Auth | null = app ? getAuth(app) : null;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity check (read-only, zero writes)
async function testConnection() {
  if (!db) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Optional cloud backup is not configured on this deployment. Use local JSON export/import instead.');
  }
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export interface CompactCloudBackup {
  ownerId: string;
  targetBand: number;
  streakDays: number;
  longestStreak: number;
  xp: number;
  dailyXpGoal: number;
  lastStudyDate: string;
  completedLessonIds: string[];
  recentBandSummary: SkillBands;
}

/**
 * Strictly opt-in manual backup: writes ONE tiny compact summary document (< 2 KB)
 * for the authenticated, email-verified user. Never called automatically for guests.
 */
export async function backupCompactProgressToCloud(progress: UserProgress): Promise<void> {
  if (!auth || !db) {
    throw new Error('Optional cloud backup is not configured on this deployment. Use local JSON export/import instead.');
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to save an optional cloud snapshot.');
  }
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const projected = computeProjectedBands(progress);

  const safeLessonIds = Object.keys(progress.completedLessons)
    .filter((id) => id.length >= 1 && id.length <= 64)
    .slice(0, 40);

  const safeDate =
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(progress.lastStudyDate)
      ? progress.lastStudyDate
      : getTodayIsoDate();

  const payloadBase = {
    ownerId: user.uid,
    targetBand: Math.max(5, Math.min(9, progress.targetBand)),
    streakDays: Math.max(0, Math.min(10000, Math.round(progress.streakDays))),
    longestStreak: Math.max(0, Math.min(10000, Math.round(progress.longestStreak))),
    xp: Math.max(0, Math.min(10000000, Math.round(progress.xp))),
    dailyXpGoal: Math.max(20, Math.min(200, Math.round(progress.dailyXpGoal))),
    lastStudyDate: safeDate,
    completedLessonIds: safeLessonIds,
    recentBandSummary: projected.bands,
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      await setDoc(docRef, {
        ...payloadBase,
        createdAt: existingData.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payloadBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function restoreCompactProgressFromCloud(): Promise<CompactCloudBackup | null> {
  if (!auth || !db) {
    throw new Error('Optional cloud backup is not configured on this deployment. Use local JSON export/import instead.');
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google first to restore your cloud snapshot.');
  }
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerId: String(data.ownerId),
      targetBand: Number(data.targetBand) || 7.5,
      streakDays: Number(data.streakDays) || 0,
      longestStreak: Number(data.longestStreak) || 0,
      xp: Number(data.xp) || 0,
      dailyXpGoal: Number(data.dailyXpGoal) || 50,
      lastStudyDate: String(data.lastStudyDate || getTodayIsoDate()),
      completedLessonIds: Array.isArray(data.completedLessonIds) ? data.completedLessonIds : [],
      recentBandSummary: data.recentBandSummary as SkillBands,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
