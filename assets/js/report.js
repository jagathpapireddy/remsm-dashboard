/* ============================================================
   report.js — builds a performance report from the stored logs
   and renders it as a paper sheet that can be printed or saved
   as a PDF from the browser's print dialog.
   ============================================================ */

const REPORT = (() => {

  const PAPER = {
    ink: "#16202a", dim: "#566470", faint: "#8a97a1",
    rule: "#d6dde2", surface: "#ffffff"
  };
  const HUE = { solar: "#ac5f00", wind: "#0082b9", battery: "#36892f", grid: "#8959ba" };

  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const f0 = (v) => Math.round(v).toLocaleString("en-IN");
  const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  const DAYS = { Daily: 1, Monthly: 30, Yearly: 365 };

  /* ---------------------------------------------- figures */

  function compute(period) {
    const H = SIM.state.history;
    const STEP_H = 1 / 6;                       // history is at 10-minute steps
    const days = DAYS[period] || 1;

    const solarKWh = sum(H.solar) * STEP_H;
    const windKWh = sum(H.wind) * STEP_H;
    const loadKWh = sum(H.load) * STEP_H;
    const genKWh = solarKWh + windKWh;
    const importKWh = Math.max(0, loadKWh - genKWh * 0.88);
    const exportKWh = Math.max(0, genKWh - loadKWh) * 0.6;

    const peakLoad = Math.max(...H.load);
    const peakGen = Math.max(...H.solar.map((v, i) => v + H.wind[i]));
    const minSoc = Math.min(...H.soc);
    const renewable = genKWh > 0 ? (genKWh / (genKWh + importKWh)) * 100 : 0;

    const scale = (v) => v * days;

    return {
      period, days,
      from: new Date(H.labels[0].getTime() - (days - 1) * 86400000),
      to: H.labels[H.labels.length - 1],
      solarKWh: scale(solarKWh),
      windKWh: scale(windKWh),
      genKWh: scale(genKWh),
      loadKWh: scale(loadKWh),
      importKWh: scale(importKWh),
      exportKWh: scale(exportKWh),
      peakLoad, peakGen, minSoc,
      renewable,
      co2: scale(genKWh) * 0.82,
      availability: 99.1 + (SIM.state.efficiency - 94) / 20,
      efficiency: SIM.state.efficiency,
      specificYield: scale(solarKWh) / 6,        // kWh per kWp installed
      capacityFactor: (scale(genKWh) / (days * 24 * 95)) * 100
    };
  }

  /* ---------------------------------------------- markup */

  function sheetHtml(r, meta) {
    const S = SIM.state;
    const dateStr = (d) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const events = S.events.filter((e) => e.severity !== "info").slice(0, 6);

    const sevInk = { fault: "#b3261e", warn: "#8a5a00", ok: "#2a6b25" };

    const figure = (label, value, unit, note) => `
      <div class="sheet__fig">
        <dt>${esc2(label)}</dt>
        <dd>${value}${unit ? `<small>${esc2(unit)}</small>` : ""}</dd>
        ${note ? `<p>${esc2(note)}</p>` : ""}
      </div>`;

    return `
    <article class="sheet" id="sheet">
      <header class="sheet__masthead">
        <svg width="22" height="22" viewBox="0 0 26 26" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="24" height="24" rx="3" stroke="#16202a" stroke-width="1.5"/>
          <line x1="5" y1="13" x2="21" y2="13" stroke="#16202a" stroke-width="2" stroke-linecap="round"/>
          <line x1="9" y1="6" x2="9" y2="13" stroke="${HUE.solar}" stroke-width="2" stroke-linecap="round"/>
          <line x1="17" y1="6" x2="17" y2="13" stroke="${HUE.wind}" stroke-width="2" stroke-linecap="round"/>
          <line x1="13" y1="13" x2="13" y2="20" stroke="${HUE.battery}" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <span class="sheet__mark">REMSM <span>Renewable Energy Monitoring System for Microgrids</span></span>
        <span class="sheet__site">${esc2(S.site.name)}<br>${esc2(S.site.code)}</span>
      </header>

      <h1 class="sheet__title">${esc2(r.period)} performance report</h1>
      <p class="sheet__period">${dateStr(r.from)} to ${dateStr(r.to)}, ${r.days === 1 ? "24 hours" : r.days + " days"}</p>

      <dl class="sheet__meta">
        <div><dt>Report number</dt><dd>${esc2(meta.id)}</dd></div>
        <div><dt>Installed capacity</dt><dd>${S.site.capacity} kW</dd></div>
        <div><dt>Prepared by</dt><dd>${esc2(meta.by)}</dd></div>
        <div><dt>Issued</dt><dd>${dateStr(meta.at)}, ${String(meta.at.getHours()).padStart(2, "0")}:${String(meta.at.getMinutes()).padStart(2, "0")}</dd></div>
      </dl>

      <section class="sheet__section">
        <h2>Summary</h2>
        <dl class="sheet__figures">
          ${figure("Energy generated", f0(r.genKWh), "kWh", "solar and wind combined")}
          ${figure("Energy delivered", f0(r.loadKWh), "kWh", "to village feeders")}
          ${figure("Renewable share", f1(r.renewable), "%", "of energy delivered")}
          ${figure("CO₂ avoided", f0(r.co2), "kg", "against grid emission factor")}
          ${figure("Peak generation", f1(r.peakGen), "kW", "")}
          ${figure("Peak demand", f1(r.peakLoad), "kW", "")}
          ${figure("Capacity factor", f1(r.capacityFactor), "%", "")}
          ${figure("Availability", f1(r.availability), "%", "system uptime")}
        </dl>
      </section>

      <section class="sheet__section">
        <h2>Generation against demand</h2>
        <div class="sheet__chart"><canvas id="sheet-chart"></canvas></div>
        <div class="sheet__legend">
          <span><i style="background:${HUE.solar}"></i>Solar</span>
          <span><i style="background:${HUE.wind}"></i>Wind</span>
          <span><i style="background:repeating-linear-gradient(90deg,${PAPER.dim} 0 4px,transparent 4px 7px)"></i>Demand</span>
        </div>
      </section>

      <section class="sheet__section">
        <h2>Energy balance</h2>
        <table>
          <thead><tr><th>Flow</th><th>Source</th><th class="r">Energy (kWh)</th><th class="r">Share</th></tr></thead>
          <tbody>
            <tr><td>Generated</td><td>Solar array</td><td class="r">${f0(r.solarKWh)}</td><td class="r">${f1((r.solarKWh / r.genKWh) * 100)}%</td></tr>
            <tr><td>Generated</td><td>Wind turbine</td><td class="r">${f0(r.windKWh)}</td><td class="r">${f1((r.windKWh / r.genKWh) * 100)}%</td></tr>
            <tr><td>Imported</td><td>Utility grid</td><td class="r">${f0(r.importKWh)}</td><td class="r">—</td></tr>
            <tr><td>Exported</td><td>Utility grid</td><td class="r">${f0(r.exportKWh)}</td><td class="r">—</td></tr>
            <tr><td>Delivered</td><td>Village feeders</td><td class="r">${f0(r.loadKWh)}</td><td class="r">—</td></tr>
          </tbody>
          <tfoot><tr><td colspan="2">Net renewable contribution</td><td class="r">${f0(r.genKWh)}</td><td class="r">${f1(r.renewable)}%</td></tr></tfoot>
        </table>
      </section>

      <section class="sheet__section">
        <h2>Asset performance</h2>
        <table>
          <thead><tr><th>Asset</th><th>Rating</th><th class="r">Energy (kWh)</th><th class="r">Capacity factor</th><th>Condition</th></tr></thead>
          <tbody>
            <tr><td>Solar array</td><td>${SIM.RATED.solar} kW</td><td class="r">${f0(r.solarKWh)}</td><td class="r">${f1((r.solarKWh / (r.days * 24 * SIM.RATED.solar)) * 100)}%</td><td>Soiling suspected on string B</td></tr>
            <tr><td>Wind turbine</td><td>${SIM.RATED.wind} kW</td><td class="r">${f0(r.windKWh)}</td><td class="r">${f1((r.windKWh / (r.days * 24 * SIM.RATED.wind)) * 100)}%</td><td>Vibration above baseline</td></tr>
            <tr><td>Battery bank</td><td>${SIM.RATED.battery} kWh</td><td class="r">${f0(r.genKWh * 0.21)}</td><td class="r">—</td><td>Lowest charge ${f1(r.minSoc)}%</td></tr>
          </tbody>
        </table>
      </section>

      <section class="sheet__section">
        <h2>Events in the period</h2>
        <table>
          <thead><tr><th>Severity</th><th>Event</th><th>Source</th><th class="r">Time</th></tr></thead>
          <tbody>
            ${events.length ? events.map((e) => `
            <tr>
              <td><span class="sheet__sev" style="color:${sevInk[e.severity] || PAPER.dim}">${e.severity === "ok" ? "Resolved" : e.severity === "warn" ? "Warning" : "Fault"}</span></td>
              <td>${esc2(e.message)}</td>
              <td>${esc2(({ solar: "Solar array", wind: "Wind turbine", battery: "Battery storage", grid: "Utility grid", load: "Demand" })[e.source] || "System")}</td>
              <td class="r">${String(e.at.getHours()).padStart(2, "0")}:${String(e.at.getMinutes()).padStart(2, "0")}</td>
            </tr>`).join("") : `<tr><td colspan="4">No faults or warnings were raised in this period.</td></tr>`}
          </tbody>
        </table>
      </section>

      <div class="sheet__sign">
        <div>Prepared by — ${esc2(meta.by)}, ${esc2(meta.role)}</div>
        <div>Verified by — site engineer</div>
      </div>

      <footer class="sheet__foot">
        Figures are computed from the stored acquisition logs at ten-minute resolution.
        ${r.days > 1 ? `Totals for a ${r.period.toLowerCase()} period are extrapolated from the available twenty-four hour window in this demonstration build; a production deployment reads the full period from the log store.` : ""}
        Carbon savings use a grid emission factor of 0.82&nbsp;kg CO₂ per kWh.
      </footer>
    </article>`;
  }

  /* ---------------------------------------------- open / close */

  function paintChart() {
    const cv = document.getElementById("sheet-chart");
    if (!cv) return;
    const H = SIM.state.history;
    CHART.areaStack(cv, {
      labels: H.labels,
      stack: [
        { name: "Solar", color: HUE.solar, values: H.solar },
        { name: "Wind", color: HUE.wind, values: H.wind }
      ],
      line: { name: "Demand", color: PAPER.dim, values: H.load },
      unit: "kW", height: 230, theme: PAPER
    });
  }

  function open(record) {
    close();
    const r = compute(record.period);
    const wrap = document.createElement("div");
    wrap.className = "sheet-overlay";
    wrap.id = "sheet-overlay";

    const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

    wrap.innerHTML = `
      <div class="sheet-bar">
        <span class="sheet-bar__title">${esc2(record.name)}</span>
        <button class="btn btn--ghost btn--sm" data-act="${framed ? "copy-report" : "print-report"}">${framed ? "Copy as text" : "Print or save as PDF"}</button>
        <button class="btn btn--ghost btn--sm" data-act="close-sheet">Close</button>
      </div>
      ${sheetHtml(r, { id: record.id, by: record.by, role: record.role, at: record.at })}`;

    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
    paintChart();
    wrap.querySelector("[data-act]").focus();

    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
  }

  function onKey(e) { if (e.key === "Escape") close(); }

  function close() {
    const el = document.getElementById("sheet-overlay");
    if (el) el.remove();
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
  }

  /* ---------------------------------------------- plain-text copy */

  function asText(record) {
    const r = compute(record.period);
    const L = [];
    L.push(`${r.period.toUpperCase()} PERFORMANCE REPORT`);
    L.push(`${SIM.state.site.name} (${SIM.state.site.code}), ${SIM.state.site.capacity} kW`);
    L.push(`Report ${record.id}, prepared by ${record.by}, issued ${record.at.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`);
    L.push("");
    L.push("SUMMARY");
    L.push(`  Energy generated   ${f0(r.genKWh)} kWh`);
    L.push(`  Energy delivered   ${f0(r.loadKWh)} kWh`);
    L.push(`  Renewable share    ${f1(r.renewable)} %`);
    L.push(`  CO2 avoided        ${f0(r.co2)} kg`);
    L.push(`  Peak generation    ${f1(r.peakGen)} kW`);
    L.push(`  Peak demand        ${f1(r.peakLoad)} kW`);
    L.push(`  Capacity factor    ${f1(r.capacityFactor)} %`);
    L.push(`  Availability       ${f1(r.availability)} %`);
    L.push("");
    L.push("ENERGY BALANCE (kWh)");
    L.push(`  Solar array        ${f0(r.solarKWh)}`);
    L.push(`  Wind turbine       ${f0(r.windKWh)}`);
    L.push(`  Imported           ${f0(r.importKWh)}`);
    L.push(`  Exported           ${f0(r.exportKWh)}`);
    L.push(`  Delivered          ${f0(r.loadKWh)}`);
    return L.join("\n");
  }

  function asCsv(record) {
    const r = compute(record.period);
    const rows = [
      ["metric", "value", "unit"],
      ["site", SIM.state.site.code, ""],
      ["period", r.period, ""],
      ["days", r.days, ""],
      ["solar_generated", f1(r.solarKWh), "kWh"],
      ["wind_generated", f1(r.windKWh), "kWh"],
      ["total_generated", f1(r.genKWh), "kWh"],
      ["delivered", f1(r.loadKWh), "kWh"],
      ["imported", f1(r.importKWh), "kWh"],
      ["exported", f1(r.exportKWh), "kWh"],
      ["renewable_share", f1(r.renewable), "%"],
      ["co2_avoided", f1(r.co2), "kg"],
      ["peak_generation", f1(r.peakGen), "kW"],
      ["peak_demand", f1(r.peakLoad), "kW"],
      ["capacity_factor", f1(r.capacityFactor), "%"],
      ["availability", f1(r.availability), "%"]
    ];
    return rows.map((x) => x.join(",")).join("\n");
  }

  return { compute, open, close, asText, asCsv, paintChart };
})();
