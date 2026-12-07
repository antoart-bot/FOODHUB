
import { db } from "./firebase.js";

import {
  collection,
  getDocs,
  doc,
  onSnapshot,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// ==========================================
// CONFIGURAÇÕES DO FOODHUB
// ==========================================

console.log("FoodHub conectado ao Firebase!");

const CONFIG = {
  currency: "BRL"
};

const RESTAURANTE_ID = "brasa-burger";

// ==========================================
// DADOS DO RESTAURANTE
// ==========================================

let restaurantConfig = {
  nome: "Brasa Burger",
  whatsapp: "",
  taxaEntrega: 0,
  aberto: true,
  horarioAbertura: "18:00",
  horarioFechamento: "23:00",
  pixAtivo: false,
  pixTipo: "",
  pixChave: "",
  pixTitular: "",
  dinheiroAtivo: true,
  cartaoAtivo: true,
  retiradaAtiva: true,
  localAtivo: true,
  deliveryMode: "fixa",
  fixedDeliveryFee: 0,
  deliveryRegions: [],
};

// ==========================================
// PRODUTOS
// ==========================================

let products = [];

const productImages = {
  "brasa-classico": "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=700&q=80",
  "duplo-fogo": "https://images.unsplash.com/photo-1553979459-d2229ba7433a?auto=format&fit=crop&w=700&q=80",
  "cheese-bacon": "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80",
  "batata-da-casa": "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=700&q=80",
  "onion-rings": "https://images.unsplash.com/photo-1639024471283-03518883512d?auto=format&fit=crop&w=700&q=80",
  "refrigerante-lata": "https://images.unsplash.com/photo-1629203851122-3726ecdf080e?auto=format&fit=crop&w=700&q=80"
};

// ==========================================
// CARRINHO E ESTADOS
// ==========================================

let cart = [];
let activeCategory = "todos";

const $ = (selector) => document.querySelector(selector);

const money = (value) => Number(value || 0).toLocaleString("pt-BR", {
  style: "currency",
  currency: CONFIG.currency
});

// ==========================================
// CÁLCULO DA TAXA DE ENTREGA
// ==========================================

function calcularTaxaEntrega(bairro) {
  if (restaurantConfig.deliveryMode === "regiao") {
    if (!bairro) return 0;

    const regiao = (restaurantConfig.deliveryRegions || []).find(
      item => normalizarBairro(item.nome) === normalizarBairro(bairro)
    );

    return regiao ? Number(regiao.taxa) : null;
  }

  return Number(restaurantConfig.fixedDeliveryFee) || 0;
}

function normalizarBairro(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// ==========================================
// CARREGAR CONFIGURAÇÕES DO RESTAURANTE
// ==========================================


function loadRestaurantConfig() {
  const configRef = doc(
    db,
    "restaurantes",
    RESTAURANTE_ID,
    "configuracoes",
    "geral"
  );

  onSnapshot(configRef, (snapshot) => {
    if (!snapshot.exists()) {
      console.warn("Configurações do restaurante não encontradas.");
      return;
    }

    const dados = Object.fromEntries(
      Object.entries(snapshot.data()).map(([chave, valor]) => [
        chave.trim(),
        typeof valor === "string" ? valor.trim() : valor
      ])
    );

    restaurantConfig = {
      ...restaurantConfig,
      ...dados
    };

    const aberto = restaurantConfig.aberto === true;

    const announcement = document.querySelector("#announcement");
    const statusMessage = document.querySelector("#statusMessage");
    const statusHint = document.querySelector("#statusHint");
    const submitOrder = document.querySelector("#submitOrder");

    if (announcement) {
      announcement.classList.toggle("is-open", aberto);
      announcement.classList.toggle("is-closed", !aberto);
    }

    if (statusMessage) {
      statusMessage.textContent = aberto
        ? "Estamos recebendo pedidos"
        : "Estamos fechados no momento";
    }

    if (statusHint) {
      statusHint.textContent = aberto
        ? "Chama a gente pelo WhatsApp"
        : "Voltamos em breve";
    }

    if (submitOrder) {
      submitOrder.disabled = !aberto;
      submitOrder.setAttribute("aria-disabled", String(!aberto));

      submitOrder.textContent = aberto
        ? "Enviar pedido"
        : "Restaurante fechado";
    }

    console.log("Status atualizado em tempo real:", aberto);

    updateCart();

  }, (error) => {
    console.error("Erro ao acompanhar configurações:", error);
  });
}


// ==========================================
// CARREGAR PRODUTOS DO FIRESTORE
// ==========================================

async function loadProducts() {
  try {
    const productsRef = collection(
      db,
      "restaurantes",
      RESTAURANTE_ID,
      "produtos"
    );

    const snapshot = await getDocs(productsRef);

    products = snapshot.docs.map((documento) => {
      const dadosOriginais = documento.data();

      const dados = Object.fromEntries(
        Object.entries(dadosOriginais).map(([chave, valor]) => [
          chave.trim(),
          typeof valor === "string" ? valor.trim() : valor
        ])
      );

      return {
        ...dados,
        id: documento.id,
        name: dados.nome,
        category: dados.categoria,
        description: dados.descricao,
        price: dados.preco,
        tag: dados.tag,
        image: productImages[documento.id] || ""
      };

    }).filter((produto) => produto.disponivel === true);

    renderProducts();

    console.log("Produtos carregados do FoodHub:", products);

  } catch (error) {
    console.error("Erro ao carregar produtos:", error);
    showToast("Não foi possível carregar o cardápio.");
  }
}

// ==========================================
// RENDERIZAR PRODUTOS
// ==========================================

function renderProducts() {
  const filtered = activeCategory === "todos"
    ? products
    : products.filter((produto) => produto.category === activeCategory);

  $("#productGrid").innerHTML = filtered.map((produto) => `
    <article class="product-card">

      <div
        class="product-image"
        style="background-image:url('${produto.image}')"
      >
        <span class="product-tag">${produto.tag || ""}</span>
      </div>

      <div class="product-info">

        <div class="product-topline">
          <h3>${produto.name}</h3>
          <span class="product-price">${money(produto.price)}</span>
        </div>

        <p>${produto.description || ""}</p>

        <button class="add-button" data-add="${produto.id}">
          Adicionar ao pedido <span>+</span>
        </button>

      </div>
    </article>
  `).join("");

  document.querySelectorAll(".product-card").forEach((card, index) => {
    card.classList.add("reveal-item");
    card.style.setProperty("--reveal-delay", `${index * 100}ms`);

    if ("IntersectionObserver" in window) {
      const cardObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            cardObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1 });

      cardObserver.observe(card);

    } else {
      card.classList.add("is-visible");
    }
  });
}

