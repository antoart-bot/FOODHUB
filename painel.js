
import { db, auth } from "./firebase.js";

import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  getDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  getDocs,
  writeBatch,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// ==========================================
// CONFIGURAÇÕES
// ==========================================

let RESTAURANTE_ID = null;
let pedidos = [];
let produtos = [];
let categoriasCadastradas = [];

let filtroAtual = "todos";
let pararEscutaPedidos = null;
let pararEscutaProdutos = null;
let pararEscutaCategorias = null;
let categoriaEmEdicao = null;
let pararEscutaConfiguracoes = null;
let lojaAberta = true;
let criandoConfiguracao = false;

const $ = (seletor) => document.querySelector(seletor);

const sidebar = $("#sidebar");
const menuToggle = $("#menuToggle");
const currentDate = $("#currentDate");
const viewOrders = $("#viewOrders");
const ordersSection = $("#pedidos");
const refreshOrders = $("#refreshOrders");
const ordersContainer = $("#ordersContainer");
const productsContainer = $("#productsContainer");
const categoriesContainer = $("#categoriesContainer");
const productForm = $("#productForm");
const productCategory = $("#productCategory");
const lojaStatusIndicador = $("#lojaStatusIndicador");
const lojaStatusTexto = $("#lojaStatusTexto");
const lojaStatusDescricao = $("#lojaStatusDescricao");
const lojaStatusBotao = $("#lojaStatusBotao");

const categoryModalOverlay = $("#categoryModalOverlay");
const categoryModalList = $("#categoryModalList");
const categoryForm = $("#categoryForm");
const categoryNameInput = $("#categoryNameInput");
const categoryEditArea = $("#categoryEditArea");
const categoryEditInput = $("#categoryEditInput");

const filterButtons = document.querySelectorAll(".filter-button");

// ==========================================
// UTILITÁRIOS
// ==========================================

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function dinheiro(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function normalizar(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function dataPedido(timestamp) {
  if (!timestamp?.toDate) return "Data não disponível";

  return timestamp.toDate().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function hoje(timestamp) {
  if (!timestamp?.toDate) return false;

  const data = timestamp.toDate();
  const agora = new Date();

  return data.getDate() === agora.getDate()
    && data.getMonth() === agora.getMonth()
    && data.getFullYear() === agora.getFullYear();
}

function mostrarToast(mensagem) {
  let toast = $("#foodhubToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "foodhubToast";

    Object.assign(toast.style, {
      position: "fixed",
      bottom: "85px",
      right: "24px",
      padding: "14px 20px",
      background: "#171717",
      color: "#fff",
      borderRadius: "10px",
      fontSize: "14px",
      fontFamily: "DM Sans, sans-serif",
      boxShadow: "0 8px 30px rgba(0,0,0,.15)",
      zIndex: "11000"
    });

    document.body.appendChild(toast);
  }

  toast.textContent = mensagem;
  toast.style.display = "block";

  clearTimeout(toast.hideTimer);

  toast.hideTimer = setTimeout(() => {
    toast.style.display = "none";
  }, 3000);
}

function caminhoColecao(nome) {
  return collection(db, "restaurantes", RESTAURANTE_ID, nome);
}

function caminhoDocumento(colecaoNome, id) {
  return doc(db, "restaurantes", RESTAURANTE_ID, colecaoNome, id);
}

// ==========================================
// DATA ATUAL
// ==========================================

if (currentDate) {
  currentDate.textContent = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(new Date());
}

// ==========================================
// MENU MOBILE
// ==========================================

menuToggle?.addEventListener("click", () => {
  sidebar?.classList.toggle("open");
});

// ==========================================
// NOTIFICAÇÕES DE NOVOS PEDIDOS
// ==========================================

let pedidosInicializados = false;
let audioAlertas = null;

function criarBotaoAlertas() {
  document.querySelectorAll("#ativarAlertas").forEach(botao => {
  botao.remove();
});

  const botao = document.createElement("button");
  botao.id = "ativarAlertas";
  botao.type = "button";
  botao.textContent = "Ativar notificações";

  Object.assign(botao.style, {
    position: "fixed",
    bottom: "22px",
    right: "22px",
    zIndex: "12000",
    padding: "11px 17px",
    border: "1px solid #dedede",
    borderRadius: "7px",
    background: "#fff",
    color: "#252525",
    fontSize: "13px",
    fontWeight: "500",
    fontFamily: "inherit",
    cursor: "pointer",
    boxShadow: "0 3px 12px rgba(0,0,0,.07)",
    transition: "all .2s ease"
  });

  botao.addEventListener("mouseenter", () => {
    botao.style.background = "#f5f5f5";
    botao.style.borderColor = "#c8c8c8";
  });

  botao.addEventListener("mouseleave", () => {
    botao.style.background = "#fff";
    botao.style.borderColor = "#dedede";
  });

  botao.addEventListener("click", async () => {
    try {
      if ("Notification" in window) {
        if (Notification.permission === "default") {
          await Notification.requestPermission();
        }
      }

      const AudioContextAPI =
        window.AudioContext || window.webkitAudioContext;

      if (AudioContextAPI) {
        audioAlertas = new AudioContextAPI();

        if (audioAlertas.state === "suspended") {
          await audioAlertas.resume();
        }
      }

      if (
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        botao.textContent = "Notificações ativadas";
        mostrarToast("Notificações ativadas com sucesso!");
      } else {
        botao.textContent = "Som ativado";
        mostrarToast("Som ativado. Permita notificações no navegador.");
      }

    } catch (error) {
      console.error("Erro ao ativar alertas:", error);
      mostrarToast("Não foi possível ativar os alertas.");
    }
  });

  document.body.appendChild(botao);
}

function tocarAlertaPedido() {
  if (!audioAlertas || audioAlertas.state !== "running") return;

  const agora = audioAlertas.currentTime;

  [880, 660].forEach((frequencia, indice) => {
    const oscilador = audioAlertas.createOscillator();
    const volume = audioAlertas.createGain();

    oscilador.connect(volume);
    volume.connect(audioAlertas.destination);

    oscilador.frequency.value = frequencia;
    oscilador.type = "sine";

    const inicio = agora + indice * 0.2;

    volume.gain.setValueAtTime(0.0001, inicio);
    volume.gain.exponentialRampToValueAtTime(0.18, inicio + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.18);

    oscilador.start(inicio);
    oscilador.stop(inicio + 0.2);
  });
}

function alertarNovoPedido(documento) {
  const pedido = documento.data();
  const cliente = pedido.cliente?.nome || "Cliente";
  const total = dinheiro(pedido.total);

  tocarAlertaPedido();

  mostrarToast(`🔔 Novo pedido de ${cliente}!`);

  if (
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    const notificacao = new Notification("Novo pedido recebido!", {
      body: `${cliente} fez um pedido de ${total}.`,
      icon: "./favicon.ico",
      tag: documento.id
    });

    notificacao.onclick = () => {
      window.focus();

      ordersSection?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      notificacao.close();
    };
  }
}

criarBotaoAlertas();

document.addEventListener("click", (event) => {
  const isMobile = window.matchMedia("(max-width: 700px)").matches;

  if (!isMobile || !sidebar?.classList.contains("open")) return;

  if (
    !sidebar.contains(event.target) &&
    !menuToggle?.contains(event.target)
  ) {
    sidebar.classList.remove("open");
  }
});

document.querySelectorAll(".sidebar-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    sidebar?.classList.remove("open");
  });
});

