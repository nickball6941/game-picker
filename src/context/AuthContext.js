import React, { createContext, useContext, useEffect, useState } from 'react';
import RawAsyncStorage from '@react-native-async-storage/async-storage';
const AsyncStorage = RawAsyncStorage?.default || RawAsyncStorage;
import { auth, db, firebase } from '../config/firebase';
import { registerForPushNotifications } from '../utils/notifications';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Try to auto-login from saved credentials
  useEffect(() => {
    const tryAutoLogin = async () => {
      try {
        const saved = await AsyncStorage.getItem('auth_credentials');
        if (saved && !auth.currentUser) {
          const { email, password } = JSON.parse(saved);
          await auth.signInWithEmailAndPassword(email, password);
        }
      } catch (e) {
        // Saved credentials invalid, clear them
        await AsyncStorage.removeItem('auth_credentials');
      }
    };
    tryAutoLogin();
  }, []);

  // Listen to auth state
  useEffect(() => {
    const unsub = auth.onAuthStateChanged(async (firebaseUser) => {
      try {
        setUser(firebaseUser);
        if (firebaseUser) {
          await db.collection('users').doc(firebaseUser.uid).set(
            { online: true, lastSeen: firebase.firestore.FieldValue.serverTimestamp() },
            { merge: true }
          );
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
      await db.collection('users').doc(user.uid).set(
        { online: false, lastSeen: firebase.firestore.FieldValue.serverTimestamp() },
        { merge: true }
      );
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