// ==========================================
// ADICIONAR PRODUTO AO CARRINHO
// ==========================================

function addToCart(id) {
  const item = cart.find((produto) => produto.id === id);

  if (item) {
    item.quantity++;
  } else {
    const produto = products.find((produto) => produto.id === id);

    if (!produto) return;

    cart.push({
      ...produto,
      quantity: 1
    });
  }

  updateCart();
  showToast("Adicionado à sua sacola!");
}

// ==========================================
// ALTERAR QUANTIDADE
// ==========================================

function changeQuantity(id, delta) {
  const item = cart.find((produto) => produto.id === id);

  if (!item) return;

  item.quantity += delta;

  if (item.quantity <= 0) {
    cart = cart.filter((produto) => produto.id !== id);
  }

  updateCart();
}

// ==========================================
// ATUALIZAR CARRINHO
// ==========================================

function updateCart() {
  const count = cart.reduce(
    (sum, produto) => sum + produto.quantity,
    0
  );

  const subtotal = cart.reduce(
    (sum, produto) => sum + produto.price * produto.quantity,
    0
  );

const fulfillment = document.querySelector(
  'input[name="fulfillment"]:checked'
)?.value;

const bairro = document.querySelector(
  'input[name="neighborhood"]'
)?.value || "";

const taxaEntrega = fulfillment === "Entrega"
  ? (calcularTaxaEntrega(bairro) ?? 0)
  : 0;

  const total = subtotal + taxaEntrega;
  
  // Atualiza a barra fixa do celular
  const mobileCartBar = $("#mobileCartBar");

  if (mobileCartBar) {
    $("#mobileCartCount").textContent = count;
    $("#mobileCartTotal").textContent = money(subtotal);

    mobileCartBar.classList.toggle("visible", count > 0);
    document.body.classList.toggle("mobile-cart-visible", count > 0);
  }


  $("#cartCount").textContent = count;
  $("#drawerItemCount").textContent = `(${count})`;

$("#cartSubtotal").textContent = money(subtotal);

$("#checkoutSubtotal").textContent = money(subtotal);
$("#checkoutDelivery").textContent = money(taxaEntrega);
$("#checkoutTotal").textContent = money(total);
  $("#cartFooter").hidden = count === 0;

  if (!count) {
    $("#cartContent").innerHTML = `
      <div class="empty-cart">
        <span>🛍</span>
        <h3>Sua sacola está vazia</h3>
        <p>Escolha algo gostoso no cardápio.</p>
        <button class="button button-primary" id="backToMenu">
          Ver cardápio
        </button>
      </div>
    `;

    return;
  }

  $("#cartContent").innerHTML = cart.map((produto) => `
    <div class="cart-item">

      <img src="${produto.image}" alt="${produto.name}">

      <div>
        <h4>${produto.name}</h4>

        <small>${money(produto.price)} cada</small>

        <div class="quantity-control">

          <button data-minus="${produto.id}" aria-label="Diminuir">
            −
          </button>

          <span>${produto.quantity}</span>

          <button data-plus="${produto.id}" aria-label="Aumentar">
            +
          </button>

          <button class="remove-item" data-remove="${produto.id}">
            Remover
          </button>

        </div>
      </div>

      <strong class="cart-item-price">
        ${money(produto.price * produto.quantity)}
      </strong>

    </div>
  `).join("");
}