// ==========================================
// NAVEGAÇÃO
// ==========================================

viewOrders?.addEventListener("click", () => {
  ordersSection?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  sidebar?.classList.remove("open");
});

// ==========================================
// FILTROS
// ==========================================

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((item) => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    filtroAtual = button.dataset.filter;

    renderizarPedidos();
  });
});

// ==========================================
// WHATSAPP
// ==========================================

function gerarLinkWhatsApp(pedido) {
  let telefone = String(pedido.cliente?.telefone || "").replace(/\D/g, "");

  if (!telefone.startsWith("55")) {
    telefone = "55" + telefone;
  }

  const cliente = pedido.cliente || {};
  const endereco = pedido.endereco || {};
  const itens = pedido.itens || [];

  const formatarValor = (valor) =>
    Number(valor || 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

  const subtotal = Number(
    pedido.subtotal ??
    itens.reduce((soma, item) => soma + Number(item.total || 0), 0)
  );

  const enderecoCompleto = [
    endereco.rua,
    endereco.referencia,
    endereco.bairro
  ].filter(Boolean).join(" - ");

  const listaItens = itens
    .map(item => `${item.quantidade}x ${item.nome}`)
    .join("\n");

  const mensagem = [
    `*BRASA BURGER | PEDIDO #${pedido.id.slice(0, 6).toUpperCase()}*`,
    "",
    `Olá, ${cliente.nome || "cliente"}!`,
    "Recebemos seu pedido. Confira os detalhes:",
    "",
    "*DADOS DO CLIENTE*",
    `Cliente: ${cliente.nome || "Não informado"}`,
    `Telefone: ${cliente.telefone || "Não informado"}`,
    ...(pedido.recebimento === "Entrega"
      ? [`Endereço: ${enderecoCompleto || "Não informado"}`]
      : []),
    "",
    "*SEU PEDIDO*",
    listaItens,
    "",
    "*RESUMO DO PAGAMENTO*",
    `Subtotal: R$ ${formatarValor(subtotal)}`,
    `Entrega: R$ ${formatarValor(pedido.taxaEntrega)}`,
    `*TOTAL: R$ ${formatarValor(pedido.total)}*`,
    "",
    `Pagamento: ${pedido.pagamento || "Não informado"}`,
    `Recebimento: ${pedido.recebimento || "Não informado"}`,
    ...(pedido.observacoes
      ? [`Observações: ${pedido.observacoes}`]
      : []),
    "",
    "Por favor, confirme se os dados estão corretos para darmos continuidade ao seu pedido.",
    "",
    "Obrigado pela preferência!",
    "*BRASA BURGER*"
  ].join("\n");

  return `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`;
}

// ==========================================
// STATUS DOS PEDIDOS
// ==========================================

function proximoStatus(status) {
  const etapas = {
    novo: {
      valor: "confirmado",
      texto: "Confirmar pedido"
    },
    confirmado: {
      valor: "preparando",
      texto: "Iniciar preparo"
    },
    preparando: {
      valor: "concluido",
      texto: "Concluir pedido"
    }
  };

  return etapas[status] || null;
}

async function atualizarStatus(pedidoId, novoStatus) {
  try {
    await updateDoc(
      caminhoDocumento("pedidos", pedidoId),
      { status: novoStatus }
    );

    mostrarToast("Status do pedido atualizado!");
  } catch (error) {
    console.error("Erro ao atualizar status:", error);
    mostrarToast("Não foi possível atualizar o pedido.");
  }
}

// ==========================================
// RENDERIZAR PEDIDOS
// ==========================================

function renderizarPedidos() {
  if (!ordersContainer) return;

  const filtrados = pedidos.filter((pedido) => {
    return filtroAtual === "todos" ||
      pedido.status === filtroAtual;
  });

  if (filtrados.length === 0) {
    ordersContainer.innerHTML = `
      <div class="empty-orders">
        <div class="empty-icon">▤</div>
        <h3>Nenhum pedido encontrado</h3>
        <p>Os pedidos recebidos aparecerão aqui automaticamente.</p>
      </div>
    `;
    return;
  }

  ordersContainer.innerHTML = filtrados.map((pedido) => {
    const cliente = pedido.cliente || {};
    const endereco = pedido.endereco || {};
    const itens = pedido.itens || [];
    const etapa = proximoStatus(pedido.status);

    const enderecoTexto = [
      endereco.rua,
      endereco.bairro,
      endereco.referencia
    ].filter(Boolean).join(" — ");

    const statusTexto = {
      novo: "Novo",
      confirmado: "Confirmado",
      preparando: "Em preparação",
      concluido: "Concluído",
      cancelado: "Cancelado"
    }[pedido.status] || pedido.status;

    return `
      <article class="order-card" data-status="${escapar(pedido.status)}">
        <div class="order-card-header">
          <div>
            <strong>Pedido #${escapar(pedido.id.slice(0, 6).toUpperCase())}</strong>
            <small>${escapar(dataPedido(pedido.criadoEm))}</small>
          </div>

          <span class="order-status ${escapar(pedido.status)}">
            ${escapar(statusTexto)}
          </span>
        </div>

        <div class="order-customer">
          <strong>${escapar(cliente.nome)}</strong>
          <span>Telefone: ${escapar(cliente.telefone)}</span>
        </div>

        <div class="order-items">
          <strong>Itens do pedido</strong>

          ${itens.map((item) => `
            <div class="order-item">
              <span>${escapar(item.quantidade)}x ${escapar(item.nome)}</span>
              <strong>${dinheiro(item.total)}</strong>
            </div>
          `).join("")}
        </div>

        <div class="order-details">
          <p><strong>Recebimento:</strong> ${escapar(pedido.recebimento)}</p>

          ${pedido.recebimento === "Entrega" ? `
            <p><strong>Endereço:</strong> ${escapar(enderecoTexto || "Não informado")}</p>
          ` : ""}

          <p><strong>Pagamento:</strong> ${escapar(pedido.pagamento)}</p>

          ${pedido.observacoes ? `
            <p><strong>Observações:</strong> ${escapar(pedido.observacoes)}</p>
          ` : ""}
        </div>

        <div class="order-total">
          <span>Total do pedido</span>
          <strong>${dinheiro(pedido.total)}</strong>
        </div>

        <div class="order-actions">
          <button
            class="delete-button"
            data-action="delete-order"
            data-id="${escapar(pedido.id)}"
          >
            Excluir pedido
          </button>

          <a
            class="secondary-button"
            href="${gerarLinkWhatsApp(pedido)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            Chamar no WhatsApp
          </a>

          ${etapa ? `
            <button
              class="primary-button"
              data-action="status"
              data-id="${escapar(pedido.id)}"
              data-next="${etapa.valor}"
            >
              ${etapa.texto}
            </button>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");
}

// ==========================================
// INDICADORES
// ==========================================

function atualizarIndicadores() {
  const pedidosHoje = pedidos.filter((pedido) => hoje(pedido.criadoEm));
  const pendentes = pedidos.filter(pedido => pedido.status === "novo");
  const preparando = pedidos.filter(pedido => pedido.status === "preparando");

  const faturamento = pedidosHoje
    .filter(pedido => pedido.status !== "cancelado")
    .reduce((total, pedido) => total + Number(pedido.total || 0), 0);

  $("#todayOrders").textContent = pedidosHoje.length;
  $("#pendingOrders").textContent = pendentes.length;
  $("#preparingOrders").textContent = preparando.length;
  $("#todayRevenue").textContent = dinheiro(faturamento);

  const contador = $("#newOrderCount");

  if (contador) {
    contador.textContent = pendentes.length;
  }
}


// ==========================================
// RELATÓRIOS DE VENDAS
// ==========================================

function atualizarRelatorios() {
  const periodo = $("#reportPeriod")?.value || "hoje";

  const agora = new Date();
  let dataInicial = null;

  if (periodo === "hoje") {
    dataInicial = new Date(
      agora.getFullYear(),
      agora.getMonth(),
      agora.getDate()
    );
  }

  if (periodo === "7dias") {
    dataInicial = new Date(
      agora.getFullYear(),
      agora.getMonth(),
      agora.getDate() - 6
    );
  }

  if (periodo === "30dias") {
    dataInicial = new Date(
      agora.getFullYear(),
      agora.getMonth(),
      agora.getDate() - 29
    );
  }

  // Ignora pedidos cancelados
  const pedidosValidos = pedidos.filter(pedido => {
    if (pedido.status === "cancelado") return false;

    if (!dataInicial) return true;

    const data = pedido.criadoEm?.toDate
      ? pedido.criadoEm.toDate()
      : pedido.criadoEm instanceof Date
        ? pedido.criadoEm
        : null;

    return data && data >= dataInicial && data <= agora;
  });

  // Faturamento
  const faturamento = pedidosValidos.reduce(
    (total, pedido) => total + Number(pedido.total || 0),
    0
  );

  // Quantidade de pedidos
  const quantidade = pedidosValidos.length;

  // Ticket médio
  const ticketMedio = quantidade > 0
    ? faturamento / quantidade
    : 0;

  if ($("#reportRevenue")) {
    $("#reportRevenue").textContent = dinheiro(faturamento);
  }

  if ($("#reportOrders")) {
    $("#reportOrders").textContent = quantidade;
  }

  if ($("#reportAverage")) {
    $("#reportAverage").textContent = dinheiro(ticketMedio);
  }

  // Produtos mais vendidos
  const vendasProdutos = {};

  pedidosValidos.forEach(pedido => {
    (pedido.itens || []).forEach(item => {
      const nome = item.nome || "Produto sem nome";
      const quantidadeItem = Number(item.quantidade || 0);

      vendasProdutos[nome] =
        (vendasProdutos[nome] || 0) + quantidadeItem;
    });
  });

  const produtosOrdenados = Object.entries(vendasProdutos)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const lista = $("#topProductsList");

  if (!lista) return;

  if (produtosOrdenados.length === 0) {
    lista.innerHTML = `
      <p>Nenhuma venda encontrada neste período.</p>
    `;
    return;
  }

  lista.innerHTML = produtosOrdenados.map(([nome, quantidade], indice) => `
    <div class="top-product-item">
      <div>
        <strong>${indice + 1}. ${escapar(nome)}</strong>
        <span>${quantidade} unidade(s) vendida(s)</span>
      </div>
    </div>
  `).join("");
}

// Atualiza quando o período é alterado
$("#reportPeriod")?.addEventListener("change", atualizarRelatorios);


// ==========================================
// AÇÕES DOS PEDIDOS
// ==========================================

ordersContainer?.addEventListener("click", async (event) => {
  const excluir = event.target.closest('[data-action="delete-order"]');
  const botaoStatus = event.target.closest('[data-action="status"]');

  if (excluir) {
    const pedidoId = excluir.dataset.id;

    if (!confirm("Tem certeza que deseja excluir este pedido? Essa ação não pode ser desfeita.")) {
      return;
    }

    try {
      await deleteDoc(caminhoDocumento("pedidos", pedidoId));
      mostrarToast("Pedido excluído com sucesso!");
    } catch (error) {
      console.error("Erro ao excluir pedido:", error);
      mostrarToast("Não foi possível excluir o pedido.");
    }

    return;
  }

  if (botaoStatus) {
    botaoStatus.disabled = true;
    await atualizarStatus(
      botaoStatus.dataset.id,
      botaoStatus.dataset.next
    );
  }
});

// ==========================================
// ESCUTA DOS PEDIDOS
// ==========================================

function iniciarEscutaPedidos() {
  if (!RESTAURANTE_ID) return;

  if (pararEscutaPedidos) pararEscutaPedidos();

  pedidosInicializados = false;

  const pedidosRef = caminhoColecao("pedidos");
  const consulta = query(pedidosRef, orderBy("criadoEm", "desc"));

  pararEscutaPedidos = onSnapshot(
    consulta,
    (snapshot) => {
      pedidos = snapshot.docs.map(documento => ({
        id: documento.id,
        ...documento.data()
      }));

      atualizarIndicadores();
      renderizarPedidos();
      atualizarRelatorios();

      // Primeira leitura: não notifica pedidos antigos.
      if (!pedidosInicializados) {
        pedidosInicializados = true;
        console.log("Pedidos iniciais carregados:", pedidos.length);
        return;
      }

      // Detecta somente pedidos adicionados depois da inicialização.
      snapshot.docChanges().forEach((mudanca) => {
        if (mudanca.type === "added") {
          alertarNovoPedido(mudanca.doc);
        }
      });

      console.log("Pedidos recebidos:", pedidos.length);
    },
    (error) => {
      console.error("Erro ao buscar pedidos:", error);
      mostrarToast("Erro ao carregar pedidos.");
    }
  );
}
// ==========================================
// CATEGORIAS
// ==========================================

function obterCategoriaDoProduto(dados) {
  return String(dados.categoria ?? dados["categoria "] ?? "").trim();
}

function renderizarCategorias() {
  if (categoryModalList) {
    if (categoriasCadastradas.length === 0) {
      categoryModalList.innerHTML = `
        <div class="category-modal-empty">
          Nenhuma categoria cadastrada ainda.
        </div>
      `;
    } else {
      categoryModalList.innerHTML = categoriasCadastradas
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        .map(categoria => `
          <article class="category-modal-item">
            <strong>${escapar(categoria.nome)}</strong>

            <div class="category-modal-actions">
              <button
                type="button"
                data-category-edit="${escapar(categoria.id)}"
              >
                Editar
              </button>

              <button
                type="button"
                class="category-delete"
                data-category-delete="${escapar(categoria.id)}"
              >
                Excluir
              </button>
            </div>
          </article>
        `).join("");
    }
  }

  if (categoriesContainer) {
    categoriesContainer.innerHTML = `
      <p>${categoriasCadastradas.length} categoria(s) cadastrada(s).</p>
    `;
  }

  atualizarSelectCategorias();
}

function atualizarSelectCategorias() {
  if (!productCategory) return;

  const valorAtual = productCategory.value;

  const categoriasOrdenadas = [...categoriasCadastradas]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  productCategory.innerHTML = `
    <option value="">Selecione uma categoria</option>
    ${categoriasOrdenadas.map(categoria => `
      <option value="${escapar(categoria.slug || normalizar(categoria.nome))}">
        ${escapar(categoria.nome)}
      </option>
    `).join("")}
  `;

  const aindaExiste = categoriasOrdenadas.some(categoria =>
    (categoria.slug || normalizar(categoria.nome)) === valorAtual
  );

  if (aindaExiste) {
    productCategory.value = valorAtual;
  }
}

async function sincronizarCategoriasAntigas() {
  const nomesEncontrados = new Map();

  produtos.forEach(produto => {
    if (!produto.categoria) return;

    const nome = produto.categoria
      .replace(/-/g, " ")
      .replace(/\b\w/g, letra => letra.toUpperCase());

    nomesEncontrados.set(normalizar(produto.categoria), nome);
  });

  const existentes = new Set(
    categoriasCadastradas.map(categoria =>
      normalizar(categoria.slug || categoria.nome)
    )
  );

  for (const [slug, nome] of nomesEncontrados) {
    if (existentes.has(slug)) continue;

    try {
      await setDoc(
        caminhoDocumento("categorias", slug),
        {
          nome,
          slug,
          criadoEm: new Date()
        }
      );
    } catch (error) {
      console.error("Erro ao importar categoria antiga:", error);
    }
  }
}

function iniciarEscutaCategorias() {
  if (pararEscutaCategorias) pararEscutaCategorias();

  pararEscutaCategorias = onSnapshot(
    caminhoColecao("categorias"),
    (snapshot) => {
      categoriasCadastradas = snapshot.docs.map(documento => ({
        id: documento.id,
        ...documento.data()
      }));

      renderizarCategorias();
    },
    (error) => {
      console.error("Erro ao carregar categorias:", error);
      mostrarToast("Erro ao carregar categorias.");
    }
  );
}

// ==========================================
// JANELA DE CATEGORIAS
// ==========================================

function abrirModalCategorias() {
  categoryModalOverlay?.classList.add("open");
  categoryNameInput.value = "";
  cancelarEdicaoCategoria();
  categoryNameInput.focus();
}

function fecharModalCategorias() {
  categoryModalOverlay?.classList.remove("open");
  categoryNameInput.value = "";
  cancelarEdicaoCategoria();
}

function cancelarEdicaoCategoria() {
  categoriaEmEdicao = null;
  categoryEditArea?.classList.remove("open");

  if (categoryEditInput) {
    categoryEditInput.value = "";
  }
}

$("#addCategoryButton")?.addEventListener("click", abrirModalCategorias);
$("#closeCategoryModal")?.addEventListener("click", fecharModalCategorias);
$("#cancelCategoryEdit")?.addEventListener("click", cancelarEdicaoCategoria);

categoryModalOverlay?.addEventListener("click", (event) => {
  if (event.target === categoryModalOverlay) {
    fecharModalCategorias();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    fecharModalCategorias();
  }
});

// ==========================================
// CRIAR CATEGORIA
// ==========================================

categoryForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const nome = categoryNameInput.value.trim();

  if (!nome) {
    mostrarToast("Digite o nome da categoria.");
    return;
  }

  const slug = normalizar(nome);

  const existe = categoriasCadastradas.some(categoria =>
    normalizar(categoria.slug || categoria.nome) === slug
  );

  if (existe) {
    mostrarToast("Essa categoria já existe.");
    return;
  }

  const botao = $("#saveCategoryButton");
  botao.disabled = true;

  try {
    await setDoc(
      caminhoDocumento("categorias", slug),
      {
        nome,
        slug,
        criadoEm: new Date()
      }
    );

    categoryNameInput.value = "";
    mostrarToast("Categoria criada com sucesso!");
    categoryNameInput.focus();

  } catch (error) {
    console.error("Erro ao criar categoria:", error);
    mostrarToast("Não foi possível criar a categoria.");
  } finally {
    botao.disabled = false;
  }
});

// ==========================================
// EDITAR CATEGORIA
// ==========================================

categoryModalList?.addEventListener("click", (event) => {
  const botaoEditar = event.target.closest("[data-category-edit]");
  const botaoExcluir = event.target.closest("[data-category-delete]");

  if (botaoEditar) {
    const categoria = categoriasCadastradas.find(
      item => item.id === botaoEditar.dataset.categoryEdit
    );

    if (!categoria) return;

    categoriaEmEdicao = categoria;

    categoryEditInput.value = categoria.nome;
    categoryEditArea.classList.add("open");
    categoryEditInput.focus();

    return;
  }

  if (botaoExcluir) {
    excluirCategoria(botaoExcluir.dataset.categoryDelete);
  }
});

$("#saveCategoryEdit")?.addEventListener("click", salvarEdicaoCategoria);

categoryEditInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    salvarEdicaoCategoria();
  }
});

