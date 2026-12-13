const CSV_PATH = "old_mgh_hostel_complaints_synthetic.csv";

// palette: base + shades
const C = {
  cream: "#F0EFE0", sky: "#83D7EA", blue: "#4688BD",
  sky200: "#B4E8F3", sky400: "#5FC3DB",
  blue300: "#6FA3CE", blue700: "#2F6A9E", blue800: "#1F4D78", blue900: "#17324D",
  ink: "#0F2236", grid: "#D3D0B4", muted: "#566B80",
};
const SEVERITY_COLORS = { High: C.ink, Medium: C.blue, Low: C.sky };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

let ALL = [];
let charts = {};
const filters = { month: "All", category: "All", severity: "All", team: "All" };

/* ---------------- load + parse ---------------- */
function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

function normalise(r) {
  const num = v => (v === "" ? null : Number(v));
  return {
    id: r.complaint_id,
    date: r.complaint_date,
    month: r.month,
    dow: r.day_of_week,
    floor: num(r.floor),
    category: r.category,
    severity: r.severity,
    channel: r.complaint_channel,
    response: num(r.response_time_hours),
    team: r.assigned_team,
    repeat: num(r.repeat_complaint) === 1,
    resolved: num(r.resolved) === 1,
    resDays: num(r.resolution_days),
    sat: num(r.student_satisfaction_1_to_5),
    students: num(r.students_in_hostel),
  };
}

async function init() {
  try {
    const res = await fetch(CSV_PATH);
    if (!res.ok) throw new Error(res.status);
    start(await res.text());
  } catch (e) {
    document.getElementById("notice").hidden = false;
    document.getElementById("range").textContent = "waiting for the CSV…";
    document.getElementById("file").addEventListener("change", async ev => {
      const f = ev.target.files[0];
      if (f) { document.getElementById("notice").hidden = true; start(await f.text()); }
    });
  }
}

function start(text) {
  ALL = parseCSV(text).map(normalise);
  const dates = ALL.map(d => d.date).sort();
  document.getElementById("range").textContent =
    `field notes: ${fmtDate(dates[0])} to ${fmtDate(dates.at(-1))}`;
  buildFilters();
  render();
}

/* ---------------- helpers ---------------- */
const uniq = (key, sortFn) => [...new Set(ALL.map(d => d[key]))].sort(sortFn);
const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const countBy = (rows, key) => rows.reduce((m, d) => ((m[d[key]] = (m[d[key]] || 0) + 1), m), {});
const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const setText = (id, v) => (document.getElementById(id).textContent = v);
const fmtDate = s => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const monthLabel = m => new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

function filtered() {
  return ALL.filter(d =>
    (filters.month === "All" || d.month === filters.month) &&
    (filters.category === "All" || d.category === filters.category) &&
    (filters.severity === "All" || d.severity === filters.severity) &&
    (filters.team === "All" || d.team === filters.team));
}

/* ---------------- filters ---------------- */
function buildFilters() {
  const defs = [
    ["f-month", "month", uniq("month"), monthLabel],
    ["f-category", "category", uniq("category"), x => x],
    ["f-severity", "severity", ["High", "Medium", "Low"], x => x],
    ["f-team", "team", uniq("team"), x => x],
  ];
  defs.forEach(([id, key, values, label]) => {
    const el = document.getElementById(id);
    el.innerHTML = `<option value="All">all</option>` + values.map(v => `<option value="${v}">${label(v)}</option>`).join("");
    el.addEventListener("change", () => { filters[key] = el.value; render(); });
  });
  document.getElementById("reset").addEventListener("click", () => {
    Object.keys(filters).forEach(k => (filters[k] = "All"));
    defs.forEach(([id]) => (document.getElementById(id).value = "All"));
    render();
  });
}

/* ---------------- big numbers + hand notes ---------------- */
function renderKPIs(rows) {
  const n = rows.length;
  const resolved = rows.filter(d => d.resolved);
  const rated = rows.filter(d => d.sat);
  const dash = "–";

  setText("k-total", n.toLocaleString());
  setText("k-resolved", n ? pct(resolved.length, n) + "%" : dash);
  setText("k-days", resolved.length ? avg(resolved.map(d => d.resDays)).toFixed(1) : dash);
  setText("k-resp", n ? avg(rows.map(d => d.response)).toFixed(1) : dash);
  setText("k-sat", rated.length ? avg(rated.map(d => d.sat)).toFixed(1) : dash);
  setText("k-repeat", n ? pct(rows.filter(d => d.repeat).length, n) + "%" : dash);

  if (!n) { ["n-total", "n-resolved", "n-days", "n-resp", "n-sat", "n-repeat"].forEach(id => setText(id, "")); return; }

  const dates = rows.map(d => d.date).sort();
  const span = Math.max(1, Math.round((new Date(dates.at(-1)) - new Date(dates[0])) / 86400000) + 1);
  const students = rows[0].students || 500;
  setText("n-total", `about ${(n / span).toFixed(1)} a day, ${(n / students * 100).toFixed(0)} per 100 students`);
  setText("n-resolved", `${n - resolved.length} still open, don't let them rot`);
  const slow = resolved.filter(d => d.resDays >= 7).length;
  setText("n-days", `${pct(slow, resolved.length)}% took a week or more`);
  const late = rows.filter(d => d.response > 12).length;
  setText("n-resp", `${pct(late, n)}% waited over 12 hours`);
  const happy = rated.filter(d => d.sat >= 4).length;
  setText("n-sat", `${pct(happy, rated.length)}% gave a 4 or a 5`);
  setText("n-repeat", "fix the cause, not just the symptom");
}

