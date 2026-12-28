import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  query,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserProfile, UserRole } from '../types/jobCard';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    // Enable Firestore's native IndexedDB offline persistence across tabs
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createFirestoreInstance();
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_ADMIN_EMAIL = 'hardikbhatiya697@gmail.com';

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): Error {
  const user = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? true,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

/** Startup connectivity check to catch offline/config issues early */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore is currently offline; working from IndexedDB cache.');
    }
    return false;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function fetchOrInitUserProfile(user: User): Promise<UserProfile> {
  const safeId = user.uid;
  const path = `users/${safeId}`;
  const ref = doc(db, 'users', safeId);
  const now = new Date().toISOString();
  const isBootstrap =
    user.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return {
        uid: data.uid,
        email: data.email || user.email || '',
        displayName: data.displayName || user.displayName || 'Engineer',
        photoURL: data.photoURL || user.photoURL || '',
        role: isBootstrap ? 'admin' : data.role,
        active: isBootstrap ? true : Boolean(data.active),
        createdAt: data.createdAt || now,
        updatedAt: data.updatedAt || now,
      };
    }

    const newProfile: UserProfile = {
      uid: safeId,
      email: (user.email || '').slice(0, 160),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Engineer').slice(0, 120),
      photoURL: (user.photoURL || '').slice(0, 500),
      role: isBootstrap ? 'admin' : 'supervisor',
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(ref, newProfile);
    return newProfile;
  } catch (error) {
    // Graceful offline fallback using Auth claims
    console.warn('Could not load/create user profile from Firestore:', error);
    return {
      uid: safeId,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'Engineer',
      photoURL: user.photoURL || '',
      role: isBootstrap ? 'admin' : 'supervisor',
      active: true,
      createdAt: now,
      updatedAt: now,
    };
  }
}

export async function listUserProfiles(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => typeof u.uid === 'string')
      .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1));
  } catch (error) {
    throw handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserAccess(
  targetUid: string,
  updates: { role?: UserRole; active?: boolean; displayName?: string }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (updates.role) payload.role = updates.role;
    if (typeof updates.active === 'boolean') payload.active = updates.active;
    if (typeof updates.displayName === 'string') {
      payload.displayName = updates.displayName.slice(0, 120);
    }
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (error) {
    throw handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const COMPANY_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;

export function normalizeCompanyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '');
}

export function isValidCompanyCode(code: string): boolean {
  return COMPANY_CODE_REGEX.test(code);
}