async function salvarEdicaoCategoria() {
  if (!categoriaEmEdicao) return;

  const novoNome = categoryEditInput.value.trim();

  if (!novoNome) {
    mostrarToast("Digite o novo nome da categoria.");
    return;
  }

  const novoSlug = normalizar(novoNome);

  const existe = categoriasCadastradas.some(categoria =>
    categoria.id !== categoriaEmEdicao.id &&
    normalizar(categoria.slug || categoria.nome) === novoSlug
  );

  if (existe) {
    mostrarToast("Já existe uma categoria com esse nome.");
    return;
  }

  try {
    const produtosRef = caminhoColecao("produtos");
    const snapshot = await getDocs(produtosRef);
    const lote = writeBatch(db);

    snapshot.docs.forEach(documento => {
      const dados = documento.data();
      const categoriaProduto = obterCategoriaDoProduto(dados);

      if (
        normalizar(categoriaProduto) ===
        normalizar(categoriaEmEdicao.slug || categoriaEmEdicao.nome)
      ) {
        lote.update(documento.ref, {
          categoria: novoSlug
        });
      }
    });

    lote.update(
      caminhoDocumento("categorias", categoriaEmEdicao.id),
      {
        nome: novoNome,
        slug: novoSlug
      }
    );

    await lote.commit();

    cancelarEdicaoCategoria();
    mostrarToast("Categoria atualizada com sucesso!");

  } catch (error) {
    console.error("Erro ao editar categoria:", error);
    mostrarToast("Não foi possível editar a categoria.");
  }
}

