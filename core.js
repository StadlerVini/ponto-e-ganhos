/* Ponto e Ganhos — regras puras (sem tela): dinheiro em centavos, sessões, relatório do mês.
   Funciona no navegador (window.Core) e no Node (require), para os testes. */
(function (root) {
  "use strict";

  const HOUR = 3600000;
  const DAY = 86400000;
  const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

  // ---------- Dinheiro: sempre em centavos inteiros ----------
  const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatMoney = cents => BRL.format((cents || 0) / 100).replace(/ /g, " ");

  // Aceita "50", "50,75", "R$ 1.234,56", "1234.5". Devolve centavos ou null.
  function parseMoney(text) {
    if (typeof text === "number") return Number.isFinite(text) ? Math.round(text * 100) : null;
    let s = String(text || "").replace(/[^\d,.-]/g, "");
    if (!s || s === "-") return null;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if (/\.\d{3}$/.test(s) || (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    const v = Number(s);
    if (!Number.isFinite(v) || v < 0) return null;
    return Math.round(v * 100);
  }
  // Para o campo de texto: 5075 -> "50,75"
  const centsToInput = cents => ((cents || 0) / 100).toFixed(2).replace(".", ",");

  // ---------- Tempo ----------
  const pad = n => String(n).padStart(2, "0");
  function durationText(ms) {
    const min = Math.max(0, Math.round(ms / 60000)), h = Math.floor(min / 60), m = min % 60;
    return h + "h" + pad(m);
  }
  function clockText(ms) { // cronômetro: 1:05:09
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 3600) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60);
  }
  const timeText = ms => { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const dayKey = ms => { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const dateText = ms => { const d = new Date(ms); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); };
  const dayTitle = ms => { const d = new Date(ms); return WEEKDAYS[d.getDay()] + ", " + d.getDate() + " de " + MONTHS[d.getMonth()]; };
  const monthTitle = (y, m) => MONTHS[m] + " de " + y; // m: 0 a 11
  const monthStart = (y, m) => new Date(y, m, 1).getTime();
  // Para <input type="datetime-local">
  const toLocalInput = ms => { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  function fromLocalInput(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(text || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null;
  }

  // ---------- Sessões ----------
  // Uma sessão: { id, doctorId, start, end, rateCents }. Ela conta no dia (e no mês) em que começou,
  // como um plantão: 19:00 do dia 15 até 07:00 do dia 16 é do dia 15.
  const sessionMs = s => Math.max(0, s.end - s.start);
  const sessionCents = s => Math.round(sessionMs(s) / HOUR * s.rateCents);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function checkSession(s) {
    if (!s.doctorId) return "Escolha o médico.";
    if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) return "Preencha início e fim.";
    if (s.end <= s.start) return "O fim precisa ser depois do início.";
    if (s.end - s.start > 48 * HOUR) return "Uma sessão pode ter no máximo 48 horas.";
    if (!Number.isInteger(s.rateCents) || s.rateCents < 0) return "Valor da hora inválido.";
    return null;
  }

  function emptyState() {
    return { version: 1, rateCents: 5000, doctors: [], activeDoctorId: null, sessions: [], running: null, lastClosedId: null };
  }
  // Lê o que estiver salvo e completa o que faltar, sem perder nada.
  function normalize(raw) {
    const s = Object.assign(emptyState(), raw && typeof raw === "object" ? raw : {});
    s.doctors = Array.isArray(s.doctors) ? s.doctors.filter(d => d && d.id && typeof d.name === "string") : [];
    s.sessions = Array.isArray(s.sessions) ? s.sessions.filter(x => x && x.id && Number.isFinite(x.start) && Number.isFinite(x.end)) : [];
    if (!Number.isInteger(s.rateCents) || s.rateCents < 0) s.rateCents = 5000;
    // Cada médico tem o seu valor da hora; quem veio de antes recebe o valor geral de então.
    for (const d of s.doctors) if (!Number.isInteger(d.rateCents) || d.rateCents < 0) d.rateCents = s.rateCents;
    if (s.running && !(Number.isFinite(s.running.start) && s.running.doctorId)) s.running = null;
    return s;
  }

  const doctorRate = (state, id) => { const d = state.doctors.find(x => x.id === id); return d && Number.isInteger(d.rateCents) ? d.rateCents : state.rateCents; };
  const doctorName = (state, id) => (state.doctors.find(d => d.id === id) || { name: "Médico removido" }).name;
  const activeDoctors = state => state.doctors.filter(d => !d.archived).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  // Fecha o turno em andamento e devolve a sessão criada.
  function stopRunning(state, now) {
    const r = state.running;
    if (!r) return null;
    const s = { id: newId(), doctorId: r.doctorId, start: r.start, end: Math.max(now, r.start + 60000), rateCents: r.rateCents ?? state.rateCents };
    state.sessions.push(s);
    state.running = null;
    state.lastClosedId = s.id;
    return s;
  }

  // ---------- Relatório ----------
  function monthSessions(state, y, m, doctorId) {
    const from = monthStart(y, m), to = monthStart(y, m + 1);
    return state.sessions
      .filter(s => s.start >= from && s.start < to && (!doctorId || s.doctorId === doctorId))
      .sort((a, b) => a.start - b.start);
  }

  function monthReport(state, y, m, doctorId) {
    const list = monthSessions(state, y, m, doctorId);
    const days = new Map(), byDoctor = new Map();
    let ms = 0, cents = 0;
    for (const s of list) {
      const t = sessionMs(s), c = sessionCents(s), k = dayKey(s.start);
      ms += t; cents += c;
      if (!days.has(k)) days.set(k, { key: k, start: s.start, ms: 0, cents: 0, sessions: [] });
      const d = days.get(k); d.ms += t; d.cents += c; d.sessions.push(s);
      if (!byDoctor.has(s.doctorId)) byDoctor.set(s.doctorId, { doctorId: s.doctorId, name: doctorName(state, s.doctorId), ms: 0, cents: 0, count: 0, rates: new Set() });
      const b = byDoctor.get(s.doctorId); b.ms += t; b.cents += c; b.count++; b.rates.add(s.rateCents);
    }
    return {
      y, m, title: monthTitle(y, m), sessions: list, ms, cents,
      days: [...days.values()],
      // rateCents: o valor da hora do mês, ou null quando as sessões usaram valores diferentes
      doctors: [...byDoctor.values()].map(b => Object.assign(b, { rateCents: b.rates.size === 1 ? [...b.rates][0] : null })).sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name, "pt-BR")),
    };
  }

  // Linhas da planilha: valores prontos, horas como fração de dia (o formato do Excel).
  function sheetRows(state, report) {
    return report.sessions.map(s => {
      const d = new Date(s.start);
      return {
        date: s.start, weekday: WEEKDAYS_SHORT[d.getDay()], doctor: doctorName(state, s.doctorId),
        start: s.start, end: s.end, hours: sessionMs(s) / DAY, rate: s.rateCents / 100, value: sessionCents(s) / 100,
      };
    });
  }

  const api = {
    HOUR, DAY, MONTHS, WEEKDAYS, WEEKDAYS_SHORT,
    formatMoney, parseMoney, centsToInput, durationText, clockText, timeText, dayKey, dateText, dayTitle, monthTitle, monthStart,
    toLocalInput, fromLocalInput, sessionMs, sessionCents, newId, checkSession, emptyState, normalize, doctorName, doctorRate, activeDoctors,
    stopRunning, monthSessions, monthReport, sheetRows,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== "undefined" ? window : globalThis);
