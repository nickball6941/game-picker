import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { db } from '../config/firebase';
import { arcadeNeon } from '../theme/themes';

// Check if we're running in Expo Go (push not supported since SDK 53)
const isExpoGo = Constants.appOwnership === 'expo';

// Lazy-load expo-notifications to avoid auto-registration error in Expo Go
let Notifications = null;
if (!isExpoGo) {
  Notifications = require('expo-notifications');
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function registerForPushNotifications(userId) {
  if (isExpoGo || !Notifications) {
    return null;
  }

  const Device = require('expo-device');
  if (!Device.isDevice) {
    return null;
  }

  // Check existing permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  // Request if not granted
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Push notification permission denied');
    return null;
  }

  // Get the Expo push token
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const tokenData = await Notifications.getExpoPushTokenAsync({
    projectId,
  });
  const token = tokenData.data;

  // Store token in Firestore
  if (userId && token) {
    await db.collection('users').doc(userId).update({
      pushToken: token,
    });
  }

  // Android notification channel
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: arcadeNeon.colors.secondary,
    });
  }

  return token;
}

export async function sendPushNotification(targetUserId, title, body, data = {}) {
  try {
    // Get target user's push token and notification prefs from Firestore
    const userDoc = await db.collection('users').doc(targetUserId).get();
    const userData = userDoc.data();
    const pushToken = userData?.pushToken;
    const prefs = userData?.notificationPrefs || {};

    if (!pushToken) return;

    // Check if this notification type is enabled
    const type = data.type;
    if (type === 'invite' && prefs.invites === false) return;
    if (type === 'yourTurn' && prefs.turns === false) return;
    if (type === 'playerJoined' && prefs.joins === false) return;
    if (type === 'sessionEnded' && prefs.sessionEnd === false) return;

    // Send via Expo Push API
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: pushToken,
        title,
        body,
        sound: 'default',
        data,
      }),
    });
  } catch (error) {
    console.log('Failed to send push notification:', error);
  }
}

export async function sendPushToMultiple(targetUserIds, title, body, data = {}) {
  const promises = targetUserIds.map((uid) =>
    sendPushNotification(uid, title, body, data)
  );
  await Promise.all(promises);
}