// ==========================================
// EXCLUIR CATEGORIA
// ==========================================

async function excluirCategoria(categoriaId) {
  const categoria = categoriasCadastradas.find(
    item => item.id === categoriaId
  );

  if (!categoria) return;

  try {
    const snapshot = await getDocs(caminhoColecao("produtos"));

    const categoriaSlug = normalizar(
      categoria.slug || categoria.nome
    );

    const vinculados = snapshot.docs.filter(documento => {
      const dados = documento.data();

      return normalizar(obterCategoriaDoProduto(dados)) === categoriaSlug;
    });

    if (vinculados.length > 0) {
      mostrarToast(
        `Existem ${vinculados.length} produto(s) nessa categoria. Altere a categoria deles primeiro.`
      );
      return;
    }

    const confirmarExclusao = window.confirm(
      `Deseja excluir a categoria "${categoria.nome}"?`
    );

    if (!confirmarExclusao) return;

    await deleteDoc(
      caminhoDocumento("categorias", categoria.id)
    );

    if (categoriaEmEdicao?.id === categoria.id) {
      cancelarEdicaoCategoria();
    }

    mostrarToast("Categoria excluída com sucesso!");

  } catch (error) {
    console.error("Erro ao excluir categoria:", error);
    mostrarToast("Não foi possível excluir a categoria.");
  }
}