/* ---------------- charts ---------------- */
Chart.defaults.font.family = "'Caveat', cursive";
Chart.defaults.font.size = 16;
Chart.defaults.color = C.ink;
Chart.defaults.plugins.tooltip.backgroundColor = C.ink;
Chart.defaults.plugins.tooltip.titleColor = C.sky200;
Chart.defaults.plugins.tooltip.bodyColor = C.cream;
Chart.defaults.plugins.tooltip.titleFont = { family: "'Caveat', cursive", size: 17 };
Chart.defaults.plugins.tooltip.bodyFont = { family: "'Figtree', sans-serif", size: 13 };
Chart.defaults.plugins.tooltip.cornerRadius = 0;
Chart.defaults.plugins.tooltip.padding = 9;
Chart.defaults.plugins.legend.labels.usePointStyle = true;
Chart.defaults.plugins.legend.labels.boxWidth = 9;
Chart.defaults.elements.bar.borderRadius = 2;
Chart.defaults.elements.bar.borderSkipped = false;

function draw(id, config) {
  if (charts[id]) {
    charts[id].data = config.data;
    charts[id].update();
    return;
  }
  config.options = Object.assign({ responsive: true, maintainAspectRatio: false }, config.options);
  charts[id] = new Chart(document.getElementById(id), config);
}

const dashedGrid = { color: "rgba(15,34,54,0.18)", borderDash: [4, 4] };
const scales = (horizontal = false) => ({
  [horizontal ? "x" : "y"]: { beginAtZero: true, grid: dashedGrid, border: { display: false }, ticks: { precision: 0 } },
  [horizontal ? "y" : "x"]: { grid: { display: false }, border: { color: C.ink } },
});

function renderCharts(rows) {
  // monthly: raised vs open
  const months = uniq("month").filter(m => filters.month === "All" || m === filters.month);
  draw("c-month", {
    type: "line",
    data: {
      labels: months.map(monthLabel),
      datasets: [
        { label: "raised", data: months.map(m => rows.filter(d => d.month === m).length),
          borderColor: C.blue, backgroundColor: "rgba(70,136,189,0.14)", fill: true, tension: 0.25, borderWidth: 3, pointRadius: 5, pointBackgroundColor: C.cream, pointBorderWidth: 2.5 },
        { label: "still open", data: months.map(m => rows.filter(d => d.month === m && !d.resolved).length),
          borderColor: C.sky400, backgroundColor: "rgba(131,215,234,0.3)", fill: true, tension: 0.25, borderWidth: 3, borderDash: [7, 5], pointRadius: 5, pointBackgroundColor: C.cream, pointBorderWidth: 2.5 },
      ],
    },
    options: { scales: scales(), plugins: { legend: { position: "bottom" } } },
  });

  // category (horizontal, sorted)
  const cat = Object.entries(countBy(rows, "category")).sort((a, b) => b[1] - a[1]);
  draw("c-category", {
    type: "bar",
    data: {
      labels: cat.map(e => e[0]),
      datasets: [{ data: cat.map(e => e[1]), backgroundColor: cat.map((_, i) => (i === 0 ? C.ink : C.blue)) }],
    },
    options: { indexAxis: "y", scales: scales(true), plugins: { legend: { display: false } } },
  });

  // avg resolution days by team
  const teams = uniq("team");
  const teamAvg = teams.map(t => avg(rows.filter(d => d.team === t && d.resolved).map(d => d.resDays)));
  draw("c-team", {
    type: "bar",
    data: { labels: teams, datasets: [{ data: teamAvg.map(v => +v.toFixed(2)), backgroundColor: C.sky400 }] },
    options: { indexAxis: "y", scales: scales(true), plugins: { legend: { display: false } } },
  });

  // channel
  const ch = Object.entries(countBy(rows, "channel")).sort((a, b) => b[1] - a[1]);
  draw("c-channel", {
    type: "bar",
    data: { labels: ch.map(e => e[0]), datasets: [{ data: ch.map(e => e[1]), backgroundColor: [C.ink, C.blue, C.blue300, C.sky] }] },
    options: { scales: scales(), plugins: { legend: { display: false } } },
  });

  // satisfaction distribution (mini)
  const satCounts = [1, 2, 3, 4, 5].map(s => rows.filter(d => d.sat === s).length);
  draw("c-sat", {
    type: "bar",
    data: { labels: ["1", "2", "3", "4", "5"], datasets: [{ data: satCounts, backgroundColor: [C.ink, C.blue800, C.blue, C.blue300, C.sky] }] },
    options: {
      scales: { x: { grid: { display: false }, border: { color: C.ink } }, y: { display: false, beginAtZero: true } },
      plugins: { legend: { display: false } },
    },
  });

  // day of week
  const dow = countBy(rows, "dow");
  draw("c-dow", {
    type: "bar",
    data: { labels: DAYS.map(d => d.slice(0, 3)), datasets: [{ data: DAYS.map(d => dow[d] || 0), backgroundColor: C.blue }] },
    options: { scales: scales(), plugins: { legend: { display: false } } },
  });
}

