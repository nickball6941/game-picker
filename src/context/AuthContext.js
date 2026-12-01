import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import RawAsyncStorage from '@react-native-async-storage/async-storage';
const AsyncStorage = RawAsyncStorage?.default || RawAsyncStorage;
import { auth, db, firebase } from '../config/firebase';
import { registerForPushNotifications } from '../utils/notifications';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const setPresence = async (uid, online) => {
    if (!uid) return;
    try {
      await db.collection('users').doc(uid).set(
        {
          online,
          lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
          lastActiveAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    } catch (e) {
      console.log('Presence update failed:', e?.message || e);
    }
  };

  // One-time migration: older builds saved the email+password in plain text.
  // Delete it right away; if Firebase has no saved session yet, use it once to
  // sign in so nobody gets logged out by this update.
  useEffect(() => {
    const migrateOldLogin = async () => {
      let saved = null;
      try {
        saved = await AsyncStorage.getItem('auth_credentials');
        if (!saved) return;
        await AsyncStorage.removeItem('auth_credentials');
        if (typeof auth.authStateReady === 'function') await auth.authStateReady();
        else await new Promise((r) => { const u = auth.onAuthStateChanged(() => { u(); r(); }); });
        if (!auth.currentUser) {
          const { email, password } = JSON.parse(saved);
          await auth.signInWithEmailAndPassword(email, password);
        }
      } catch (e) {
        console.log('Old login migration failed:', e?.message || e);
      }
    };
    migrateOldLogin();
  }, []);

  // Listen to auth state
  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (firebaseUser) => {
      try {
        setUser(firebaseUser);
        if (firebaseUser) {
          await setPresence(firebaseUser.uid, true);
          // Backfill search fields for accounts made before friend search existed
          try {
            const snap = await db.collection('users').doc(firebaseUser.uid).get();
            const d = snap.data() || {};
            const patch = {};
            if (firebaseUser.email && !d.emailLower) patch.emailLower = firebaseUser.email.toLowerCase();
            if (d.displayName && !d.displayNameLower) patch.displayNameLower = d.displayName.toLowerCase();
            if (Object.keys(patch).length) {
              await db.collection('users').doc(firebaseUser.uid).set(patch, { merge: true });
            }
          } catch (e) {
            console.log('Profile backfill failed:', e?.message || e);
          }
          // Register for push notifications
          registerForPushNotifications(firebaseUser.uid).catch(console.log);
        }
      } catch (e) {
        console.error('Auth state error:', e);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  // Track app lifecycle and keep presence fresh while app is active.
  useEffect(() => {
    if (!user?.uid) return undefined;

    const uid = user.uid;
    let currentState = AppState.currentState;

    const onAppStateChange = (nextState) => {
      const wasActive = currentState === 'active';
      const isActive = nextState === 'active';
      currentState = nextState;

      if (!wasActive && isActive) {
        setPresence(uid, true);
      } else if (wasActive && !isActive) {
        setPresence(uid, false);
      }
    };

    const appStateSub = AppState.addEventListener('change', onAppStateChange);
    const heartbeat = setInterval(() => {
      if (currentState === 'active') {
        setPresence(uid, true);
      }
    }, 45000);

    return () => {
      appStateSub.remove();
      clearInterval(heartbeat);
      setPresence(uid, false);
    };
  }, [user?.uid]);

  // Listen to profile changes
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    const unsub = db.collection('users').doc(user.uid).onSnapshot((snap) => {
      if (snap.exists) {
        setProfile({ uid: snap.id, ...snap.data() });
      }
    });
    return unsub;
  }, [user]);

  const logout = async () => {
    if (user) {
      await setPresence(user.uid, false);
    }
    await AsyncStorage.removeItem('auth_credentials');
    await auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