// ==========================================
// ESCUTA DOS PRODUTOS
// ==========================================

function iniciarEscutaProdutos() {
  if (pararEscutaProdutos) pararEscutaProdutos();

  pararEscutaProdutos = onSnapshot(
    caminhoColecao("produtos"),
    async (snapshot) => {
      produtos = snapshot.docs.map(documento => {
        const dados = documento.data();

        return {
          ...dados,
          id: documento.id,
          nome: String(dados.nome ?? dados["nome "] ?? "").trim(),
          categoria: obterCategoriaDoProduto(dados)
        };
      });

      renderizarProdutos();

      await sincronizarCategoriasAntigas();
    },
    (error) => {
      console.error("Erro ao carregar produtos:", error);
      mostrarToast("Erro ao carregar o cardápio.");
    }
  );
}

// ==========================================
// RENDERIZAR PRODUTOS
// ==========================================

function nomeCategoria(slug) {
  const categoria = categoriasCadastradas.find(item =>
    normalizar(item.slug || item.nome) === normalizar(slug)
  );

  if (categoria) return categoria.nome;

  return String(slug || "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, letra => letra.toUpperCase());
}

function renderizarProdutos() {
  if (!productsContainer) return;

  if (produtos.length === 0) {
    productsContainer.innerHTML = "<p>Nenhum produto cadastrado.</p>";
    return;
  }

  productsContainer.innerHTML = produtos.map(produto => `
    <article class="managed-product">
      <div>
        <strong>${escapar(produto.nome)}</strong>
        <span>${escapar(nomeCategoria(produto.categoria))}</span>
        <small>${dinheiro(produto.preco)}</small>
        <small>${produto.disponivel ? "Disponível" : "Indisponível"}</small>
      </div>

      <div class="managed-product-actions">
        <button
          type="button"
          class="secondary-button"
          data-product-edit="${escapar(produto.id)}"
        >
          Editar
        </button>

        <button
          type="button"
          class="delete-button"
          data-product-delete="${escapar(produto.id)}"
        >
          Excluir
        </button>
      </div>
    </article>
  `).join("");
}

// ==========================================
// CADASTRAR OU EDITAR PRODUTO
// ==========================================

productForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const produtoId = $("#productId").value;

  const produto = {
    nome: $("#productName").value.trim(),
    categoria: productCategory.value,
    descricao: $("#productDescription").value.trim(),
    preco: Number($("#productPrice").value),
    tag: $("#productTag").value.trim(),
    disponivel: $("#productAvailable").checked
  };

  if (!produto.nome || !produto.categoria || produto.preco < 0) {
    mostrarToast("Preencha os dados corretamente.");
    return;
  }

  const categoriaExiste = categoriasCadastradas.some(categoria =>
    (categoria.slug || normalizar(categoria.nome)) === produto.categoria
  );

  if (!categoriaExiste) {
    mostrarToast("Selecione uma categoria válida.");
    return;
  }

  const botao = $("#saveProduct");
  botao.disabled = true;

  try {
    if (produtoId) {
      await updateDoc(
        caminhoDocumento("produtos", produtoId),
        produto
      );

      mostrarToast("Produto atualizado!");
    } else {
      await addDoc(caminhoColecao("produtos"), produto);
      mostrarToast("Produto cadastrado!");
    }

    productForm.reset();

    $("#productId").value = "";
    $("#productFormTitle").textContent = "Adicionar produto";
    $("#saveProduct").textContent = "Salvar produto";
    $("#cancelProductEdit").hidden = true;
    $("#productAvailable").checked = true;

  } catch (error) {
    console.error("Erro ao salvar produto:", error);
    mostrarToast("Não foi possível salvar o produto.");
  } finally {
    botao.disabled = false;
  }
});

