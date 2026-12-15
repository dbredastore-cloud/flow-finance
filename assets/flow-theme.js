/* Modo claro/escuro da plataforma inteira (raiz, /financeiro/ e /afiliados/).
   - Aplica a preferência salva antes da página aparecer (sem piscar).
   - Preferência guardada em localStorage["ff-theme"] ("dark" | "light"), a mesma chave em todas as páginas.
   - Nos painéis com menu lateral (aside.fnav): seletor Escuro | Claro no rodapé do menu (no celular, na faixa
     do topo). Nas páginas sem menu (raiz, Portal do afiliado): botão fixo no canto inferior direito.
   - Avisa as páginas com o evento "flow-theme-change" para redesenharem os gráficos com as cores do novo modo. */
(function () {
  var KEY = "ff-theme";
  var root = document.documentElement;

  function stored() {
    try { var t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : null; } catch (e) { return null; }
  }
  function current() { return root.getAttribute("data-theme") === "light" ? "light" : "dark"; }
  function apply(t) { root.setAttribute("data-theme", t); }

  apply(stored() || "dark");

  var btn = null, seg = null;
  var SUN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function syncButton() {
    if (seg) {
      var cur = current();
      seg.querySelectorAll("button").forEach(function (b) {
        var on = b.getAttribute("data-theme-set") === cur;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    if (!btn) return;
    var light = current() === "light";
    // O botão mostra o modo para o qual ele vai trocar.
    btn.innerHTML = (light ? MOON : SUN) + "<span>" + (light ? "Modo escuro" : "Modo claro") + "</span>";
    btn.setAttribute("aria-label", light ? "Mudar para o modo escuro" : "Mudar para o modo claro");
    btn.title = btn.getAttribute("aria-label");
  }

  function announce(t) {
    try { window.dispatchEvent(new CustomEvent("flow-theme-change", { detail: { theme: t } })); } catch (e) {}
  }

  function set(t) {
    try { localStorage.setItem(KEY, t); } catch (e) {}
    apply(t);
    syncButton();
    announce(t);
  }

  window.flowTheme = { get: current, set: set, toggle: function () { set(current() === "light" ? "dark" : "light"); } };

  // Outra aba mudou o modo: acompanha.
  window.addEventListener("storage", function (e) {
    if (e.key === KEY && (e.newValue === "light" || e.newValue === "dark") && e.newValue !== current()) {
      apply(e.newValue); syncButton(); announce(e.newValue);
    }
  });

  var CSS =
    "#flow-theme-toggle{position:fixed;right:16px;bottom:16px;z-index:9999;display:inline-flex;align-items:center;gap:8px;" +
    "padding:9px 14px;border-radius:999px;font:600 12.5px/1 var(--font-body,Inter,system-ui,sans-serif);cursor:pointer;" +
    "background:var(--surface-solid,var(--s1,#fff));color:var(--text,#111);border:1px solid var(--border-strong,var(--line2,#888));" +
    "box-shadow:0 6px 20px -8px rgba(0,0,0,.45);transition:border-color .15s,box-shadow .15s}" +
    "#flow-theme-toggle:hover{border-color:var(--accent,var(--brand,#0a7d45))}" +
    "#flow-theme-toggle:focus-visible{outline:2px solid var(--accent,var(--brand,#0a7d45));outline-offset:2px}" +
    "#flow-theme-toggle svg{flex:none}" +
    ".fnav-theme{display:flex;gap:2px;padding:3px;margin:0 2px 2px;border-radius:10px;border:1px solid var(--border);background:var(--surface-2)}" +
    ".fnav-theme button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:5px 8px;border:0;border-radius:7px;" +
    "background:transparent;color:var(--text-muted);font:600 12px/1 var(--font-body,Inter,system-ui,sans-serif);cursor:pointer;transition:background .15s,color .15s}" +
    ".fnav-theme button:hover{color:var(--text)}" +
    ".fnav-theme button.on{background:var(--surface-solid);color:var(--text);box-shadow:0 0 0 1px var(--border-strong)}" +
    ".fnav-theme button.on svg{color:var(--accent)}" +
    ".fnav-theme button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}" +
    "@media (max-width:768px){aside.sidebar.fnav .fnav-foot{display:flex;flex:none;margin:0 0 0 auto;padding:0;border:0}" +
    "aside.sidebar.fnav .fnav-foot>:not(.fnav-theme){display:none}.fnav-theme{margin:0}.fnav-theme button span{display:none}}" +
    "@media (max-width:520px){#flow-theme-toggle{right:12px;bottom:12px;padding:10px}#flow-theme-toggle span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}";

  function build() {
    if (document.getElementById("flow-theme-toggle") || document.querySelector(".fnav-theme")) return;
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    var foot = document.querySelector("aside.fnav .fnav-foot");
    if (foot) {
      seg = document.createElement("div");
      seg.className = "fnav-theme";
      seg.setAttribute("role", "group");
      seg.setAttribute("aria-label", "Aparência");
      seg.innerHTML =
        '<button type="button" data-theme-set="dark" title="Modo escuro">' + MOON + "<span>Escuro</span></button>" +
        '<button type="button" data-theme-set="light" title="Modo claro">' + SUN + "<span>Claro</span></button>";
      seg.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-theme-set]");
        if (b) set(b.getAttribute("data-theme-set"));
      });
      foot.insertBefore(seg, foot.firstChild);
      syncButton();
      return;
    }
    btn = document.createElement("button");
    btn.id = "flow-theme-toggle";
    btn.type = "button";
    btn.addEventListener("click", function () { window.flowTheme.toggle(); });
    document.body.appendChild(btn);
    syncButton();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