/* ---------------- severity: big percentages ---------------- */
function renderSeverity(rows) {
  const counts = countBy(rows, "severity");
  const labels = { High: "high", Medium: "medium", Low: "low" };
  document.getElementById("sev").innerHTML = ["High", "Medium", "Low"].map(k => {
    const n = counts[k] || 0, p = pct(n, rows.length);
    return `<div><b>${p}%</b><em>${labels[k]}</em><small>${n} complaints</small>
      <div class="bar"><span style="width:${p}%;background:${SEVERITY_COLORS[k]}"></span></div></div>`;
  }).join("");
}

/* ---------------- heatmap: dot matrix ---------------- */
function renderHeatmap(rows) {
  const floors = [1, 2, 3, 4, 5, 6];
  const cats = uniq("category");
  const grid = {};
  let max = 1;
  rows.forEach(d => {
    const k = d.category + "|" + d.floor;
    grid[k] = (grid[k] || 0) + 1;
    max = Math.max(max, grid[k]);
  });
  let html = `<div></div>` + floors.map(f => `<div class="hd">floor ${f}</div>`).join("");
  cats.forEach(c => {
    html += `<div class="rl">${c}</div>`;
    floors.forEach(f => {
      const n = grid[c + "|" + f] || 0;
      const t = n / max;
      const size = n ? Math.round(18 + 16 * Math.sqrt(t)) : 6;
      const bg = n === 0 ? C.grid : t > 0.66 ? C.ink : t > 0.33 ? C.blue : C.sky;
      const fg = t > 0.33 ? C.cream : C.ink;
      html += `<div class="cell-dot"><i style="width:${size}px;height:${size}px;background:${bg};color:${fg}" title="${c}, floor ${f}: ${n}">${n || ""}</i></div>`;
    });
  });
  document.getElementById("heatmap").innerHTML = html;
}

/* ---------------- insight sticky note ---------------- */
function renderInsight(rows) {
  const el = document.getElementById("insight");
  if (!rows.length) { el.textContent = "No complaints match these filters. Try starting over."; return; }
  const top = Object.entries(countBy(rows, "category")).sort((a, b) => b[1] - a[1])[0];
  const slow = uniq("team")
    .map(t => [t, avg(rows.filter(d => d.team === t && d.resolved).map(d => d.resDays))])
    .filter(e => e[1] > 0).sort((a, b) => b[1] - a[1])[0];
  const open = rows.filter(d => !d.resolved && d.severity === "High").length;
  el.innerHTML = `Top problem: <span class="hl">${top[0]}</span>, ${pct(top[1], rows.length)}% of everything.` +
    (slow ? ` Slowest team: <span class="hl">${slow[0]}</span> (${slow[1].toFixed(1)} days).` : "") +
    ` <span class="hl">${open}</span> high-severity complaints still open!`;
}

/* ---------------- table ---------------- */
function renderTable(rows) {
  const latest = ALL.map(d => d.date).sort().at(-1);
  const days = d => Math.round((new Date(latest) - new Date(d)) / 86400000);
  const open = rows.filter(d => !d.resolved && d.severity === "High").sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  document.getElementById("open-rows").innerHTML = open.length
    ? open.map(d => `<tr><td>${d.id}</td><td>${d.category}</td><td>${d.floor}</td><td>${d.team}</td><td>${fmtDate(d.date)}</td><td><span class="age">${days(d.date)}</span></td></tr>`).join("")
    : `<tr><td colspan="6" class="empty">Nothing open here. Nice.</td></tr>`;
}

/* ---------------- render ---------------- */
function render() {
  const rows = filtered();
  renderInsight(rows);
  renderKPIs(rows);
  renderCharts(rows);
  renderSeverity(rows);
  renderHeatmap(rows);
  renderTable(rows);
}

init();