// ==========================================
// EDITAR OU EXCLUIR PRODUTO
// ==========================================

productsContainer?.addEventListener("click", async (event) => {
  const editar = event.target.closest("[data-product-edit]");
  const excluir = event.target.closest("[data-product-delete]");

  if (editar) {
    const produto = produtos.find(
      item => item.id === editar.dataset.productEdit
    );

    if (!produto) return;

    $("#productId").value = produto.id;
    $("#productName").value = produto.nome || "";
    $("#productCategory").value = produto.categoria || "";
    $("#productDescription").value = produto.descricao || "";
    $("#productPrice").value = produto.preco ?? "";
    $("#productTag").value = produto.tag || "";
    $("#productAvailable").checked = produto.disponivel !== false;

    $("#productFormTitle").textContent = "Editar produto";
    $("#saveProduct").textContent = "Salvar alterações";
    $("#cancelProductEdit").hidden = false;

    productForm.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    return;
  }

  if (excluir) {
    const produtoId = excluir.dataset.productDelete;
    const produto = produtos.find(item => item.id === produtoId);

    if (!produto) return;

    if (!confirm(`Deseja realmente excluir "${produto.nome}" do cardápio?`)) {
      return;
    }

    try {
      await deleteDoc(caminhoDocumento("produtos", produtoId));
      mostrarToast("Produto excluído!");
    } catch (error) {
      console.error("Erro ao excluir produto:", error);
      mostrarToast("Não foi possível excluir o produto.");
    }
  }
});

// ==========================================
// CANCELAR EDIÇÃO DO PRODUTO
// ==========================================

$("#cancelProductEdit")?.addEventListener("click", () => {
  productForm.reset();

  $("#productId").value = "";
  $("#productFormTitle").textContent = "Adicionar produto";
  $("#saveProduct").textContent = "Salvar produto";
  $("#cancelProductEdit").hidden = true;
  $("#productAvailable").checked = true;
});

// ==========================================
// DADOS E CONTATO DA LOJA
// ==========================================

const storeName = $("#storeName");
const storeAddress = $("#storeAddress");
const storePhone = $("#storePhone");
const storeWhatsapp = $("#storeWhatsapp");
const saveStoreInfo = $("#saveStoreInfo");

let dadosLojaEmEdicao = false;

// Detecta quando o usuário começa a editar os campos
[
  storeName,
  storeAddress,
  storePhone,
  storeWhatsapp
].forEach(input => {
  input?.addEventListener("input", () => {
    dadosLojaEmEdicao = true;
  });
});

// Carrega os dados salvos no Firebase
function carregarDadosLoja(dados) {
  if (dadosLojaEmEdicao) return;

  if (storeName) {
    storeName.value = dados.nome || "";
  }

  if (storeAddress) {
    storeAddress.value = dados.endereco || "";
  }

  if (storePhone) {
    storePhone.value = dados.telefone || "";
  }

  if (storeWhatsapp) {
    storeWhatsapp.value = dados.whatsapp || "";
  }
}

// Salva os dados no Firebase
saveStoreInfo?.addEventListener("click", async () => {
  if (!RESTAURANTE_ID) {
    mostrarToast("Restaurante não identificado.");
    return;
  }

  const dados = {
    nome: storeName?.value.trim() || "",
    endereco: storeAddress?.value.trim() || "",
    telefone: storePhone?.value.trim() || "",
    whatsapp: storeWhatsapp?.value.replace(/\D/g, "") || ""
  };

  if (!dados.nome) {
    mostrarToast("Informe o nome do restaurante.");
    storeName?.focus();
    return;
  }

  saveStoreInfo.disabled = true;
  saveStoreInfo.textContent = "Salvando...";

  try {
    const configuracaoRef = doc(
      db,
      "restaurantes",
      RESTAURANTE_ID,
      "configuracoes",
      "geral"
    );

    await updateDoc(configuracaoRef, dados);

    dadosLojaEmEdicao = false;

    mostrarToast("Dados da loja salvos com sucesso!");

  } catch (error) {
    console.error("Erro ao salvar dados da loja:", error);
    mostrarToast("Não foi possível salvar os dados da loja.");
  } finally {
    saveStoreInfo.disabled = false;
    saveStoreInfo.textContent = "Salvar dados da loja";
  }
});

// ==========================================
// FUNCIONAMENTO DA LOJA
// ==========================================

function renderizarStatusLoja() {
  if (!lojaStatusTexto || !lojaStatusBotao) return;

  if (lojaAberta) {
    lojaStatusTexto.textContent = "Loja aberta";
    lojaStatusDescricao.textContent =
      "Sua loja está recebendo pedidos normalmente.";

    lojaStatusBotao.textContent = "Fechar loja";

    lojaStatusIndicador?.classList.remove("is-closed");
    lojaStatusIndicador?.classList.add("is-open");
  } else {
    lojaStatusTexto.textContent = "Loja fechada";
    lojaStatusDescricao.textContent =
      "Os clientes não poderão finalizar novos pedidos.";

    lojaStatusBotao.textContent = "Abrir loja";

    lojaStatusIndicador?.classList.remove("is-open");
    lojaStatusIndicador?.classList.add("is-closed");
  }

  lojaStatusBotao.disabled = false;
}

