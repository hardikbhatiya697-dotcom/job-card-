/**
 * Firebase Configuration Example for Leak Proof Job Card
 * -----------------------------------------------------
 * 1. Copy this file to `firebase-config.js` (NEVER commit real secrets/keys if restricted).
 * 2. Paste your Firebase Web App config from:
 *    Firebase Console -> Project Settings -> General -> Your apps -> SDK setup and configuration
 * 3. Enable Authentication -> Sign-in method -> Google (and optionally Email/Password).
 * 4. Enable Firestore Database and deploy `firestore.rules`.
 */
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_WEB_APP_ID",
  // Leave empty ("") for the default "(default)" Firestore database,
  // or pass a named database ID if you created a named Enterprise/Standard DB.
  firestoreDatabaseId: "",
  // Bootstrapped admin email allowed to manage users and delete records
  bootstrapAdminEmail: "admin@yourcompany.com"
};