// ==========================================
// ABRIR E FECHAR CARRINHO
// ==========================================

function openCart() {
  $("#cartDrawer").classList.add("open");
  document.body.classList.add("cart-is-open");
  $("#drawerBackdrop").classList.add("open");
  $("#cartDrawer").setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";
}

function closeCart() {
  document.body.classList.remove("cart-is-open");
  $("#cartDrawer").classList.remove("open");
  $("#drawerBackdrop").classList.remove("open");
  $("#cartDrawer").setAttribute("aria-hidden", "true");

  document.body.style.overflow = "";
}

// ==========================================
// CHECKOUT
// ==========================================

function openCheckout() {
  if (!restaurantConfig.aberto) {
  showToast("Estamos fechados no momento. Não é possível finalizar pedidos.");
  return;
}
  if (!cart.length) {
    showToast("Adicione pelo menos um item.");
    return;
  }

  closeCart();

$("#checkoutForm").reset();

showCheckoutStep(1);
updateFulfillmentOptions();
updatePaymentOptions();
updatePixInformation();

$("#deliveryAddressFields").hidden = true;
$("#changeField").hidden = true;

updateCheckoutTotals();

  $("#checkoutBackdrop").classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeCheckout() {
  $("#checkoutBackdrop").classList.remove("open");
  document.body.style.overflow = "";
}


// ==========================================
// CONTROLE DAS ETAPAS DO CHECKOUT
// ==========================================

let currentCheckoutStep = 1;

function showCheckoutStep(step) {
  currentCheckoutStep = step;

  document.querySelectorAll(".checkout-step").forEach((section) => {
    section.classList.toggle(
      "active",
      Number(section.dataset.step) === step
    );
  });

  $("#checkoutStepLabel").textContent = `ETAPA ${step} DE 4`;
  $("#checkoutProgressBar").style.width = `${step * 25}%`;

  $("#checkoutTitle").textContent = [
    "Seu pedido",
    "Seus dados",
    "Pagamento",
    "Confirmar pedido"
  ][step - 1];
}

function validateCheckoutStep(step) {
  const section = document.querySelector(
    `.checkout-step[data-step="${step}"]`
  );

  const fields = section.querySelectorAll(
    "input[required], textarea[required]"
  );

  for (const field of fields) {
    if (!field.checkValidity()) {
      field.reportValidity();
      return false;
    }
  }

  return true;
}

function updateCheckoutAddress() {
  const fulfillment = document.querySelector(
    'input[name="fulfillment"]:checked'
  )?.value;

  const addressFields = $("#deliveryAddressFields");
  const inputs = addressFields.querySelectorAll("input");

  const isDelivery = fulfillment === "Entrega";

  addressFields.hidden = !isDelivery;

  inputs.forEach((input) => {
    input.required = isDelivery && input.name !== "reference";
  });

  updateCheckoutTotals();
}

function updateCheckoutTotals() {
  const subtotal = cart.reduce(
    (sum, produto) => sum + produto.price * produto.quantity,
    0
  );

  const fulfillment = document.querySelector(
    'input[name="fulfillment"]:checked'
  )?.value;

  const bairro = document.querySelector(
    'input[name="neighborhood"]'
  )?.value || "";

  const taxa = fulfillment === "Entrega"
    ? (calcularTaxaEntrega(bairro) ?? 0)
    : 0;

  $("#checkoutSubtotal").textContent = money(subtotal);
  $("#checkoutDelivery").textContent = money(taxa);
  $("#checkoutTotal").textContent = money(subtotal + taxa);
}


function updateFulfillmentOptions() {
  const options = {
    Entrega: true,
    Retirada: restaurantConfig.retiradaAtiva === true,
    "Comer no local": restaurantConfig.localAtivo === true
  };

  document.querySelectorAll('input[name="fulfillment"]').forEach((input) => {
    const enabled = options[input.value];
    const label = input.closest("label");

    label.hidden = !enabled;
    input.disabled = !enabled;

    if (!enabled) {
      input.checked = false;
    }
  });
}


function updatePaymentOptions() {
  const options = {
    Pix: restaurantConfig.pixAtivo === true,
    Dinheiro: restaurantConfig.dinheiroAtivo === true,
    Cartão: restaurantConfig.cartaoAtivo === true
  };

  document.querySelectorAll("[data-payment-option]").forEach((label) => {
    const payment = label.dataset.paymentOption;
    const enabled = options[payment];

    label.hidden = !enabled;

    const input = label.querySelector("input");

    input.disabled = !enabled;

    if (!enabled) {
      input.checked = false;
    }
  });

  $("#pixKeyDisplay").textContent =
    restaurantConfig.pixChave || "Não configurada";

  $("#pixHolderDisplay").textContent =
    restaurantConfig.pixTitular || "Não informado";
}

function updatePixInformation() {
  const payment = document.querySelector(
    'input[name="payment"]:checked'
  )?.value;

  $("#pixInformation").hidden = payment !== "Pix";
  $("#changeField").hidden = payment !== "Dinheiro";
}

function updateCheckoutReview() {
  const form = new FormData($("#checkoutForm"));

  const fulfillment = form.get("fulfillment");
  const payment = form.get("payment");

  const name = form.get("name");
  const phone = form.get("phone");

  let details = `
    <p><strong>Cliente:</strong> ${name}</p>
    <p><strong>Telefone:</strong> ${phone}</p>
    <p><strong>Recebimento:</strong> ${fulfillment}</p>
    <p><strong>Pagamento:</strong> ${payment}</p>
  `;

  if (fulfillment === "Entrega") {
    details += `
      <p><strong>Endereço:</strong> ${form.get("address")}</p>
      <p><strong>Bairro:</strong> ${form.get("neighborhood")}</p>
      <p><strong>Referência:</strong> ${form.get("reference") || "Não informado"}</p>
    `;
  }

  $("#checkoutReview").innerHTML = details;
}

function goToNextCheckoutStep(step) {
  if (!validateCheckoutStep(step)) return;

  if (step === 1) {
    const fulfillment = document.querySelector(
      'input[name="fulfillment"]:checked'
    )?.value;

    if (!fulfillment) {
      showToast("Escolha como deseja receber.");
      return;
    }

    if (
      fulfillment === "Retirada" &&
      restaurantConfig.retiradaAtiva !== true
    ) {
      showToast("Retirada indisponível.");
      return;
    }

    if (
      fulfillment === "Comer no local" &&
      restaurantConfig.localAtivo !== true
    ) {
      showToast("Consumo no local indisponível.");
      return;
    }

    updateCheckoutAddress();
  }
const fulfillment = document.querySelector(
  'input[name="fulfillment"]:checked'
)?.value;

if (fulfillment === "Entrega") {
  const bairro = document.querySelector(
    'input[name="neighborhood"]'
  )?.value || "";

  const taxa = calcularTaxaEntrega(bairro);

  if (taxa === null) {
    alert("Não realizamos entregas para esse bairro. Verifique o nome ou escolha outro bairro.");
    return;
  }
}
  
  if (step === 2) {
    updatePaymentOptions();
  }

  if (step === 3) {
    const payment = document.querySelector(
      'input[name="payment"]:checked'
    )?.value;

    if (!payment) {
      showToast("Escolha uma forma de pagamento.");
      return;
    }

    if (
      payment === "Pix" &&
      (!restaurantConfig.pixAtivo || !restaurantConfig.pixChave)
    ) {
      showToast("Pix não está configurado.");
      return;
    }

    updateCheckoutReview();
    updateCheckoutTotals();
  }

  showCheckoutStep(step + 1);
}


// ==========================================
// NOTIFICAÇÕES
// ==========================================

function showToast(message) {
  const toast = $("#toast");

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

// ==========================================
// ENVIAR PEDIDO PELO WHATSAPP
// ==========================================




async function sendOrder(event) {
  event.preventDefault();

  if (restaurantConfig.aberto !== true) {
    showToast("Estamos fechados no momento.");
    return;
  }

  if (!cart.length) {
    showToast("Sua sacola está vazia.");
    closeCheckout();
    return;
  }

  const form = new FormData(event.currentTarget);

  const name = String(form.get("name") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const fulfillment = form.get("fulfillment");
  const payment = form.get("payment");
  const address = String(form.get("address") || "").trim();
  const neighborhood = String(form.get("neighborhood") || "").trim();
  const reference = String(form.get("reference") || "").trim();
  const change = String(form.get("change") || "").trim();
  const notes = String(form.get("notes") || "").trim();

  if (!name || !phone || !fulfillment || !payment) {
    showToast("Confira os dados do pedido.");
    return;
  }

  if (fulfillment === "Entrega" && (!address || !neighborhood)) {
    showToast("Preencha o endereço de entrega.");
    showCheckoutStep(2);
    return;
  }

  const pagamentosAtivos = {
    Pix: restaurantConfig.pixAtivo === true,
    Dinheiro: restaurantConfig.dinheiroAtivo === true,
    Cartão: restaurantConfig.cartaoAtivo === true
  };

  if (!pagamentosAtivos[payment]) {
    showToast("Essa forma de pagamento está indisponível.");
    showCheckoutStep(3);
    return;
  }

  if (payment === "Pix" && !restaurantConfig.pixChave) {
    showToast("A chave Pix não está configurada.");
    showCheckoutStep(3);
    return;
  }

  const subtotal = cart.reduce(
    (sum, produto) =>
      sum + Number(produto.price) * produto.quantity,
    0
  );

  const taxaEntrega = fulfillment === "Entrega"
    ? calcularTaxaEntrega(neighborhood)
    : 0;

  if (taxaEntrega === null) {
    showToast("Não realizamos entregas para esse bairro.");
    return;
  }

  const total = subtotal + taxaEntrega;

  const observacoesPedido = [
    notes,
    payment === "Dinheiro" && change
      ? `Troco para: ${change}`
      : ""
  ].filter(Boolean).join(" | ");

  const pedido = {
    cliente: {
      nome: name,
      telefone: phone
    },

    itens: cart.map((produto) => ({
      produtoId: produto.id,
      nome: produto.name,
      quantidade: produto.quantity,
      precoUnitario: Number(produto.price),
      total: Number(produto.price) * produto.quantity
    })),

    recebimento: fulfillment,

    endereco: {
      rua: address,
      bairro: neighborhood,
      referencia: reference
    },

    pagamento: payment,
    subtotal,
    taxaEntrega,
    total,
    observacoes: observacoesPedido,
    status: "novo",
    criadoEm: serverTimestamp()
  };

  const submitButton = $("#submitOrder");

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Enviando pedido...";
  }

  try {
    await addDoc(
      collection(db, "restaurantes", RESTAURANTE_ID, "pedidos"),
      pedido
    );

    cart = [];
    updateCart();
    closeCheckout();

    showToast("Pedido enviado com sucesso! A loja recebeu seu pedido.");

    $("#checkoutForm").reset();

  } catch (error) {
    console.error("Erro ao salvar pedido:", error);
    showToast("Não foi possível enviar o pedido. Tente novamente.");

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Enviar pedido";
    }
  }
}



// ==========================================
// ANIMAÇÕES
// ==========================================

function setupRevealAnimations() {
  if (!("IntersectionObserver" in window)) return;

  const targets = [
    [".benefits > div", "reveal-item"],
    [".section-heading", "reveal-item"],
    [".category-tabs", "reveal-item"],
    [".product-card", "reveal-item"],
    [".promo-text", "reveal-item"],
    [".promo-photo", "reveal-image"],
    [".about-photo", "reveal-image"],
    [".about-copy > *", "reveal-item"],
    [".closing-cta > *", "reveal-item"],
    [".site-footer > *", "reveal-item"]
  ];

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.12,
    rootMargin: "0px 0px -35px 0px"
  });

  targets.forEach(([selector, className]) => {
    document.querySelectorAll(selector).forEach((element, index) => {
      element.classList.add(className);

      element.style.setProperty(
        "--reveal-delay",
        `${Math.min(index, 5) * 95}ms`
      );

      observer.observe(element);
    });
  });
}

