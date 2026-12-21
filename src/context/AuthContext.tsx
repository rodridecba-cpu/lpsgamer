import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  generateReferralCode,
  type MemberDoc,
  type MemberPrivateDoc,
  type PermissionKey,
  REF_CODE_REGEX,
  WHATSAPP_REGEX,
} from '../lib/types';

export interface CompleteRegistrationInput {
  characterName: string;
  className: string;
  level: number;
  whatsapp: string;
  referralCodeInput?: string;
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  member: MemberDoc | null;
  memberPrivate: MemberPrivateDoc | null;
  profileLoading: boolean;
  needsOnboarding: boolean;
  isAdmin: boolean;
  authError: string | null;
  hasPermission: (key: PermissionKey) => boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  completeRegistration: (input: CompleteRegistrationInput) => Promise<void>;
  clearAuthError: () => void;
  pushPermission: NotificationPermission | 'unsupported';
  requestPushPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendLocalPush: (title: string, body: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [member, setMember] = useState<MemberDoc | null>(null);
  const [memberPrivate, setMemberPrivate] = useState<MemberPrivateDoc | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setMember(null);
        setMemberPrivate(null);
        setHasAdminDoc(false);
        setProfileLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // Live subscription to current user's public member doc, private PII doc, and admin allowlist check
  useEffect(() => {
    if (!authReady || !uid) return;
    setProfileLoading(true);

    let memberLoaded = false;
    let privateLoaded = false;
    const markReady = () => {
      if (memberLoaded && privateLoaded) setProfileLoading(false);
    };

    const unsubMember = onSnapshot(
      doc(db, 'members', uid),
      (snap) => {
        setMember(snap.exists() ? (snap.data() as MemberDoc) : null);
        memberLoaded = true;
        markReady();
      },
      (error) => {
        memberLoaded = true;
        markReady();
        handleFirestoreError(error, OperationType.GET, `members/${uid}`);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'memberPrivate', uid),
      (snap) => {
        setMemberPrivate(snap.exists() ? (snap.data() as MemberPrivateDoc) : null);
        privateLoaded = true;
        markReady();
      },
      (error) => {
        privateLoaded = true;
        markReady();
        handleFirestoreError(error, OperationType.GET, `memberPrivate/${uid}`);
      }
    );

    void (async () => {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', uid));
        setHasAdminDoc(adminSnap.exists());
      } catch {
        setHasAdminDoc(false);
      }
    })();

    return () => {
      unsubMember();
      unsubPrivate();
    };
  }, [authReady, uid]);

  const isAdmin = Boolean(
    user?.emailVerified && (user.email === ADMIN_EMAIL || hasAdminDoc)
  );

  const hasPermission = useCallback(
    (key: PermissionKey): boolean => {
      if (isAdmin) return true;
      return Boolean(member?.permissions?.includes(key));
    },
    [isAdmin, member]
  );

  const needsOnboarding = Boolean(authReady && user && !profileLoading && (!member || !memberPrivate?.whatsapp));

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError('No pudimos iniciar sesión con Google. Revisa que las ventanas emergentes estén habilitadas.');
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const completeRegistration = useCallback(
    async ({ characterName, className, level, whatsapp, referralCodeInput }: CompleteRegistrationInput) => {
      if (!user || !user.email) {
        throw new Error('Debes iniciar sesión con Google primero.');
      }
      const cleanChar = characterName.trim();
      const cleanWhatsapp = whatsapp.trim();
      const cleanRef = (referralCodeInput ?? '').trim().toUpperCase();

      if (cleanChar.length < 2 || cleanChar.length > 32) {
        throw new Error('El nick del personaje debe tener entre 2 y 32 caracteres.');
      }
      if (!WHATSAPP_REGEX.test(cleanWhatsapp)) {
        throw new Error('Ingresa un número de WhatsApp válido (con código de país, ej: +54 9 351 1234567).');
      }
      if (cleanRef && !REF_CODE_REGEX.test(cleanRef)) {
        throw new Error('El código de referido tiene un formato inválido.');
      }

      let referredBy = '';
      let referrerUid: string | null = null;
      if (cleanRef) {
        try {
          const refQ = query(
            collection(db, 'members'),
            where('isPublic', '==', true),
            where('referralCode', '==', cleanRef),
            limit(1)
          );
          const refSnap = await getDocs(refQ);
          if (!refSnap.empty) {
            const refDoc = refSnap.docs[0].data() as MemberDoc;
            if (refDoc.uid !== user.uid) {
              referredBy = cleanRef;
              referrerUid = refDoc.uid;
            }
          }
        } catch {
          // Optional lookup failure shouldn't block registration
        }
      }

      const now = serverTimestamp();
      const myRefCode = generateReferralCode(cleanChar, user.uid);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'members', user.uid), {
          uid: user.uid,
          displayName: (user.displayName || cleanChar).slice(0, 80),
          photoURL: (user.photoURL || '').slice(0, 500),
          characterName: cleanChar,
          className: className.slice(0, 40),
          level: Math.max(1, Math.min(80, Math.round(level))),
          clanRank: 'Recluta',
          role: 'member',
          permissions: [],
          points: 0,
          eventPoints: 0,
          referralCount: 0,
          referralLevel: 1,
          referralCode: myRefCode,
          referredBy,
          l2Active: false,
          l2MinutesTotal: 0,
          l2SessionStartedAt: '',
          isPublic: true,
          createdAt: now,
          updatedAt: now,
        });

        batch.set(doc(db, 'memberPrivate', user.uid), {
          uid: user.uid,
          email: user.email.slice(0, 160),
          whatsapp: cleanWhatsapp,
          pushEnabled: pushPermission === 'granted',
          createdAt: now,
          updatedAt: now,
        });

        if (referrerUid && referredBy) {
          const refId = `ref-${user.uid.slice(0, 12)}-${Date.now()}`;
          batch.set(doc(db, 'referrals', refId), {
            id: refId,
            referrerUid,
            referredUid: user.uid,
            referredName: cleanChar,
            referralCode: referredBy,
            rewardPoints: 40,
            createdAt: now,
          });
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `members/${user.uid}`);
      }
    },
    [pushPermission, user]
  );

  const requestPushPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    setPushPermission(result);
    return result;
  }, []);

  const sendLocalPush = useCallback((title: string, body: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          icon: '/assets/aistudio/logo_lsp_final_aeaf2151.jpeg',
        });
      } catch {
        // Browser sandbox may restrict Notification constructor
      }
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        member,
        memberPrivate,
        profileLoading,
        needsOnboarding,
        isAdmin,
        authError,
        hasPermission,
        signInWithGoogle,
        signOut,
        completeRegistration,
        clearAuthError: () => setAuthError(null),
        pushPermission,
        requestPushPermission,
        sendLocalPush,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return ctx;
}
