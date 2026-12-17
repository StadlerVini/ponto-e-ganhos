/* Ponto e Ganhos — temas de cor. Cada tema muda o app inteiro, no claro e no escuro.
   Os ids ficam como antes (rosa, branco, lilas, azul, menta, pessego), para quem já escolheu um. */
(function (root) {
  "use strict";
  const T = (id, name, light, dark) => ({ id, name, light, dark });
  const THEMES = [
    T("rosa", "Rosa",
      { bg: "#FFF5F8", surface: "#FFFFFF", soft: "#FDE7EF", line: "#F4D3E0", ink: "#3A0F22", muted: "#85566B", primary: "#C2306B", primaryInk: "#FFFFFF" },
      { bg: "#1E0E15", surface: "#2B1520", soft: "#3A1C2A", line: "#4A2637", ink: "#FBEAF1", muted: "#C9A0B2", primary: "#F06A9F", primaryInk: "#2A0716" }),
    T("lilas", "Lilás",
      { bg: "#F7F3FF", surface: "#FFFFFF", soft: "#EDE5FF", line: "#DDD0F7", ink: "#24123F", muted: "#66558A", primary: "#6D3FD1", primaryInk: "#FFFFFF" },
      { bg: "#15111F", surface: "#221B31", soft: "#2E2442", line: "#3A2F52", ink: "#F1ECFF", muted: "#B4A6D3", primary: "#B69BFF", primaryInk: "#1E1235" }),
    T("azul", "Azul",
      { bg: "#F2F7FF", surface: "#FFFFFF", soft: "#E1ECFF", line: "#CFDDF5", ink: "#0F2340", muted: "#506583", primary: "#1F5FC4", primaryInk: "#FFFFFF" },
      { bg: "#0E1521", surface: "#1A2333", soft: "#22304A", line: "#2D3C57", ink: "#EAF1FF", muted: "#A3B4CF", primary: "#7DB0FF", primaryInk: "#0B1A33" }),
    T("menta", "Verde",
      { bg: "#F0FAF5", surface: "#FFFFFF", soft: "#DDF3E8", line: "#C9E6D7", ink: "#0F2E22", muted: "#4A6A5C", primary: "#1C7650", primaryInk: "#FFFFFF" },
      { bg: "#0D1A15", surface: "#182A22", soft: "#1F382D", line: "#2A4638", ink: "#E6F7EE", muted: "#9FC4B2", primary: "#5FD3A0", primaryInk: "#08261A" }),
    T("pessego", "Pêssego",
      { bg: "#FFF5EE", surface: "#FFFFFF", soft: "#FFE6D6", line: "#F6D3BD", ink: "#3A1A0B", muted: "#835C46", primary: "#B04A14", primaryInk: "#FFFFFF" },
      { bg: "#1F140F", surface: "#2E2019", soft: "#3B2A20", line: "#4A3428", ink: "#FFEFE5", muted: "#D1AE98", primary: "#FF9F6B", primaryInk: "#2E1206" }),
    T("branco", "Neutro",
      { bg: "#F5F5F7", surface: "#FFFFFF", soft: "#EBEBEF", line: "#DDDDE3", ink: "#1C1C1E", muted: "#5F5F66", primary: "#1C1C1E", primaryInk: "#FFFFFF" },
      { bg: "#111113", surface: "#1E1E21", soft: "#2A2A2E", line: "#36363B", ink: "#F2F2F5", muted: "#A1A1A8", primary: "#F2F2F5", primaryInk: "#111113" }),
  ];
  const themeOf = id => THEMES.find(t => t.id === id) || THEMES[0];

  // Cores da planilha, do tema claro (o Excel não tem modo escuro): ARGB sem "#".
  const argb = hex => "FF" + hex.slice(1).toUpperCase();
  const sheetColors = id => { const l = themeOf(id).light; return { accent: argb(l.primary), zebra: argb(l.soft), line: argb(l.line), ink: argb(l.ink), muted: argb(l.muted), onAccent: argb(l.primaryInk) }; };

  const api = { THEMES, themeOf, sheetColors };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Themes = api;
})(typeof window !== "undefined" ? window : globalThis);