// ==========================================
// EVENTOS DO CARDÁPIO
// ==========================================

$("#productGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");

  if (button) {
    addToCart(button.dataset.add);
  }
});

$("#categoryTabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");

  if (!button) return;

  activeCategory = button.dataset.category;

  document.querySelectorAll(".category-tab").forEach((tab) => {
    tab.classList.toggle("active", tab === button);
  });

  renderProducts();
});

// ==========================================
// EVENTOS DO CARRINHO
// ==========================================

$("#cartContent").addEventListener("click", (event) => {
  const plus = event.target.closest("[data-plus]");
  const minus = event.target.closest("[data-minus]");
  const remove = event.target.closest("[data-remove]");

  if (plus) {
    changeQuantity(plus.dataset.plus, 1);
  }

  if (minus) {
    changeQuantity(minus.dataset.minus, -1);
  }

  if (remove) {
    cart = cart.filter(
      (produto) => produto.id !== remove.dataset.remove
    );

    updateCart();
  }

  if (event.target.closest("#backToMenu")) {
    closeCart();
    $("#cardapio").scrollIntoView({ behavior: "smooth" });
  }
});

// ==========================================
// EVENTOS GERAIS
// ==========================================

$("#openCart").addEventListener("click", openCart);
$("#mobileCartBar").addEventListener("click", openCart);
$("#closeCart").addEventListener("click", closeCart);
$("#drawerBackdrop").addEventListener("click", closeCart);

