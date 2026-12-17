/* Ponto e Ganhos — telas e armazenamento no aparelho (localStorage). */
(function () {
  "use strict";
  const C = window.Core;
  const KEY = "ponto-e-ganhos:v1";

  // ---------- Dados: salvos só neste aparelho ----------
  let state = load();
  function load() {
    try { return C.normalize(JSON.parse(localStorage.getItem(KEY) || "null")); }
    catch (e) { return C.emptyState(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast("Não consegui salvar: o armazenamento do aparelho está cheio."); }
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- Estado da tela ----------
  const now0 = new Date();
  const ui = { tab: "ponto", y: now0.getFullYear(), m: now0.getMonth(), filter: "" };
  const $ = sel => document.querySelector(sel);
  const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M5 20h14"/></svg>',
  };

  // ---------- Tema de cor: muda o app inteiro (claro e escuro) ----------
  const VARS = { bg: "--bg", surface: "--surface", soft: "--soft", line: "--line", ink: "--ink", muted: "--muted", primary: "--primary", primaryInk: "--primary-ink" };
  const darkMode = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : { matches: false };
  function applyTheme() {
    const t = window.Themes.themeOf(state.bg), c = darkMode.matches ? t.dark : t.light, root = document.documentElement.style;
    for (const k in VARS) root.setProperty(VARS[k], c[k]);
    root.setProperty("--primary-soft", c.soft);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = /dark/.test(m.media) ? t.dark.bg : t.light.bg; });
  }
  if (darkMode.addEventListener) darkMode.addEventListener("change", applyTheme);

  // ---------- Contas que a tela usa ----------
  const runningMs = () => state.running ? Math.max(0, Date.now() - state.running.start) : 0;
  const runningCents = () => state.running ? Math.round(runningMs() / C.HOUR * (state.running.rateCents ?? state.rateCents)) : 0;
  function todayTotals() {
    const k = C.dayKey(Date.now());
    const list = state.sessions.filter(s => C.dayKey(s.start) === k).sort((a, b) => a.start - b.start);
    let ms = 0, cents = 0;
    for (const s of list) { ms += C.sessionMs(s); cents += C.sessionCents(s); }
    if (state.running && C.dayKey(state.running.start) === k) { ms += runningMs(); cents += runningCents(); }
    return { list, ms, cents };
  }
  function monthTotals() {
    const d = new Date(), r = C.monthReport(state, d.getFullYear(), d.getMonth());
    let ms = r.ms, cents = r.cents;
    if (state.running) { ms += runningMs(); cents += runningCents(); }
    return { ms, cents };
  }

  // ---------- Telas ----------
  function render() {
    applyTheme();
    document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-current", b.dataset.tab === ui.tab ? "page" : "false"));
    const html = { ponto: screenPonto, relatorio: screenRelatorio, medicos: screenMedicos, ajustes: screenAjustes }[ui.tab]();
    $("#screen").innerHTML = html;
    tick();
  }

  function sessionItem(s, showDate) {
    return `<button class="item" data-act="edit-session" data-id="${s.id}">
      <div class="main"><div class="title">${esc(C.doctorName(state, s.doctorId))}</div>
        <div class="meta">${showDate ? esc(C.dateText(s.start)) + " · " : ""}${C.timeText(s.start)} – ${C.timeText(s.end)}${C.dayKey(s.start) !== C.dayKey(s.end) ? " (dia seguinte)" : ""}</div></div>
      <div class="end">${C.formatMoney(C.sessionCents(s))}<div class="meta">${C.durationText(C.sessionMs(s))}</div></div>
      <span class="chev" aria-hidden="true">›</span></button>`;
  }

  function doctorSelect(id, selected, withAll) {
    const docs = C.activeDoctors(state);
    const extra = selected && !docs.some(d => d.id === selected) ? state.doctors.filter(d => d.id === selected) : [];
    return `<select class="select" id="${id}">${withAll ? `<option value="">Todos os médicos</option>` : ""}
      ${[...docs, ...extra].map(d => `<option value="${d.id}" ${d.id === selected ? "selected" : ""}>${esc(d.name)}${d.archived ? " (arquivado)" : ""}</option>`).join("")}</select>`;
  }

  function screenPonto() {
    const on = !!state.running, docs = C.activeDoctors(state), t = todayTotals();
    if (!docs.some(d => d.id === state.activeDoctorId) && docs.length) { state.activeDoctorId = docs[0].id; save(); }
    const current = on ? state.running.doctorId : state.activeDoctorId;
    const last = !on && state.lastClosedId && state.sessions.find(s => s.id === state.lastClosedId);
    return `
      <header class="top"><p class="eyebrow">${esc(cap(C.dayTitle(Date.now())))}</p><h1>Ponto</h1></header>
      <section class="card">
        <label class="field-label" for="doctor-now">Trabalhando para</label>
        ${docs.length || on ? doctorSelect("doctor-now", current) : `<button class="btn btn-wide" data-act="new-doctor">${icon.plus} Cadastrar médico</button>`}
        ${current ? `<p class="note">${C.formatMoney(on ? (state.running.rateCents ?? C.doctorRate(state, current)) : C.doctorRate(state, current))} por hora</p>` : ""}
      </section>
      <section class="card clock ${on ? "on" : ""}">
        <p class="status"><span class="dot"></span>${on ? "Trabalhando agora" : "Parado"}</p>
        <div class="big" data-live="clock">${on ? C.clockText(runningMs()) : "0:00:00"}</div>
        <p class="sub" data-live="clock-sub">${on ? "" : "Toque em Iniciar quando começar"}</p>
        <button class="btn btn-primary btn-big" data-act="toggle">${on ? icon.stop + " Parar" : icon.play + " Iniciar"}</button>
        ${on ? `<div class="btn-row"><button class="btn btn-line" data-act="fix-start">Ajustar início</button><button class="btn btn-line" data-act="cancel-run">Cancelar</button></div>`
             : last ? `<div class="btn-row"><button class="btn btn-line" data-act="undo">${icon.undo} Desfazer última sessão</button></div>` : ""}
      </section>
      <div class="stats">
        <div class="stat"><div class="label">Hoje</div><div class="value" data-live="today-money">${C.formatMoney(t.cents)}</div><div class="extra" data-live="today-hours">${C.durationText(t.ms)}</div></div>
        <div class="stat"><div class="label">Este mês</div><div class="value" data-live="month-money">${C.formatMoney(monthTotals().cents)}</div><div class="extra" data-live="month-hours">${C.durationText(monthTotals().ms)}</div></div>
      </div>
      <h2>Sessões de hoje</h2>
      <div class="list">${t.list.length ? t.list.map(s => sessionItem(s)).join("") : `<div class="empty">Nenhuma sessão encerrada hoje.</div>`}</div>
      <div class="btn-row"><button class="btn btn-line" data-act="new-session">${icon.plus} Adicionar sessão</button></div>`;
  }

  function screenRelatorio() {
    const r = C.monthReport(state, ui.y, ui.m, ui.filter || null);
    const isNow = ui.y === new Date().getFullYear() && ui.m === new Date().getMonth();
    const top = Math.max(1, ...r.doctors.map(d => d.cents));
    return `
      <header class="top"><p class="eyebrow">Relatório mensal</p><h1>Relatório</h1></header>
      <div class="month-nav">
        <button class="icon-btn" data-act="month" data-d="-1" aria-label="Mês anterior">${icon.left}</button>
        <div class="name">${esc(cap(r.title))}</div>
        <button class="icon-btn" data-act="month" data-d="1" aria-label="Próximo mês" ${isNow ? "disabled" : ""}>${icon.right}</button>
      </div>
      <div class="field">${doctorSelect("report-filter", ui.filter, true)}</div>
      <section class="hero">
        <div class="label">Total ${ui.filter ? "com " + esc(C.doctorName(state, ui.filter)) : "do mês"}</div>
        <div class="value">${C.formatMoney(r.cents)}</div>
        <div class="meta">${C.durationText(r.ms)} trabalhadas · ${r.days.length} ${r.days.length === 1 ? "dia" : "dias"} · ${r.sessions.length} ${r.sessions.length === 1 ? "sessão" : "sessões"}</div>
      </section>
      <button class="btn btn-primary btn-wide" data-act="excel">${icon.down} Baixar planilha Excel</button>
      ${!ui.filter && r.doctors.length ? `<h2>Por médico</h2><div class="list">${r.doctors.map(d => `
        <div class="item"><div class="main"><div class="title">${esc(d.name)}</div>
          <div class="meta">${C.durationText(d.ms)} · ${d.count} ${d.count === 1 ? "sessão" : "sessões"}</div>
          <div class="bar"><i style="width:${Math.max(3, Math.round(d.cents / top * 100))}%"></i></div></div>
          <div class="end">${C.formatMoney(d.cents)}</div></div>`).join("")}</div>` : ""}
      <h2>Dias trabalhados</h2>
      ${r.days.length ? r.days.slice().reverse().map(d => `
        <div class="day-head"><b>${esc(cap(C.dayTitle(d.start)))}</b><span class="muted num">${C.durationText(d.ms)} · ${C.formatMoney(d.cents)}</span></div>
        <div class="list">${d.sessions.map(s => sessionItem(s)).join("")}</div>`).join("")
        : `<div class="list"><div class="empty">Nenhuma sessão neste mês.</div></div>`}
      <div class="btn-row"><button class="btn btn-line" data-act="new-session">${icon.plus} Adicionar sessão</button></div>`;
  }

  function screenMedicos() {
    const d = new Date(), active = C.activeDoctors(state), archived = state.doctors.filter(x => x.archived);
    const month = C.monthReport(state, d.getFullYear(), d.getMonth());
    const of = id => month.doctors.find(x => x.doctorId === id);
    return `
      <header class="top"><p class="eyebrow">Para quem você trabalha</p><h1>Médicos</h1></header>
      <form class="card" data-form="add-doctor">
        <b>Cadastrar médico</b>
        <div class="field" style="margin-top:12px"><label class="field-label" for="doctor-name">Nome</label><input class="input" id="doctor-name" placeholder="Ex.: Dra. Ana Souza" maxlength="60" autocomplete="off" autocapitalize="words"></div>
        <div class="field-row"><div><label class="field-label" for="doctor-rate">Valor da hora (R$)</label><input class="input num" id="doctor-rate" inputmode="decimal" value="${C.centsToInput(state.rateCents)}" autocomplete="off"></div>
        <button class="btn btn-primary" style="flex:0 0 auto;align-self:flex-end" type="submit">Adicionar</button></div>
      </form>
      <div class="list">${active.length ? active.map(x => { const m = of(x.id); return `
        <div class="item"><div class="main"><div class="title">${esc(x.name)}</div>
          <div class="meta"><b>${C.formatMoney(x.rateCents)}/h</b> · este mês: ${m ? C.durationText(m.ms) + " · " + C.formatMoney(m.cents) : "nenhuma sessão"}</div></div>
          <button class="icon-btn" data-act="rename-doctor" data-id="${x.id}" aria-label="Editar ${esc(x.name)}">${icon.edit}</button></div>`; }).join("")
        : `<div class="empty">Cadastre o primeiro médico acima.</div>`}</div>
      ${archived.length ? `<h2>Arquivados</h2><div class="list">${archived.map(x => `
        <div class="item"><div class="main"><div class="title">${esc(x.name)}</div><div class="meta">Não aparece na escolha do ponto</div></div>
          <button class="btn btn-small btn-line" data-act="restore-doctor" data-id="${x.id}">Restaurar</button></div>`).join("")}</div>` : ""}`;
  }

  function screenAjustes() {
    return `
      <header class="top"><p class="eyebrow">Valor da hora e seus dados</p><h1>Ajustes</h1></header>
      <form class="card" data-form="rate">
        <label class="field-label" for="rate">Valor da hora padrão para novos médicos (R$)</label>
        <div class="field-row"><input class="input num" id="rate" inputmode="decimal" value="${C.centsToInput(state.rateCents)}" autocomplete="off">
        <button class="btn btn-primary" style="flex:0 0 auto" type="submit">Salvar</button></div>
        <p class="note">Cada médico tem o seu valor da hora: mude-o na aba Médicos, tocando no lápis ao lado do nome. Cada sessão guarda o valor com que foi feita.</p>
      </form>
      <section class="card">
        <b>Cor do app</b>
        <div class="swatches">${window.Themes.THEMES.map(t => { const on = window.Themes.themeOf(state.bg).id === t.id; return `
          <button class="swatch ${on ? "on" : ""}" data-act="bg" data-id="${t.id}" aria-pressed="${on}" aria-label="Tema ${t.name}">
            <span style="--l1:${t.light.bg};--l2:${t.light.primary};--d1:${t.dark.bg};--d2:${t.dark.primary}">${on ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>' : ""}</span>${t.name}</button>`; }).join("")}</div>
      </section>
      <section class="card">
        <b>Onde ficam os dados</b>
        <p class="note">Tudo fica salvo só neste aparelho, no armazenamento deste app. Nada é enviado pela internet. Se apagar o app ou os dados do Safari, os registros se perdem. Faça uma cópia de segurança de vez em quando.</p>
        <div class="btn-row"><button class="btn btn-line" data-act="backup">${icon.down} Cópia de segurança</button></div>
        <div class="btn-row"><label class="btn btn-line" style="flex:1">Restaurar cópia<input type="file" accept="application/json,.json" data-act="restore" hidden></label></div>
      </section>
      <section class="card">
        <b>Instalar no iPhone</b>
        <ol class="steps"><li>Abra este app no Safari.</li><li>Toque em Compartilhar (o quadrado com a seta).</li><li>Toque em “Adicionar à Tela de Início”.</li></ol>
        <p class="note">Aberto pela Tela de Início, ele funciona como um aplicativo, também sem internet.</p>
      </section>
      <div class="btn-row"><button class="btn btn-danger" data-act="wipe">Apagar todos os dados</button></div>`;
  }

  // ---------- Atualização ao vivo (a cada segundo) ----------
  function set(name, text) { const el = document.querySelector(`[data-live="${name}"]`); if (el && el.textContent !== text) el.textContent = text; }
  function tick() {
    if (ui.tab !== "ponto") return;
    if (state.running) {
      set("clock", C.clockText(runningMs()));
      set("clock-sub", "Desde " + C.timeText(state.running.start) + " · " + C.formatMoney(runningCents()));
    }
    const t = todayTotals(), m = monthTotals();
    set("today-money", C.formatMoney(t.cents)); set("today-hours", C.durationText(t.ms));
    set("month-money", C.formatMoney(m.cents)); set("month-hours", C.durationText(m.ms));
  }
  setInterval(tick, 1000);
  // Ao voltar para o app: só redesenha se os dados salvos mudaram (outra aba, cópia restaurada).
  // Assim, fechar o seletor de arquivos não apaga a escolha.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    const saved = localStorage.getItem(KEY);
    if (saved && saved !== JSON.stringify(state)) { state = load(); render(); } else tick();
  });

  // ---------- Folha de edição ----------
  function openSheet(html, onReady) {
    $(".sheet-panel").innerHTML = html;
    $("#sheet").hidden = false;
    if (onReady) onReady($(".sheet-panel"));
  }
  function closeSheet() { $("#sheet").hidden = true; $(".sheet-panel").innerHTML = ""; }

  function sessionSheet(session) {
    const isNew = !session.id;
    openSheet(`
      <h3 id="sheet-title">${isNew ? "Nova sessão" : "Editar sessão"}</h3>
      <form data-form="session">
        <div class="field"><label class="field-label" for="s-doctor">Médico</label>${doctorSelect("s-doctor", session.doctorId)}</div>
        <div class="field"><label class="field-label" for="s-start">Início</label><input class="input" type="datetime-local" id="s-start" value="${C.toLocalInput(session.start)}"></div>
        <div class="field"><label class="field-label" for="s-end">Fim</label><input class="input" type="datetime-local" id="s-end" value="${C.toLocalInput(session.end)}"></div>
        <div class="field"><label class="field-label" for="s-rate">Valor da hora (R$)</label><input class="input num" id="s-rate" inputmode="decimal" value="${C.centsToInput(session.rateCents)}"></div>
        <div class="preview"><span id="s-dur">—</span><b id="s-val">—</b></div>
        <p class="error" id="s-err" hidden></p>
        <button class="btn btn-primary btn-wide" type="submit">Salvar</button>
        <div class="btn-row">${isNew ? "" : `<button class="btn btn-danger" type="button" data-act="delete-session" data-id="${session.id}">Excluir</button>`}
          <button class="btn btn-line" type="button" data-act="close-sheet">Cancelar</button></div>
      </form>`, panel => {
      const read = () => ({ id: session.id, doctorId: panel.querySelector("#s-doctor").value, start: C.fromLocalInput(panel.querySelector("#s-start").value), end: C.fromLocalInput(panel.querySelector("#s-end").value), rateCents: C.parseMoney(panel.querySelector("#s-rate").value) });
      const update = () => {
        const s = read(), ok = Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.rateCents !== null;
        panel.querySelector("#s-dur").textContent = ok ? "Duração " + C.durationText(s.end - s.start) : "—";
        panel.querySelector("#s-val").textContent = ok ? C.formatMoney(C.sessionCents(s)) : "—";
      };
      // no formulário (que some com a folha), não no painel (que fica): senão o cálculo velho roda em outras folhas
      const form = panel.querySelector("form");
      form.addEventListener("input", update); form.addEventListener("change", update); update();
      panel.querySelector("form").addEventListener("submit", e => {
        e.preventDefault();
        const s = read(), err = s.rateCents === null ? "Valor da hora inválido." : C.checkSession(s), box = panel.querySelector("#s-err");
        if (err) { box.textContent = err; box.hidden = false; return; }
        if (isNew) { s.id = C.newId(); state.sessions.push(s); } else Object.assign(state.sessions.find(x => x.id === s.id), s);
        if (state.lastClosedId === s.id) state.lastClosedId = null;
        save(); closeSheet(); render(); toast(isNew ? "Sessão adicionada" : "Sessão salva");
      });
    });
  }

  function doctorSheet(doc) {
    openSheet(`
      <h3 id="sheet-title">${doc ? "Médico" : "Cadastrar médico"}</h3>
      <form data-form="doctor">
        <div class="field"><label class="field-label" for="d-name">Nome</label><input class="input" id="d-name" maxlength="60" autocomplete="off" autocapitalize="words" value="${esc(doc ? doc.name : "")}" placeholder="Ex.: Dr. Carlos Lima"></div>
        <div class="field"><label class="field-label" for="d-rate">Valor da hora (R$)</label><input class="input num" id="d-rate" inputmode="decimal" autocomplete="off" value="${C.centsToInput(doc ? doc.rateCents : state.rateCents)}"></div>
        ${doc ? `<label class="check"><input type="checkbox" id="d-apply"> Usar também nas sessões de ${esc(C.MONTHS[new Date().getMonth()])} deste médico</label>` : ""}
        <p class="note" style="margin:0 0 14px">O valor novo vale para os próximos turnos. As sessões já feitas guardam o valor com que foram feitas.</p>
        <p class="error" id="d-err" hidden></p>
        <button class="btn btn-primary btn-wide" type="submit">Salvar</button>
        <div class="btn-row">${doc ? `<button class="btn btn-danger" type="button" data-act="archive-doctor" data-id="${doc.id}">Arquivar</button>` : ""}
          <button class="btn btn-line" type="button" data-act="close-sheet">Cancelar</button></div>
      </form>`, panel => {
      const input = panel.querySelector("#d-name");
      setTimeout(() => input.focus(), 50);
      panel.querySelector("form").addEventListener("submit", e => {
        e.preventDefault();
        const name = input.value.trim().replace(/\s+/g, " "), rate = C.parseMoney(panel.querySelector("#d-rate").value), b = panel.querySelector("#d-err");
        if (!name) { b.textContent = "Escreva o nome."; b.hidden = false; return; }
        if (rate === null) { b.textContent = "Valor da hora inválido. Ex.: 62,50"; b.hidden = false; return; }
        let applied = 0;
        if (doc) {
          const d = state.doctors.find(x => x.id === doc.id);
          d.name = name; d.rateCents = rate;
          if (panel.querySelector("#d-apply")?.checked) {
            const now = new Date();
            for (const s of C.monthSessions(state, now.getFullYear(), now.getMonth(), d.id)) { s.rateCents = rate; applied++; }
            if (state.running && state.running.doctorId === d.id) state.running.rateCents = rate;
          }
        } else { const d = { id: C.newId(), name, archived: false, rateCents: rate }; state.doctors.push(d); if (!state.running) state.activeDoctorId = d.id; }
        save(); closeSheet(); render();
        toast(!doc ? "Médico cadastrado" : applied ? `Salvo e aplicado a ${applied} ${applied === 1 ? "sessão" : "sessões"}` : "Médico salvo");
      });
    });
  }

  function fixStartSheet() {
    const r = state.running;
    openSheet(`
      <h3 id="sheet-title">Ajustar início</h3>
      <form data-form="fix">
        <div class="field"><label class="field-label" for="f-start">Comecei a trabalhar em</label><input class="input" type="datetime-local" id="f-start" value="${C.toLocalInput(r.start)}"></div>
        <p class="error" id="f-err" hidden></p>
        <button class="btn btn-primary btn-wide" type="submit">Salvar</button>
        <div class="btn-row"><button class="btn btn-line" type="button" data-act="close-sheet">Cancelar</button></div>
      </form>`, panel => {
      panel.querySelector("form").addEventListener("submit", e => {
        e.preventDefault();
        const t = C.fromLocalInput(panel.querySelector("#f-start").value), b = panel.querySelector("#f-err");
        if (!Number.isFinite(t) || t > Date.now()) { b.textContent = "O início precisa ser agora ou antes."; b.hidden = false; return; }
        if (Date.now() - t > 48 * C.HOUR) { b.textContent = "O início pode ser no máximo 48 horas atrás."; b.hidden = false; return; }
        state.running.start = t; save(); closeSheet(); render(); toast("Início ajustado");
      });
    });
  }

  // ---------- Arquivos: planilha e cópia de segurança ----------
  const scripts = {};
  function loadScript(src) {
    return scripts[src] || (scripts[src] = new Promise((ok, fail) => {
      const s = document.createElement("script"); s.src = src; s.onload = ok;
      s.onerror = () => { delete scripts[src]; fail(new Error("Falha ao carregar " + src)); };
      document.head.appendChild(s);
    }));
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }
  // No iPhone o arquivo sai pela folha de compartilhar (Salvar em Arquivos, WhatsApp, e-mail).
  // Se o Safari recusar porque o toque "esfriou" enquanto a planilha era feita, o arquivo pronto
  // fica guardado e um botão pede um toque novo.
  let pending = null;
  async function deliver(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (mobile && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) {
        if (e && e.name === "AbortError") return;
        pending = { blob, file, name };
        openSheet(`<h3 id="sheet-title">Arquivo pronto</h3>
          <p class="note" style="margin-bottom:16px">${esc(name)}</p>
          <button class="btn btn-primary btn-wide" data-act="share-pending">${icon.down} Compartilhar ou salvar</button>
          <div class="btn-row"><button class="btn btn-line" data-act="close-sheet">Fechar</button></div>`);
        return;
      }
    }
    download(blob, name);
  }
  async function exportExcel(btn) {
    try {
      if (btn) { btn.disabled = true; btn.textContent = "Gerando planilha…"; }
      if (!window.ExcelJS) await loadScript("vendor/exceljs.min.js");
      const report = C.monthReport(state, ui.y, ui.m, ui.filter || null), who = ui.filter ? C.doctorName(state, ui.filter) : "";
      const wb = window.buildWorkbook(window.ExcelJS, C, state, report, who, window.Themes.sheetColors(state.bg));
      const buf = await wb.xlsx.writeBuffer();
      await deliver(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), window.workbookFileName(report, who));
    } catch (e) { toast("Não consegui gerar a planilha."); console.error(e); }
    finally { render(); }
  }
  function backup() {
    const name = "Ponto-e-Ganhos-copia-" + C.dayKey(Date.now()) + ".json";
    deliver(new Blob([JSON.stringify(state, null, 1)], { type: "application/json" }), name);
  }
  function restore(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    f.text().then(text => {
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.sessions) || !Array.isArray(data.doctors)) throw new Error("formato");
      if (!confirm(`Restaurar a cópia com ${data.doctors.length} médico(s) e ${data.sessions.length} sessão(ões)? Os dados atuais deste aparelho serão substituídos.`)) return;
      state = C.normalize(data); save(); render(); toast("Cópia restaurada");
    }).catch(() => toast("Esse arquivo não é uma cópia do Ponto e Ganhos."));
    input.value = "";
  }

  // ---------- Toques ----------
  let toastTimer;
  function toast(text) {
    const t = $("#toast"); t.textContent = text; t.hidden = false;
    t.classList.toggle("top", !$("#sheet").hidden);   // com uma folha aberta, o aviso vai para cima e não cobre os botões
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }

  const actions = {
    toggle() {
      if (state.running) {
        const s = C.stopRunning(state, Date.now());
        save(); render(); toast("Sessão salva: " + C.durationText(C.sessionMs(s)) + " · " + C.formatMoney(C.sessionCents(s)));
        return;
      }
      const docs = C.activeDoctors(state);
      if (!docs.length) return doctorSheet(null);
      const id = docs.some(d => d.id === state.activeDoctorId) ? state.activeDoctorId : docs[0].id;
      state.running = { doctorId: id, start: Date.now(), rateCents: C.doctorRate(state, id) };
      state.lastClosedId = null;
      save(); render();
    },
    "cancel-run"() { if (confirm("Cancelar este turno? O tempo dele não será salvo.")) { state.running = null; save(); render(); } },
    "fix-start"() { if (state.running) fixStartSheet(); },
    undo() {
      const s = state.sessions.find(x => x.id === state.lastClosedId);
      if (!s || !confirm(`Desfazer a última sessão (${C.durationText(C.sessionMs(s))} · ${C.formatMoney(C.sessionCents(s))})?`)) return;
      state.sessions = state.sessions.filter(x => x.id !== s.id); state.lastClosedId = null; save(); render(); toast("Sessão desfeita");
    },
    "new-doctor"() { doctorSheet(null); },
    "rename-doctor"(el) { doctorSheet(state.doctors.find(d => d.id === el.dataset.id)); },
    "archive-doctor"(el) {
      const d = state.doctors.find(x => x.id === el.dataset.id);
      if (!d) return;
      if (state.running && state.running.doctorId === d.id) { toast("Pare o turno deste médico antes."); return; }
      if (!confirm(`Arquivar ${d.name}? As sessões dele continuam no relatório.`)) return;
      d.archived = true; if (state.activeDoctorId === d.id) state.activeDoctorId = null; save(); closeSheet(); render();
    },
    "restore-doctor"(el) { const d = state.doctors.find(x => x.id === el.dataset.id); if (d) { d.archived = false; save(); render(); } },
    "new-session"() {
      if (!C.activeDoctors(state).length) return doctorSheet(null);
      const end = Math.floor(Date.now() / 60000) * 60000;
      const docId = ui.tab === "relatorio" && ui.filter ? ui.filter : (state.activeDoctorId || C.activeDoctors(state)[0].id);
      sessionSheet({ doctorId: docId, start: end - 4 * C.HOUR, end, rateCents: C.doctorRate(state, docId) });
    },
    "edit-session"(el) { const s = state.sessions.find(x => x.id === el.dataset.id); if (s) sessionSheet(Object.assign({}, s)); },
    "delete-session"(el) {
      if (!confirm("Excluir esta sessão?")) return;
      state.sessions = state.sessions.filter(x => x.id !== el.dataset.id); save(); closeSheet(); render(); toast("Sessão excluída");
    },
    "close-sheet"() { closeSheet(); },
    "share-pending"() {
      const p = pending;
      if (!p) return closeSheet();
      navigator.share({ files: [p.file], title: p.name })
        .then(() => { pending = null; closeSheet(); })
        .catch(e => { if (e && e.name === "AbortError") return; pending = null; closeSheet(); download(p.blob, p.name); });
    },
    month(el) {
      const d = new Date(ui.y, ui.m + Number(el.dataset.d), 1), now = new Date();
      if (d > new Date(now.getFullYear(), now.getMonth(), 1)) return;
      ui.y = d.getFullYear(); ui.m = d.getMonth(); render();
    },
    excel(el) { exportExcel(el); },
    backup() { backup(); },
    bg(el) { state.bg = el.dataset.id; save(); render(); },
    wipe() {
      if (!confirm("Apagar TODOS os médicos e sessões deste aparelho?")) return;
      if (!confirm("Tem certeza? Isso não pode ser desfeito.")) return;
      state = C.emptyState(); save(); render(); toast("Dados apagados");
    },
  };

  document.addEventListener("click", e => {
    const tab = e.target.closest(".tabs button");
    if (tab) {
      ui.tab = tab.dataset.tab; render(); window.scrollTo(0, 0);
      // carrega a biblioteca da planilha antes do toque em "Baixar", para o iPhone aceitar compartilhar
      if (ui.tab === "relatorio" && !window.ExcelJS) loadScript("vendor/exceljs.min.js").catch(() => {});
      return;
    }
    const el = e.target.closest("[data-act]");
    if (el && el.tagName !== "INPUT" && actions[el.dataset.act]) { e.preventDefault(); actions[el.dataset.act](el); }
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.id === "doctor-now") {
      if (state.running) { state.running.doctorId = t.value; state.running.rateCents = C.doctorRate(state, t.value); }
      else state.activeDoctorId = t.value;
      save(); render();
    } else if (t.id === "s-doctor") {
      // na edição de uma sessão, trocar o médico traz o valor da hora dele
      const rate = document.getElementById("s-rate");
      if (rate) { rate.value = C.centsToInput(C.doctorRate(state, t.value)); rate.dispatchEvent(new Event("input", { bubbles: true })); }
    } else if (t.id === "report-filter") { ui.filter = t.value; render(); }
    else if (t.dataset.act === "restore") restore(t);
  });
  document.addEventListener("submit", e => {
    const form = e.target.dataset.form;
    if (form === "add-doctor") {
      e.preventDefault();
      const input = $("#doctor-name"), name = input.value.trim().replace(/\s+/g, " "), rate = C.parseMoney($("#doctor-rate").value);
      if (!name) { input.focus(); return; }
      if (rate === null) { toast("Valor da hora inválido. Ex.: 62,50"); return; }
      const d = { id: C.newId(), name, archived: false, rateCents: rate };
      state.doctors.push(d); if (!state.running && !C.activeDoctors(state).some(x => x.id === state.activeDoctorId && x.id !== d.id)) state.activeDoctorId = d.id;
      save(); render(); toast("Médico cadastrado");
    } else if (form === "rate") {
      e.preventDefault();
      const v = C.parseMoney($("#rate").value);
      if (v === null) { toast("Valor inválido. Ex.: 50,75"); return; }
      state.rateCents = v; save(); render(); toast("Padrão para novos médicos: " + C.formatMoney(v));
    }
  });

  render();

  // Funciona sem internet depois da primeira abertura
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  window.__app = { get state() { return state; }, ui, render, actions };
})();
