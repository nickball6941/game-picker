// Firebase configuration - using compat API for Expo Go compatibility
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
}

export const auth = firebase.auth();
export const db = firebase.firestore();
export { firebase };
export default firebase.app();