$("#goCheckout").addEventListener("click", openCheckout);

$("#closingOrder").addEventListener("click", () => {
  if (cart.length) {
    openCart();
  } else {
    $("#cardapio").scrollIntoView({ behavior: "smooth" });
  }
});

$("#closeCheckout").addEventListener("click", closeCheckout);

$("#checkoutBackdrop").addEventListener("click", (event) => {
  if (event.target === $("#checkoutBackdrop")) {
    closeCheckout();
  }
});


$("#checkoutForm").addEventListener("change", (event) => {
  if (event.target.name === "fulfillment") {
    updateCheckoutAddress();
    goToNextCheckoutStep(1);
  }

  if (event.target.name === "payment") {
    updatePixInformation();
  }
});

// AVANÇAR ENTRE AS ETAPAS

$("#nextCheckoutStep").addEventListener("click", () => {
  goToNextCheckoutStep(1);
});

$("#nextCheckoutStep2").addEventListener("click", () => {
  goToNextCheckoutStep(2);
});

$("#nextCheckoutStep3").addEventListener("click", () => {
  goToNextCheckoutStep(3);
});

// VOLTAR ENTRE AS ETAPAS

document.querySelectorAll("[data-previous-step]").forEach((button) => {
  button.addEventListener("click", () => {
    showCheckoutStep(currentCheckoutStep - 1);
  });
});

