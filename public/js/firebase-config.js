// ── 1. CREDENCIALES (Firebase Console → Configuración → Tus apps → SDK) ──
const firebaseConfig = {
  apiKey:            "PEGA_AQUI_TU_API_KEY",
  authDomain:        "TU-PROYECTO.firebaseapp.com",
  projectId:         "TU-PROYECTO-ID-AQUI",
  storageBucket:     "TU-PROYECTO.appspot.com",
  messagingSenderId: "000000000000",
  appId:             "1:000000000000:web:XXXXXXXXXX"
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
const CLOUDINARY = { cloud: "", preset: "" };