function iniciarEscutaConfiguracoes() {
  if (!RESTAURANTE_ID) return;

  if (pararEscutaConfiguracoes) {
    pararEscutaConfiguracoes();
  }

  const configuracaoRef = doc(
    db,
    "restaurantes",
    RESTAURANTE_ID,
    "configuracoes",
    "geral"
  );

  pararEscutaConfiguracoes = onSnapshot(
    configuracaoRef,
    async (snapshot) => {
      if (!snapshot.exists()) {
        if (!criandoConfiguracao) {
          criandoConfiguracao = true;

          try {
            await setDoc(
              configuracaoRef,
              { aberto: true },
              { merge: true }
            );
          } catch (error) {
            console.error("Erro ao criar configurações:", error);
            mostrarToast("Não foi possível carregar o funcionamento.");
          } finally {
            criandoConfiguracao = false;
          }
        }

        return;
      }

      const dados = snapshot.data();

      carregarDadosLoja(dados);
      carregarHorarios(dados);

      lojaAberta = dados.aberto !== false;

      renderizarStatusLoja();
      carregarConfiguracaoEntrega(dados);

      console.log(
        "Funcionamento da loja:",
        lojaAberta ? "Aberta" : "Fechada"
      );
    },
    (error) => {
      console.error("Erro ao escutar configurações:", error);
      mostrarToast("Erro ao carregar funcionamento da loja.");
    }
  );
}

lojaStatusBotao?.addEventListener("click", async () => {
  if (!RESTAURANTE_ID || !lojaStatusBotao) return;

  const novoStatus = !lojaAberta;

  lojaStatusBotao.disabled = true;
  lojaStatusBotao.textContent = "Salvando...";

  try {
    const configuracaoRef = doc(
      db,
      "restaurantes",
      RESTAURANTE_ID,
      "configuracoes",
      "geral"
    );

    await updateDoc(configuracaoRef, {
      aberto: novoStatus
    });

    mostrarToast(
      novoStatus
        ? "Loja aberta com sucesso!"
        : "Loja fechada com sucesso!"
    );

  } catch (error) {
    console.error("Erro ao alterar funcionamento:", error);
    mostrarToast("Não foi possível alterar o funcionamento.");

    lojaStatusBotao.disabled = false;
    renderizarStatusLoja();
  }
});


// ==========================================
// HORÁRIOS DE FUNCIONAMENTO
// ==========================================

const diasSemana = [
  "Segunda",
  "Terca",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sabado",
  "Domingo"
];

const saveBusinessHours = $("#saveBusinessHours");

// Carrega os horários do Firebase
function carregarHorarios(dados) {
  const horarios = dados.horarios || {};
  $("#businessHoursList")?.classList.add("loaded");
  diasSemana.forEach(dia => {
    const horario = horarios[dia] || {};

    const abertura = $(`#hours${dia}Abertura`);
    const fechamento = $(`#hours${dia}Fechamento`);
    const fechado = $(`#hours${dia}Fechado`);

    if (abertura) {
      abertura.value = horario.abertura || "18:00";
    }

    if (fechamento) {
      fechamento.value = horario.fechamento || "23:00";
    }

    if (fechado) {
      fechado.checked = horario.fechado === true;
    }
  });
}

// Salva os horários no Firebase
saveBusinessHours?.addEventListener("click", async () => {
  if (!RESTAURANTE_ID) {
    mostrarToast("Restaurante não identificado.");
    return;
  }

  const horarios = {};

  for (const dia of diasSemana) {
    const abertura = $(`#hours${dia}Abertura`)?.value;
    const fechamento = $(`#hours${dia}Fechamento`)?.value;
    const fechado = $(`#hours${dia}Fechado`)?.checked;

    if (!fechado && (!abertura || !fechamento)) {
      mostrarToast(`Preencha os horários de ${dia}.`);
      return;
    }

    if (!fechado && abertura >= fechamento) {
      mostrarToast(`O fechamento de ${dia} deve ser depois da abertura.`);
      return;
    }

    horarios[dia] = {
      abertura: abertura || "18:00",
      fechamento: fechamento || "23:00",
      fechado: fechado === true
    };
  }

  saveBusinessHours.disabled = true;
  saveBusinessHours.textContent = "Salvando...";

  try {
    const configuracaoRef = doc(
      db,
      "restaurantes",
      RESTAURANTE_ID,
      "configuracoes",
      "geral"
    );

    await updateDoc(configuracaoRef, {
      horarios
    });

    mostrarToast("Horários salvos com sucesso!");

  } catch (error) {
    console.error("Erro ao salvar horários:", error);
    mostrarToast("Não foi possível salvar os horários.");
  } finally {
    saveBusinessHours.disabled = false;
    saveBusinessHours.textContent = "Salvar horários";
  }
});


// ==========================================
// CONFIGURAÇÃO DAS TAXAS DE ENTREGA
// ==========================================

let deliveryMode = "fixa";
let fixedDeliveryFee = 0;
let deliveryRegions = [];

const deliveryModeInput = $("#deliveryMode");
const fixedDeliveryInput = $("#fixedDeliveryFee");
const fixedDeliveryArea = $("#fixedDeliveryArea");
const regionalDeliveryArea = $("#regionalDeliveryArea");
const deliveryRegionForm = $("#deliveryRegionForm");
const deliveryRegionName = $("#deliveryRegionName");
const deliveryRegionFee = $("#deliveryRegionFee");
const deliveryRegionsList = $("#deliveryRegionsList");
const saveDeliveryButton = $("#saveDeliverySettings");

// Mostra a opção escolhida
function atualizarModoEntrega() {
  if (!deliveryModeInput) return;

  deliveryMode = deliveryModeInput.value;

  if (fixedDeliveryArea) {
    fixedDeliveryArea.hidden = deliveryMode !== "fixa";
  }

  if (regionalDeliveryArea) {
    regionalDeliveryArea.hidden = deliveryMode !== "regiao";
  }
}

deliveryModeInput?.addEventListener("change", atualizarModoEntrega);

// Carrega as configurações salvas no Firebase
function carregarConfiguracaoEntrega(dados) {
  deliveryMode = dados.deliveryMode || "fixa";
  fixedDeliveryFee = Number(dados.fixedDeliveryFee || 0);
  deliveryRegions = Array.isArray(dados.deliveryRegions)
    ? dados.deliveryRegions
    : [];

  if (deliveryModeInput) {
    deliveryModeInput.value = deliveryMode;
  }

  if (fixedDeliveryInput) {
    fixedDeliveryInput.value = fixedDeliveryFee.toFixed(2);
  }

  atualizarModoEntrega();
  renderizarRegioesEntrega();
}