// COPIAR CHAVE PIX

$("#copyPixKey").addEventListener("click", async () => {
  const chave = restaurantConfig.pixChave;

  if (!chave) {
    showToast("Chave Pix não cadastrada.");
    return;
  }

  try {
    await navigator.clipboard.writeText(chave);
    showToast("Chave Pix copiada!");
  } catch (error) {
    showToast("Não foi possível copiar a chave.");
  }
});


$("#checkoutForm").addEventListener("submit", sendOrder);

document.querySelector('input[name="neighborhood"]')
  ?.addEventListener("input", updateCheckoutTotals);

$("#mobileMenuButton").addEventListener("click", () => {
  $(".main-nav").classList.toggle("mobile-open");
});

document.querySelectorAll(".main-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    $(".main-nav").classList.remove("mobile-open");
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeCart();
    closeCheckout();
  }
});

// ==========================================
// INICIALIZAÇÃO
// ==========================================

setupRevealAnimations();
updateCart();

loadRestaurantConfig();
loadProducts();
// ==========================================
// BOTÃO DE CONTATO PELO WHATSAPP
// ==========================================

$("#contactWhatsapp")?.addEventListener("click", (event) => {
  let numero = String(restaurantConfig.whatsapp || "").replace(/\D/g, "");

  if (!numero) {
    event.preventDefault();
    showToast("O WhatsApp da loja ainda não foi configurado.");
    return;
  }

  // Adiciona o código do Brasil caso não esteja presente
  if (!numero.startsWith("55")) {
    numero = "55" + numero;
  }

  event.currentTarget.href = `https://wa.me/${numero}`;
});