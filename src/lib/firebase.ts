import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function syncUserProfileToFirestore(params: {
  uid: string;
  dharmaName: string;
  woodfishCount: number;
  meditatedSeconds: number;
  preferredSeason: 'spring' | 'summer' | 'autumn' | 'winter';
}) {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  const safeName = params.dharmaName.slice(0, 32) || '栖云行者';
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        dharmaName: safeName,
        woodfishCount: Math.max(0, Math.floor(params.woodfishCount)),
        meditatedSeconds: Math.max(0, Math.floor(params.meditatedSeconds)),
        preferredSeason: params.preferredSeason,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        dharmaName: safeName,
        woodfishCount: Math.max(0, Math.floor(params.woodfishCount)),
        meditatedSeconds: Math.max(0, Math.floor(params.meditatedSeconds)),
        preferredSeason: params.preferredSeason,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFirestoreSession(params: {
  uid: string;
  kind: 'meditation' | 'stroll' | 'garden' | 'woodfish' | 'fortune';
  durationSeconds: number;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  reflection?: string;
}) {
  const path = `users/${params.uid}/sessions`;
  try {
    await addDoc(collection(db, 'users', params.uid, 'sessions'), {
      uid: params.uid,
      kind: params.kind,
      durationSeconds: Math.max(0, Math.min(86400, Math.floor(params.durationSeconds))),
      season: params.season,
      reflection: (params.reflection || '').slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveFirestoreLantern(params: {
  uid: string;
  authorName: string;
  text: string;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
}) {
  const path = 'lanterns';
  try {
    await addDoc(collection(db, 'lanterns'), {
      authorUid: params.uid,
      authorName: params.authorName.slice(0, 32) || '栖云行者',
      text: params.text.slice(0, 60),
      season: params.season,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserLanternsFromFirestore(uid: string) {
  const path = 'lanterns';
  try {
    const q = query(
      collection(db, 'lanterns'),
      where('authorUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserSessionsFromFirestore(uid: string): Promise<
  {
    id: string;
    kind: string;
    durationSeconds: number;
    createdAtMs: number;
  }[]
> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions'),
      where('uid', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as {
        kind?: string;
        durationSeconds?: number;
        createdAt?: { toMillis?: () => number };
      };
      return {
        id: d.id,
        kind: String(data.kind || 'meditation'),
        durationSeconds: Number(data.durationSeconds || 0),
        createdAtMs:
          typeof data.createdAt?.toMillis === 'function'
            ? data.createdAt.toMillis()
            : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

