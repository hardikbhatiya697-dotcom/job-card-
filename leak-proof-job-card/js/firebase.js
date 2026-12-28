/**
 * Optional Firebase Integration (CDN ES Modules) for Leak Proof Job Card
 * ----------------------------------------------------------------------
 * Reads credentials from ./firebase-config.js (copy from ./firebase-config.example.js).
 * If ./firebase-config.js is not present or still has placeholder values, the app runs
 * seamlessly in 100% offline IndexedDB mode without crashing.
 */
const FIREBASE_VERSION = '11.4.0';

export const FirebaseService = {
  ready: false,
  enabled: false,
  app: null,
  auth: null,
  db: null,
  sdk: null,
  bootstrapAdminEmail: '',

  async init() {
    try {
      const mod = await import('../firebase-config.js');
      const cfg = mod.firebaseConfig;
      if (!cfg || !cfg.apiKey || String(cfg.apiKey).startsWith('YOUR_')) {
        console.info('Firebase config not set yet — running in Offline IndexedDB mode.');
        this.ready = true;
        return false;
      }

      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`),
      ]);

      this.app = appMod.initializeApp(cfg);
      this.auth = authMod.getAuth(this.app);
      this.db = cfg.firestoreDatabaseId
        ? fsMod.getFirestore(this.app, cfg.firestoreDatabaseId)
        : fsMod.getFirestore(this.app);

      try {
        await fsMod.enableIndexedDbPersistence(this.db);
      } catch {
        // Persistence may fail in private tabs or multiple tabs; IndexedDB store still backs the app
      }

      this.sdk = { authMod, fsMod };
      this.bootstrapAdminEmail = String(cfg.bootstrapAdminEmail || '').toLowerCase();
      this.enabled = true;
      this.ready = true;
      return true;
    } catch {
      console.info('No firebase-config.js found — running in Offline IndexedDB mode.');
      this.ready = true;
      return false;
    }
  },

  onAuthChange(cb) {
    if (!this.enabled) {
      cb(null);
      return () => {};
    }
    return this.sdk.authMod.onAuthStateChanged(this.auth, async (fbUser) => {
      if (!fbUser) {
        cb(null);
        return;
      }
      const profile = await this.ensureUserProfile(fbUser);
      cb(profile);
    });
  },

  async signInWithGoogle() {
    if (!this.enabled) throw new Error('Copy firebase-config.example.js to firebase-config.js first.');
    const provider = new this.sdk.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const res = await this.sdk.authMod.signInWithPopup(this.auth, provider);
    return this.ensureUserProfile(res.user);
  },

  async signOut() {
    if (!this.enabled) return;
    await this.sdk.authMod.signOut(this.auth);
  },

  async ensureUserProfile(fbUser) {
    const { doc, getDoc, setDoc } = this.sdk.fsMod;
    const isBootstrap =
      fbUser.emailVerified &&
      this.bootstrapAdminEmail &&
      fbUser.email.toLowerCase() === this.bootstrapAdminEmail;
    const now = new Date().toISOString();
    const ref = doc(this.db, 'users', fbUser.uid);

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) return snap.data();

      const profile = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || (fbUser.email || 'Engineer').split('@')[0],
        photoURL: fbUser.photoURL || '',
        role: isBootstrap ? 'admin' : 'supervisor',
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(ref, profile);
      return profile;
    } catch {
      return {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || 'Engineer',
        photoURL: fbUser.photoURL || '',
        role: isBootstrap ? 'admin' : 'supervisor',
        active: true,
        createdAt: now,
        updatedAt: now,
      };
    }
  },

  async listUsers() {
    if (!this.enabled) return [];
    const { collection, getDocs, limit, query } = this.sdk.fsMod;
    const snap = await getDocs(query(collection(this.db, 'users'), limit(100)));
    return snap.docs.map((d) => d.data());
  },

  async updateUser(uid, updates) {
    if (!this.enabled) return;
    const { doc, updateDoc } = this.sdk.fsMod;
    await updateDoc(doc(this.db, 'users', uid), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  },
};
