// ── 1. CREDENCIALES (Firebase Console → Configuración → Tus apps → SDK) ──
const firebaseConfig = {
  apiKey: "AIzaSyDMsPqmCey086CmX3lz4twxjD5Yx2mks0I",
  authDomain: "agromarket5.firebaseapp.com",
  projectId: "agromarket5",
  storageBucket: "agromarket5.firebasestorage.app",
  messagingSenderId: "1049022447191",
  appId: "1:1049022447191:web:a65dd65313a62eea8cad12"
};

// ── 2. INICIALIZAR (una sola vez) ──
firebase.initializeApp(firebaseConfig);

// ── 3. CLIENTES GLOBALES ──
const auth    = firebase.auth();
const db      = firebase.firestore();
const storage = firebase.storage ? firebase.storage() : null;

// ── 4. CONSTANTES ──
const DOMINIO_ULEAM = "@uleam.edu.ec";

// Firebase Storage exige plan Blaze en proyectos nuevos. Alternativa gratis:
// Cloudinary → Settings → Upload → Upload presets → "Unsigned". Rellena y listo.
const CLOUDINARY = { cloud: "pqgvzuia", preset: "agromarket5" };
