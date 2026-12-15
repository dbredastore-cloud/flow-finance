/* Assistente de IA (chat) dos painéis — só para perfil admin.
   Botão flutuante no canto inferior direito; o painel conversa com a Edge Function flow-chat (Claude Sonnet 5.5), que
   consulta o banco e, para ações que gravam (lançar/alterar despesa, rodar sincronização), mostra um card com
   Confirmar/Cancelar: nada é gravado sem o clique.
   Uso (depois de FlowAccess.load): FlowChat.init({ sb: sb, url: SUPABASE_URL }). Estilos: assets/flow-chat.css. */
window.FlowChat = (function () {
  "use strict";
  var A = null, root = null, convId = null, busy = false, started = false;
  var KEY_CONV = "flow_chat_conv", KEY_OPEN = "flow_chat_open";
  var TOOL_LABEL = { list_tables: "Vendo as tabelas", describe_table: "Lendo a estrutura", run_sql: "Consultando o banco" };
  var SUGGESTIONS = [
    "Quanto faturamos este mês por ferramenta, comparado ao mês passado?",
    "Quais afiliados mais venderam nos últimos 30 dias?",
    "Como estão os reembolsos e chargebacks deste mês?",
    "Quais as maiores despesas do mês passado?"
  ];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function $(sel) { return root.querySelector(sel); }

  // Markdown simples (o que o assistente usa): tabelas, listas, **negrito**, `código`, parágrafos.
  function inline(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function md(text) {
    var lines = String(text || "").replace(/\r/g, "").split("\n"), out = [], i = 0;
    function cells(l) { return l.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); }
    while (i < lines.length) {
      var l = lines[i];
      if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        var head = cells(l); i += 2;
        var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
        out.push('<div class="fc-tw"><table><thead><tr>' + head.map(function (h) { return "<th>" + inline(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>");
        continue;
      }
      if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
        var ordered = /^\s*\d+[.)]/.test(l), items = [];
        while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, "")); i++; }
        out.push((ordered ? "<ol>" : "<ul>") + items.map(function (t) { return "<li>" + inline(t) + "</li>"; }).join("") + (ordered ? "</ol>" : "</ul>"));
        continue;
      }
      if (/^#{1,4}\s+/.test(l)) { out.push("<p class=\"fc-h\">" + inline(l.replace(/^#+\s+/, "")) + "</p>"); i++; continue; }
      if (!l.trim()) { i++; continue; }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^\s*\|/.test(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && !/^#{1,4}\s+/.test(lines[i])) { para.push(inline(lines[i])); i++; }
      out.push("<p>" + para.join("<br>") + "</p>");
    }
    return out.join("");
  }

  async function call(body) {
    var s = await A.sb.auth.getSession();
    var token = s.data && s.data.session && s.data.session.access_token;
    if (!token) throw new Error("Sessão expirada: entre de novo.");
    var res = await fetch(A.url + "/functions/v1/flow-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body)
    });
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || ("Erro " + res.status));
    return data;
  }

  // ---------- render

  function renderItems(conv) {
    var box = $(".fc-msgs");
    if (!conv || !conv.items.length) {
      box.innerHTML = '<div class="fc-empty"><p class="fc-empty-t">Pergunte qualquer coisa sobre os números da Flow.</p>' +
        '<p class="fc-empty-s">Eu consulto o banco na hora. Para lançar ou alterar despesas e rodar sincronizações, mostro um botão para você confirmar antes.</p>' +
        '<div class="fc-sugs">' + SUGGESTIONS.map(function (s) { return '<button type="button" class="fc-sug">' + esc(s) + "</button>"; }).join("") + "</div></div>";
      return;
    }
    var html = [], toolRun = 0;
    function flushTools() { if (toolRun) { html.push('<div class="fc-tool">🔎 ' + (toolRun === 1 ? "1 consulta ao banco" : toolRun + " consultas ao banco") + "</div>"); toolRun = 0; } }
    conv.items.forEach(function (it) {
      if (it.role === "tool") { toolRun++; return; }
      flushTools();
      if (it.role === "user") html.push('<div class="fc-m fc-u">' + esc(it.text).replace(/\n/g, "<br>") + "</div>");
      else if (it.role === "assistant") html.push('<div class="fc-m fc-a">' + md(it.text) + "</div>");
      else if (it.role === "action") {
        var st = { pending: "Aguardando sua confirmação", done: "Feito", cancelled: "Cancelado", error: "Deu erro" }[it.status] || it.status;
        html.push('<div class="fc-act fc-act-' + it.status + '" data-id="' + esc(it.id) + '">' +
          '<div class="fc-act-h"><span class="fc-act-ic">⚡</span><span class="fc-act-st">' + esc(st) + "</span></div>" +
          '<div class="fc-act-s">' + esc(it.summary) + "</div>" +
          (it.detail ? '<div class="fc-act-d">' + esc(it.detail) + "</div>" : "") +
          (it.status === "pending" && conv.pending ? '<div class="fc-act-b"><button type="button" class="fc-btn fc-ok" data-decision="confirm">Confirmar</button><button type="button" class="fc-btn fc-no" data-decision="cancel">Cancelar</button></div>' : "") +
          "</div>");
      }
    });
    flushTools();
    box.innerHTML = html.join("");
  }

  function scrollEnd() { var box = $(".fc-msgs"); box.scrollTop = box.scrollHeight; }
  function setBusy(v, label) {
    busy = v;
    root.classList.toggle("fc-busy", v);
    $(".fc-send").disabled = v;
    root.querySelectorAll(".fc-act-b button").forEach(function (b) { b.disabled = v; });
    var old = $(".fc-typing"); if (old) old.remove();
    if (v) { $(".fc-msgs").insertAdjacentHTML("beforeend", '<div class="fc-typing"><span></span><span></span><span></span> ' + esc(label || "Pensando…") + "</div>"); scrollEnd(); }
  }
  function showError(msg) {
    $(".fc-msgs").insertAdjacentHTML("beforeend", '<div class="fc-err">' + esc(msg) + "</div>");
    scrollEnd();
  }

  async function loadConv(id) {
    try {
      var r = await call({ action: "get", conversation_id: id });
      convId = r.conversation.id; renderItems(r.conversation); scrollEnd();
    } catch (e) { convId = null; set(KEY_CONV, null); renderItems(null); }
  }

  async function send(text) {
    text = String(text || "").trim();
    if (!text || busy) return;
    var box = $(".fc-msgs");
    if (box.querySelector(".fc-empty")) box.innerHTML = "";
    box.insertAdjacentHTML("beforeend", '<div class="fc-m fc-u">' + esc(text).replace(/\n/g, "<br>") + "</div>");
    $(".fc-in").value = ""; autosize();
    setBusy(true, "Consultando…");
    try {
      var r = await call({ message: text, conversation_id: convId });
      convId = r.conversation.id; set(KEY_CONV, convId);
      setBusy(false); renderItems(r.conversation); scrollEnd();
    } catch (e) { setBusy(false); showError(e.message || String(e)); }
  }

  async function decide(decision) {
    if (busy || !convId) return;
    setBusy(true, decision === "confirm" ? "Executando…" : "Cancelando…");
    try {
      var r = await call({ conversation_id: convId, decision: decision });
      setBusy(false); renderItems(r.conversation); scrollEnd();
    } catch (e) { setBusy(false); showError(e.message || String(e)); }
  }

  async function showHistory() {
    var pop = $(".fc-hist");
    if (!pop.hidden) { pop.hidden = true; return; }
    pop.hidden = false;
    pop.innerHTML = '<div class="fc-hist-l">Carregando…</div>';
    try {
      var r = await call({ action: "list" });
      pop.innerHTML = r.conversations.length ? r.conversations.map(function (c) {
        return '<div class="fc-hist-i' + (c.id === convId ? " cur" : "") + '"><button type="button" class="fc-hist-o" data-id="' + esc(c.id) + '">' + esc(c.title || "Conversa") +
          '<small>' + esc(new Date(c.updated_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })) + "</small></button>" +
          '<button type="button" class="fc-hist-x" data-del="' + esc(c.id) + '" title="Apagar conversa" aria-label="Apagar conversa">×</button></div>';
      }).join("") : '<div class="fc-hist-l">Nenhuma conversa ainda.</div>';
    } catch (e) { pop.innerHTML = '<div class="fc-hist-l">' + esc(e.message) + "</div>"; }
  }

  function newConv() { convId = null; set(KEY_CONV, null); $(".fc-hist").hidden = true; renderItems(null); $(".fc-in").focus(); }
  function autosize() { var t = $(".fc-in"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 140) + "px"; }

  function open(v) {
    root.classList.toggle("fc-open", v);
    set(KEY_OPEN, v ? "1" : null);
    if (v) {
      if (!started) { started = true; var saved = get(KEY_CONV); if (saved) loadConv(saved); else renderItems(null); }
      setTimeout(function () { $(".fc-in").focus(); }, 50);
    }
  }

  function build() {
    root = document.createElement("div");
    root.className = "fc";
    root.innerHTML =
      '<button type="button" class="fc-fab" aria-label="Abrir assistente de IA" title="Assistente de IA">' +
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 01-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1121 12z"/><path d="M9 11h.01M12 11h.01M15 11h.01"/></svg>' +
      "</button>" +
      '<section class="fc-panel" role="dialog" aria-label="Assistente de IA">' +
        '<header class="fc-top"><span class="fc-spark">✦</span><div class="fc-tt"><b>Assistente Flow</b><small>IA com acesso aos dados do painel</small></div>' +
          '<button type="button" class="fc-ib fc-hist-b" title="Conversas anteriores" aria-label="Conversas anteriores">☰</button>' +
          '<button type="button" class="fc-ib fc-new" title="Nova conversa" aria-label="Nova conversa">＋</button>' +
          '<button type="button" class="fc-ib fc-close" title="Fechar" aria-label="Fechar">✕</button></header>' +
        '<div class="fc-hist" hidden></div>' +
        '<div class="fc-msgs" aria-live="polite"></div>' +
        '<form class="fc-form"><textarea class="fc-in" rows="1" placeholder="Pergunte ou peça algo… (Enter envia)" aria-label="Mensagem"></textarea>' +
          '<button type="submit" class="fc-send" aria-label="Enviar">➤</button></form>' +
      "</section>";
    document.body.appendChild(root);

    $(".fc-fab").addEventListener("click", function () { open(!root.classList.contains("fc-open")); });
    $(".fc-close").addEventListener("click", function () { open(false); });
    $(".fc-new").addEventListener("click", newConv);
    $(".fc-hist-b").addEventListener("click", showHistory);
    $(".fc-form").addEventListener("submit", function (e) { e.preventDefault(); send($(".fc-in").value); });
    $(".fc-in").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(this.value); } });
    $(".fc-in").addEventListener("input", autosize);
    root.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("fc-open")) open(false); });
    root.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.classList.contains("fc-sug")) send(t.textContent);
      else if (t.dataset.decision) decide(t.dataset.decision);
      else if (t.classList.contains("fc-hist-o")) { $(".fc-hist").hidden = true; loadConv(t.dataset.id).then(function () { set(KEY_CONV, convId); }); }
      else if (t.dataset.del) {
        if (!confirm("Apagar esta conversa?")) return;
        call({ action: "delete", conversation_id: t.dataset.del }).then(function () {
          if (t.dataset.del === convId) newConv();
          $(".fc-hist").hidden = true; showHistory();
        }).catch(function (err) { showError(err.message); });
      }
    });
  }

  function init(opts) {
    if (root || !opts || !opts.sb || !window.FlowAccess || !window.FlowAccess.isAdmin()) return;
    A = opts;
    build();
    if (get(KEY_OPEN) === "1") open(true);
  }

  return { init: init, open: function () { if (root) open(true); } };
})();
