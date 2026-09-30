import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  getIdToken,
  connectAuthEmulator,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  reload,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  arrayUnion,
  getCountFromServer,
  connectFirestoreEmulator,
} from "firebase/firestore";
import {
  getMessaging,
  getToken as getFcmToken,
  onMessage,
  isSupported as isMessagingSupported,
} from "firebase/messaging";

// Todas as chaves vêm de variáveis de ambiente injetadas pelo Vite
// (prefixo VITE_). Nenhuma chave fica hardcoded no código-fonte.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Só para testes locais (npm run dev com VITE_FIREBASE_EMULATORS=1): usa
// os emuladores do Firebase em vez do projeto real. Em produção a
// variável não existe e nada muda.
if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === "1") {
  connectAuthEmulator(auth, import.meta.env.VITE_AUTH_EMULATOR_URL || "http://127.0.0.1:9099", {
    disableWarnings: true,
  });
  connectFirestoreEmulator(db, "127.0.0.1", Number(import.meta.env.VITE_FIRESTORE_EMULATOR_PORT || 8080));
}
const googleProvider = new GoogleAuthProvider();
// Força o Google a sempre mostrar a tela de escolha de conta, mesmo que
// o navegador já tenha uma sessão Google ativa — sem isso, o Google pode
// pular direto para a última conta usada, sem perguntar.
googleProvider.setCustomParameters({ prompt: "select_account" });

export {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  getIdToken,
  googleProvider,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  reload,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  arrayUnion,
  getCountFromServer,
  getMessaging,
  getFcmToken,
  onMessage,
  isMessagingSupported,
};
export type { User };

// Chave VAPID pública — não é secreta (é feita para ser exposta no
// navegador), mas ainda assim fica em variável de ambiente por padrão
// de organização, igual as demais chaves do Firebase.
export const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;

export async function signOut() {
  await firebaseSignOut(auth);
}
