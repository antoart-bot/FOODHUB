
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCkW89UgKXgqo3Ex2ypyqwf8WNIU4N4EKs",
  authDomain: "restaurante-7534c.firebaseapp.com",
  projectId: "restaurante-7534c",
  storageBucket: "restaurante-7534c.firebasestorage.app",
  messagingSenderId: "166072696737",
  appId: "1:166072696737:web:23377eaf6ddc2e158415e0"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