// Mostra os bairros cadastrados
function renderizarRegioesEntrega() {
  if (!deliveryRegionsList) return;

  if (deliveryRegions.length === 0) {
    deliveryRegionsList.innerHTML = `
      <p>Nenhuma região cadastrada.</p>
    `;
    return;
  }

  deliveryRegionsList.innerHTML = deliveryRegions.map((regiao, indice) => `
    <article class="delivery-region-item">
      <div>
        <strong>${escapar(regiao.nome)}</strong>
        <span>${dinheiro(regiao.taxa)}</span>
      </div>

      <div>
        <button
          type="button"
          data-region-edit="${indice}"
        >
          Editar
        </button>

        <button
          type="button"
          data-region-delete="${indice}"
        >
          Excluir
        </button>
      </div>
    </article>
  `).join("");
}

// Adiciona uma região
deliveryRegionForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  const nome = deliveryRegionName.value.trim();
  const taxa = Number(deliveryRegionFee.value);

  if (!nome || !Number.isFinite(taxa) || taxa < 0) {
    mostrarToast("Informe um bairro e uma taxa válida.");
    return;
  }

  const duplicada = deliveryRegions.some(regiao =>
    normalizar(regiao.nome) === normalizar(nome)
  );

  if (duplicada) {
    mostrarToast("Esse bairro já está cadastrado.");
    return;
  }

  deliveryRegions.push({ nome, taxa });

  deliveryRegionForm.reset();
  renderizarRegioesEntrega();

  mostrarToast("Região adicionada. Clique em salvar configuração.");
});

// Editar ou excluir uma região
deliveryRegionsList?.addEventListener("click", (event) => {
  const editar = event.target.closest("[data-region-edit]");
  const excluir = event.target.closest("[data-region-delete]");

  if (editar) {
    const indice = Number(editar.dataset.regionEdit);
    const regiao = deliveryRegions[indice];

    if (!regiao) return;

    const novoNome = prompt("Nome do bairro:", regiao.nome);

    if (novoNome === null || !novoNome.trim()) return;

    const nomeLimpo = novoNome.trim();

    const duplicada = deliveryRegions.some((item, i) =>
      i !== indice &&
      normalizar(item.nome) === normalizar(nomeLimpo)
    );

    if (duplicada) {
      mostrarToast("Esse bairro já está cadastrado.");
      return;
    }

    const novaTaxa = prompt(
      "Valor da entrega (R$):",
      String(regiao.taxa).replace(".", ",")
    );

    if (novaTaxa === null) return;

    const taxa = Number(novaTaxa.replace(",", "."));

    if (!Number.isFinite(taxa) || taxa < 0) {
      mostrarToast("Informe uma taxa válida.");
      return;
    }

    deliveryRegions[indice] = {
      nome: nomeLimpo,
      taxa
    };

    renderizarRegioesEntrega();
    mostrarToast("Região editada. Clique em salvar configuração.");
    return;
  }

  if (excluir) {
    const indice = Number(excluir.dataset.regionDelete);

    if (!deliveryRegions[indice]) return;

    if (!confirm(`Excluir a região "${deliveryRegions[indice].nome}"?`)) {
      return;
    }

    deliveryRegions.splice(indice, 1);
    renderizarRegioesEntrega();

    mostrarToast("Região removida. Clique em salvar configuração.");
  }
});

// Salva tudo no Firebase
saveDeliveryButton?.addEventListener("click", async () => {
  if (!RESTAURANTE_ID) return;

  const modo = deliveryModeInput?.value || "fixa";
  const taxaFixa = Number(fixedDeliveryInput?.value);

  if (
    modo === "fixa" &&
    (!Number.isFinite(taxaFixa) || taxaFixa < 0)
  ) {
    mostrarToast("Informe uma taxa fixa válida.");
    return;
  }

  saveDeliveryButton.disabled = true;
  saveDeliveryButton.textContent = "Salvando...";

  try {
    const configuracaoRef = doc(
      db,
      "restaurantes",
      RESTAURANTE_ID,
      "configuracoes",
      "geral"
    );

    await updateDoc(configuracaoRef, {
      deliveryMode: modo,
      fixedDeliveryFee: modo === "fixa" ? taxaFixa : 0,
      deliveryRegions: deliveryRegions
    });

    mostrarToast("Configuração de entrega salva!");

  } catch (error) {
    console.error("Erro ao salvar taxas de entrega:", error);
    mostrarToast("Não foi possível salvar as taxas.");
  } finally {
    saveDeliveryButton.disabled = false;
    saveDeliveryButton.textContent = "Salvar configuração de entrega";
  }
});

// ==========================================
// SAIR DA CONTA
// ==========================================

const logoutButton = $("#logoutButton");
const logoutModal = $("#logoutModal");
const cancelLogout = $("#cancelLogout");
const confirmLogout = $("#confirmLogout");

logoutButton?.addEventListener("click", () => {
  logoutModal?.classList.add("active");
});

cancelLogout?.addEventListener("click", () => {
  logoutModal?.classList.remove("active");
});

logoutModal?.addEventListener("click", (event) => {
  if (event.target === logoutModal) {
    logoutModal.classList.remove("active");
  }
});

confirmLogout?.addEventListener("click", async () => {
  confirmLogout.disabled = true;
  confirmLogout.textContent = "Saindo...";

  try {
    await signOut(auth);
    window.location.href = "login.html";
  } catch (error) {
    console.error("Erro ao sair da conta:", error);

    mostrarToast("Não foi possível sair da conta.");

    confirmLogout.disabled = false;
    confirmLogout.textContent = "Sim, sair";
  }
});

// ==========================================
// AUTENTICAÇÃO E IDENTIFICAÇÃO DA LOJA
// ==========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  try {
    const usuarioDoc = await getDoc(
      doc(db, "usuarios", user.uid)
    );

    if (!usuarioDoc.exists()) {
      alert("Cadastro de usuário não encontrado.");
      return;
    }

    const dadosUsuario = usuarioDoc.data();

    if (
      dadosUsuario.papel !== "dono" ||
      dadosUsuario.ativo !== true ||
      !dadosUsuario.restauranteId
    ) {
      alert("Você não tem permissão para acessar este painel.");
      return;
    }

    RESTAURANTE_ID = dadosUsuario.restauranteId;

    console.log("Restaurante identificado:", RESTAURANTE_ID);

    iniciarEscutaPedidos();
    iniciarEscutaCategorias();
    iniciarEscutaProdutos();
    iniciarEscutaConfiguracoes();

  } catch (error) {
    console.error("Erro ao identificar restaurante:", error);
    alert("Não foi possível carregar os dados do restaurante.");
  }
});

console.log("FoodHub: painel carregado com sucesso!");

