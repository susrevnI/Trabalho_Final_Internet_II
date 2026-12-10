const CONFIG = window.SUPABASE_CONFIG || {};
const TABLE = "eventos";
const form = document.getElementById("formEvento");
const messageBox = document.getElementById("mensagem");
const list = document.getElementById("listaEventos");
const searchInput = document.getElementById("pesquisa");
const submitButton = document.getElementById("botaoSalvar");
const cancelButton = document.getElementById("botaoCancelar");
const deleteDialog = document.getElementById("dialogExcluir");
let totalCarregado = 0;
let idParaExcluir = null;
let timeoutMensagem;

function configuracaoValida() {
  return CONFIG.url && CONFIG.key && !CONFIG.url.includes("COLE_AQUI") && !CONFIG.key.includes("COLE_AQUI");
}

function apiUrl(query = "") {
  return `${CONFIG.url.replace(/\/$/, "")}/rest/v1/${TABLE}${query}`;
}

function headers(extra = {}) {
  return { apikey: CONFIG.key, Authorization: `Bearer ${CONFIG.key}`, ...extra };
}

async function requisicao(query, options = {}) {
  if (!configuracaoValida()) {
    throw new Error("Configure a URL e a chave publicável do Supabase no arquivo public/scripts/config.js.");
  }
  const response = await fetch(apiUrl(query), {
    ...options,
    headers: headers({ ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) })
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body.message || body.details || body.hint || "";
    } catch (_) { /* A resposta pode não conter JSON. */ }
    if (response.status === 401 || response.status === 403) {
      throw new Error(`Acesso negado pelo Supabase. Confira a chave e as políticas RLS.${detail ? ` ${detail}` : ""}`);
    }
    throw new Error(detail || `A API do Supabase respondeu com o status ${response.status}.`);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function mostrarMensagem(text, tipo = "success") {
  clearTimeout(timeoutMensagem);
  messageBox.textContent = text;
  messageBox.className = `message ${tipo}`;
  messageBox.hidden = false;
  messageBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  timeoutMensagem = setTimeout(() => { messageBox.hidden = true; }, 5500);
}

function escapar(text) {
  return String(text ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function dataLocal(dateString) {
  if (!dateString) return null;
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatarData(dateString) {
  const date = dataLocal(dateString);
  return date ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(date) : "Data não informada";
}

function renderizarEventos(eventos) {
  document.getElementById("totalEventos").textContent = totalCarregado;
  document.getElementById("eventosEncontrados").textContent = eventos.length;
  document.getElementById("textoResultados").textContent = `${eventos.length} ${eventos.length === 1 ? "evento encontrado" : "eventos encontrados"}`;
  list.replaceChildren();

  if (!eventos.length) {
    const termo = searchInput.value.trim();
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = `<div class="empty-icon">${termo ? "⌕" : "▦"}</div><strong>${termo ? "Nenhum resultado encontrado" : "Sua agenda está vazia"}</strong><p>${termo ? "Tente pesquisar por outro nome." : "Cadastre seu primeiro evento usando o formulário ao lado."}</p>`;
    list.appendChild(empty);
    return;
  }

  eventos.forEach((evento) => {
    const date = dataLocal(evento.data_evento);
    const day = date ? String(date.getDate()).padStart(2, "0") : "—";
    const month = date ? new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(date).replace(".", "") : "s/ data";
    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `
      <div class="date-tile"><span class="month">${escapar(month)}</span><span class="day">${escapar(day)}</span></div>
      <div class="event-main">
        <h3 class="event-title">${escapar(evento.nome)}</h3>
        <div class="event-info"><span>▦ ${escapar(formatarData(evento.data_evento))}</span><span>⌖ ${escapar(evento.local)}</span></div>
        ${evento.descricao ? `<p class="event-description">${escapar(evento.descricao)}</p>` : ""}
        <div class="event-actions"><button type="button" class="action-button" data-action="edit" data-id="${Number(evento.id)}">✎ Editar</button><button type="button" class="action-button delete" data-action="delete" data-id="${Number(evento.id)}">⌫ Excluir</button></div>
      </div>`;
    list.appendChild(card);
  });
}

async function carregarEventos() {
  list.innerHTML = '<div class="loading"><span class="spinner"></span> Carregando eventos...</div>';
  try {
    const term = searchInput.value.trim();
    const params = new URLSearchParams({ select: "id,nome,data_evento,local,descricao,created_at", order: "data_evento.asc,id.asc" });
    if (term) params.set("nome", `ilike.*${term.replace(/[,*()]/g, " ")}*`);
    const eventos = await requisicao(`?${params.toString()}`);
    totalCarregado = eventos.length;
    renderizarEventos(eventos);
  } catch (error) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">!</div><strong>Não foi possível carregar os eventos</strong><p>${escapar(error.message)}</p></div>`;
    document.getElementById("textoResultados").textContent = "Falha ao consultar";
    document.getElementById("totalEventos").textContent = "—";
    document.getElementById("eventosEncontrados").textContent = "—";
  }
}

function validarFormulario() {
  const nome = document.getElementById("nome").value.trim();
  const data = document.getElementById("dataEvento").value;
  const local = document.getElementById("local").value.trim();
  if (!nome || !data || !local) {
    mostrarMensagem("Preencha os campos obrigatórios: nome, data e local.", "error");
    return false;
  }
  const parsed = dataLocal(data);
  if (!parsed || Number.isNaN(parsed.getTime())) {
    mostrarMensagem("Informe uma data válida para o evento.", "error");
    return false;
  }
  return true;
}

function dadosFormulario() {
  return {
    nome: document.getElementById("nome").value.trim(),
    data_evento: document.getElementById("dataEvento").value,
    local: document.getElementById("local").value.trim(),
    descricao: document.getElementById("descricao").value.trim() || null
  };
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validarFormulario()) return;
  const id = document.getElementById("eventoId").value;
  const editing = Boolean(id);
  submitButton.disabled = true;
  submitButton.textContent = editing ? "Salvando alterações..." : "Cadastrando...";
  try {
    if (editing) {
      await requisicao(`?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(dadosFormulario()) });
      mostrarMensagem("Evento atualizado com sucesso!");
    } else {
      await requisicao("", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(dadosFormulario()) });
      mostrarMensagem("Evento cadastrado com sucesso!");
    }
    limparFormulario();
    await carregarEventos();
  } catch (error) {
    mostrarMensagem(`Não foi possível salvar o evento. ${error.message}`, "error");
  } finally {
    submitButton.disabled = false;
    atualizarBotaoSalvar();
  }
});

function atualizarBotaoSalvar() {
  const editing = Boolean(document.getElementById("eventoId").value);
  submitButton.innerHTML = editing ? "✓ Salvar alterações" : "＋ Cadastrar evento";
  document.getElementById("tituloFormulario").textContent = editing ? "Editar evento" : "Novo evento";
  cancelButton.hidden = !editing;
}

function limparFormulario() {
  form.reset();
  document.getElementById("eventoId").value = "";
  atualizarBotaoSalvar();
}

async function iniciarEdicao(id) {
  try {
    const eventos = await requisicao(`?id=eq.${encodeURIComponent(id)}&select=id,nome,data_evento,local,descricao`);
    const evento = eventos[0];
    if (!evento) throw new Error("O evento não foi encontrado. Atualize a lista e tente novamente.");
    document.getElementById("eventoId").value = evento.id;
    document.getElementById("nome").value = evento.nome || "";
    document.getElementById("dataEvento").value = evento.data_evento || "";
    document.getElementById("local").value = evento.local || "";
    document.getElementById("descricao").value = evento.descricao || "";
    atualizarBotaoSalvar();
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("nome").focus({ preventScroll: true });
  } catch (error) {
    mostrarMensagem(`Não foi possível abrir o evento para edição. ${error.message}`, "error");
  }
}

function abrirConfirmacao(id) {
  idParaExcluir = id;
  if (typeof deleteDialog.showModal === "function") deleteDialog.showModal();
  else if (window.confirm("Deseja realmente excluir este evento?")) excluirEvento();
}

async function excluirEvento() {
  if (!idParaExcluir) return;
  const id = idParaExcluir;
  idParaExcluir = null;
  if (deleteDialog.open) deleteDialog.close();
  try {
    await requisicao(`?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    if (document.getElementById("eventoId").value === String(id)) limparFormulario();
    mostrarMensagem("Evento excluído com sucesso!");
    await carregarEventos();
  } catch (error) {
    mostrarMensagem(`Não foi possível excluir o evento. ${error.message}`, "error");
  }
}

list.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.action === "edit") iniciarEdicao(id);
  if (button.dataset.action === "delete") abrirConfirmacao(id);
});

let searchTimer;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(carregarEventos, 300);
});
document.getElementById("limparPesquisa").addEventListener("click", () => {
  searchInput.value = "";
  carregarEventos();
  searchInput.focus();
});
document.getElementById("botaoAtualizar").addEventListener("click", carregarEventos);
cancelButton.addEventListener("click", limparFormulario);
document.getElementById("cancelarExclusao").addEventListener("click", () => deleteDialog.close());
document.getElementById("confirmarExclusao").addEventListener("click", excluirEvento);

if (!configuracaoValida()) {
  list.innerHTML = '<div class="empty-state"><div class="empty-icon">⚙</div><strong>Configure o Supabase para começar</strong><p>Abra public/scripts/config.js e preencha a Project URL e a chave publicável. Siga o README para criar a tabela.</p></div>';
  document.getElementById("textoResultados").textContent = "Configuração necessária";
  document.getElementById("totalEventos").textContent = "0";
  document.getElementById("eventosEncontrados").textContent = "0";
} else {
  carregarEventos();
}
