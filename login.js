
import { auth, db } from "./firebase.js";

import {
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Elementos da tela
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");

// Verifica se o usuário pode acessar o painel
async function verificarUsuario(user) {
  const usuarioRef = doc(db, "usuarios", user.uid);
  const usuarioDoc = await getDoc(usuarioRef);

  if (!usuarioDoc.exists()) {
    throw new Error("Cadastro de usuário não encontrado.");
  }

  const dados = usuarioDoc.data();

  if (
    dados.papel !== "dono" ||
    dados.ativo !== true ||
    !dados.restauranteId
  ) {
    throw new Error("Este usuário não tem permissão para acessar o painel.");
  }

  return dados;
}

// Se já estiver logado, verifica o acesso
onAuthStateChanged(auth, async (user) => {
  if (!user) return;

  try {
    await verificarUsuario(user);
    window.location.replace("painel.html");
  } catch (error) {
    console.error("Verificação de acesso:", error);
  }
});

// Realiza o login
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const senha = passwordInput.value;

  loginError.textContent = "";

  loginButton.disabled = true;
  loginButton.innerHTML = "Verificando acesso...";

  try {
    const resultado = await signInWithEmailAndPassword(
      auth,
      email,
      senha
    );

    await verificarUsuario(resultado.user);

    window.location.replace("painel.html");

  } catch (error) {
    console.error("Erro no login:", error);

    const mensagens = {
      "auth/invalid-credential": "E-mail ou senha incorretos.",
      "auth/user-not-found": "E-mail ou senha incorretos.",
      "auth/wrong-password": "E-mail ou senha incorretos.",
      "auth/invalid-email": "Digite um e-mail válido.",
      "auth/too-many-requests": "Muitas tentativas. Tente novamente mais tarde.",
      "auth/network-request-failed": "Verifique sua conexão com a internet."
    };

    loginError.textContent =
      mensagens[error.code] ||
      error.message ||
      "Não foi possível entrar. Tente novamente.";

    loginButton.disabled = false;
    loginButton.innerHTML = 'Entrar no painel <span>→</span>';
  }
});
