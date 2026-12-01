// Firebase configuration - using compat API for Expo Go compatibility
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { getApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import RawAsyncStorage from '@react-native-async-storage/async-storage';
const AsyncStorage = RawAsyncStorage?.default || RawAsyncStorage;

const firebaseConfig = {
  apiKey: 'AIzaSyChehJ1QEQqMeDy7iHJmeJ1oXOnh-mo1hg',
  authDomain: 'playcycle.firebaseapp.com',
  databaseURL: 'https://playcycle-default-rtdb.firebaseio.com',
  projectId: 'playcycle',
  storageBucket: 'playcycle.firebasestorage.app',
  messagingSenderId: '1044493155833',
  appId: '1:1044493155833:web:40c0119308e3269decd128',
  measurementId: 'G-9TH66MW9JW',
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
  // Keep the Firebase session on the device (secure refresh token), so the
  // app stays signed in without storing the user's password.
  try {
    initializeAuth(getApp(), { persistence: getReactNativePersistence(AsyncStorage) });
  } catch (e) {
    console.log('initializeAuth skipped:', e?.message || e);
  }
}

export const auth = firebase.auth();
export const db = firebase.firestore();
export { firebase };
export default firebase.app();
