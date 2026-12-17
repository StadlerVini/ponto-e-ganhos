/* Ponto e Ganhos — planilha Excel formatada do mês (ExcelJS).
   No navegador: window.buildWorkbook(ExcelJS, Core, state, report, filterName, cores do tema).
   No Node (testes): require("./excel.js")(...) com o mesmo formato. */
(function (root) {
  "use strict";

  // Cores padrão (rosa); o app manda as do tema escolhido (themes.js: sheetColors)
  const DEFAULT_COLORS = { accent: "FFC2306B", zebra: "FFFDEEF4", line: "FFF2CADA", ink: "FF3A0F22", muted: "FF8A5A6E", onAccent: "FFFFFFFF" };
  const MONEY = '"R$" #,##0.00', HOURS = "[h]:mm", DATE = "dd/mm/yyyy", STAMP = "dd/mm/yyyy hh:mm";

  // O Excel não tem fuso: grava a hora local como se fosse UTC, para ler 08:00 como 08:00.
  const asExcel = ms => { const d = new Date(ms); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())); };
  const asExcelDay = ms => { const d = new Date(ms); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };

  function styles(col) {
    const side = { style: "thin", color: { argb: col.line } }, border = { top: side, bottom: side, left: side, right: side };
    return {
      header(row) {
        row.height = 34;
        row.eachCell(c => {
          c.font = { bold: true, color: { argb: col.onAccent } };
          c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col.accent } };
          c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
          c.border = border;
        });
      },
      body(row, zebra) {
        row.eachCell({ includeEmpty: true }, c => {
          c.border = border;
          c.font = { color: { argb: col.ink } };
          if (zebra) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: col.zebra } };
          c.alignment = Object.assign({ vertical: "middle" }, c.alignment || {});
        });
      },
      totals(row) {
        row.height = 20;
        row.eachCell({ includeEmpty: true }, c => {
          c.font = { bold: true, color: { argb: col.ink } };
          c.border = Object.assign({}, border, { top: { style: "medium", color: { argb: col.accent } } });
        });
      },
      titleBlock(ws, title, lines, width) {
        ws.mergeCells(1, 1, 1, width);
        const t = ws.getCell(1, 1);
        t.value = title;
        t.font = { bold: true, size: 16, color: { argb: col.accent } };
        t.alignment = { vertical: "middle" };
        ws.getRow(1).height = 28;
        lines.forEach((text, i) => { const c = ws.getCell(2 + i, 1); c.value = text; c.font = { color: { argb: col.muted } }; });
      },
    };
  }

  function buildWorkbook(ExcelJS, Core, state, report, filterName, colors) {
    const { header, body, totals, titleBlock } = styles(Object.assign({}, DEFAULT_COLORS, colors || {}));
    const wb = new ExcelJS.Workbook();
    wb.creator = "Ponto e Ganhos";
    wb.created = new Date();
    const title = "Relatório de horas — " + report.title;
    const generated = "Gerado em " + Core.dateText(Date.now()) + " às " + Core.timeText(Date.now());
    const who = "Médico: " + (filterName || "todos");
    const rows = Core.sheetRows(state, report);

    // 1. Resumo por médico
    const r = wb.addWorksheet("Resumo", { views: [{ showGridLines: false }] });
    r.columns = [{ width: 34 }, { width: 11 }, { width: 12 }, { width: 18 }, { width: 18 }];
    titleBlock(r, title, [who, generated], 5);
    r.getRow(5).values = ["Médico", "Sessões", "Horas", "Valor de referência (R$/hora)", "Valor"];
    header(r.getRow(5));
    report.doctors.forEach((d, i) => {
      // valor de referência: o valor da hora das sessões do mês, ou "vários" se mudou no meio do mês
      const row = r.addRow([d.name, d.count, d.ms / Core.DAY, d.rateCents === null ? "vários" : d.rateCents / 100, d.cents / 100]);
      row.getCell(3).numFmt = HOURS; row.getCell(4).numFmt = MONEY; row.getCell(5).numFmt = MONEY;
      [2, 3].forEach(k => { row.getCell(k).alignment = { horizontal: "center" }; });
      if (d.rateCents === null) row.getCell(4).alignment = { horizontal: "right" };
      body(row, i % 2 === 1);
    });
    if (!report.doctors.length) body(r.addRow(["Nenhuma sessão neste mês", 0, 0, null, 0]), false);
    const first = 6, last = r.rowCount;
    const tr = r.addRow(["Total do mês",
      { formula: `SUM(B${first}:B${last})`, result: report.sessions.length },
      { formula: `SUM(C${first}:C${last})`, result: report.ms / Core.DAY },
      null,
      { formula: `SUM(E${first}:E${last})`, result: report.cents / 100 }]);
    [2, 3].forEach(k => { tr.getCell(k).alignment = { horizontal: "center" }; }); tr.getCell(3).numFmt = HOURS; tr.getCell(5).numFmt = MONEY;
    totals(tr);
    r.getRow(5).getCell(1).alignment = { horizontal: "left", vertical: "middle" };

    // 2. Todas as sessões
    const s = wb.addWorksheet("Sessões", { views: [{ state: "frozen", ySplit: 1 }] });
    s.columns = [
      { header: "Entrada (data e hora)", width: 18 }, { header: "Saída (data e hora)", width: 18 }, { header: "Dia", width: 7 },
      { header: "Médico", width: 28 }, { header: "Horas", width: 9 }, { header: "Valor de referência (R$/hora)", width: 16 }, { header: "Valor", width: 15 },
    ];
    header(s.getRow(1));
    rows.forEach((x, i) => {
      const row = s.addRow([asExcel(x.start), asExcel(x.end), x.weekday, x.doctor, x.hours, x.rate, x.value]);
      row.getCell(1).numFmt = STAMP; row.getCell(2).numFmt = STAMP;
      row.getCell(5).numFmt = HOURS; row.getCell(6).numFmt = MONEY; row.getCell(7).numFmt = MONEY;
      [1, 2, 3, 5].forEach(k => { row.getCell(k).alignment = { horizontal: "center" }; });
      body(row, i % 2 === 1);
    });
    if (rows.length) s.autoFilter = { from: "A1", to: { row: rows.length + 1, column: 7 } };
    const sl = Math.max(2, s.rowCount);
    const st = s.addRow(["Total", null, null, null, { formula: `SUM(E2:E${sl})`, result: report.ms / Core.DAY }, null, { formula: `SUM(G2:G${sl})`, result: report.cents / 100 }]);
    st.getCell(5).numFmt = HOURS; st.getCell(7).numFmt = MONEY; st.getCell(5).alignment = { horizontal: "center" };
    totals(st);

    // 3. Por dia
    const d = wb.addWorksheet("Por dia", { views: [{ state: "frozen", ySplit: 1 }] });
    d.columns = [{ header: "Data", width: 12 }, { header: "Dia", width: 9 }, { header: "Sessões", width: 10 }, { header: "Horas", width: 10 }, { header: "Valor", width: 16 }];
    header(d.getRow(1));
    report.days.forEach((x, i) => {
      const row = d.addRow([asExcelDay(x.start), Core.WEEKDAYS_SHORT[new Date(x.start).getDay()], x.sessions.length, x.ms / Core.DAY, x.cents / 100]);
      row.getCell(1).numFmt = DATE; row.getCell(4).numFmt = HOURS; row.getCell(5).numFmt = MONEY;
      [1, 2, 3, 4].forEach(k => { row.getCell(k).alignment = { horizontal: "center" }; });
      body(row, i % 2 === 1);
    });
    const dl = Math.max(2, d.rowCount);
    const dt = d.addRow(["Total", null, { formula: `SUM(C2:C${dl})`, result: report.sessions.length }, { formula: `SUM(D2:D${dl})`, result: report.ms / Core.DAY }, { formula: `SUM(E2:E${dl})`, result: report.cents / 100 }]);
    dt.getCell(3).alignment = { horizontal: "center" }; dt.getCell(4).numFmt = HOURS; dt.getCell(5).numFmt = MONEY; dt.getCell(4).alignment = { horizontal: "center" };
    totals(dt);

    return wb;
  }

  function fileName(report, filterName) {
    const slug = (filterName || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return "Ponto-e-Ganhos-" + report.y + "-" + String(report.m + 1).padStart(2, "0") + (slug ? "-" + slug : "") + ".xlsx";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { buildWorkbook, fileName };
  else { root.buildWorkbook = buildWorkbook; root.workbookFileName = fileName; }
})(typeof window !== "undefined" ? window : globalThis);
