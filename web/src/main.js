const DATA_URL = "./public/data/dashboard_data.json";
const GEOJSON_URL = "./public/data/ohio_counties.geojson";

const state = {
  data: null,
  geojson: null,
  selectedOutcome: "chr_adult_obesity",
  selectedCounty: null,
  mapMode: "observed",
  search: "",
  priorityFilter: "all",
  topFilter: "all",
  sortKey: "observed_rank",
  sortDirection: "asc",
};

const priorityColors = {
  "Critical priority": "#b94a48",
  "High risk": "#c9862a",
  "Moderate risk": "#2f5f9b",
  "Low risk": "#4b8b62",
  Unknown: "#98a3a0",
};

const groupLabels = {
  sdi: "SDI/SDoH",
  environment: "Environment",
  climate: "Climate",
  air: "Air quality",
  greenery: "Greenery",
  landcover: "Landcover",
  image: "Satellite image",
};

const els = {
  outcomeSelect: document.querySelector("#outcomeSelect"),
  kpiGrid: document.querySelector("#kpiGrid"),
  mapSubtitle: document.querySelector("#mapSubtitle"),
  ohioMap: document.querySelector("#ohioMap"),
  mapDetail: document.querySelector("#mapDetail"),
  mapLegend: document.querySelector("#mapLegend"),
  importanceChart: document.querySelector("#importanceChart"),
  rankingSubtitle: document.querySelector("#rankingSubtitle"),
  countySearch: document.querySelector("#countySearch"),
  priorityFilter: document.querySelector("#priorityFilter"),
  topFilter: document.querySelector("#topFilter"),
  rankingBody: document.querySelector("#rankingBody"),
  downloadCsv: document.querySelector("#downloadCsv"),
  countyDetailTitle: document.querySelector("#countyDetailTitle"),
  countyDetailSubtitle: document.querySelector("#countyDetailSubtitle"),
  countyDetail: document.querySelector("#countyDetail"),
};

async function init() {
  const [data, geojson] = await Promise.all([
    fetch(DATA_URL).then((res) => res.json()),
    fetch(GEOJSON_URL).then((res) => res.json()),
  ]);
  state.data = data;
  state.geojson = geojson;
  state.selectedCounty = data.by_target[state.selectedOutcome][0].county_fips;

  hydrateControls();
  render();
}

function hydrateControls() {
  for (const outcome of state.data.outcomes) {
    const option = document.createElement("option");
    option.value = outcome.id;
    option.textContent = outcome.label;
    els.outcomeSelect.appendChild(option);
  }
  els.outcomeSelect.value = state.selectedOutcome;

  els.outcomeSelect.addEventListener("change", (event) => {
    state.selectedOutcome = event.target.value;
    state.selectedCounty = getRows()[0].county_fips;
    state.sortKey = "observed_rank";
    state.sortDirection = "asc";
    render();
  });

  document.querySelectorAll("[data-map-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.mapMode = button.dataset.mapMode;
      document
        .querySelectorAll("[data-map-mode]")
        .forEach((item) => item.classList.toggle("active", item === button));
      renderMap();
      renderMapDetail();
    });
  });

  els.countySearch.addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLowerCase();
    renderTable();
  });
  els.priorityFilter.addEventListener("change", (event) => {
    state.priorityFilter = event.target.value;
    renderTable();
  });
  els.topFilter.addEventListener("change", (event) => {
    state.topFilter = event.target.value;
    renderTable();
  });
  document.querySelectorAll("[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      if (state.sortKey === key) {
        state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = key;
        state.sortDirection = key === "county" ? "asc" : "desc";
      }
      renderTable();
    });
  });
  els.downloadCsv.addEventListener("click", downloadFilteredCsv);
}

function render() {
  renderKpis();
  renderMap();
  renderMapDetail();
  renderImportance();
  renderTable();
  renderCountyDetail();
}

function getOutcome() {
  return state.data.outcomes.find((item) => item.id === state.selectedOutcome);
}

function getRows() {
  return state.data.by_target[state.selectedOutcome];
}

function getSelectedRow() {
  return getRows().find((row) => row.county_fips === state.selectedCounty) || getRows()[0];
}

function formatValue(value, outcome = getOutcome()) {
  if (value === null || value === undefined || Number.isNaN(value)) return "NA";
  if (outcome.unit === "percent") return `${(value * 100).toFixed(1)}%`;
  if (outcome.unit === "years") return `${value.toFixed(1)} yrs`;
  return value.toFixed(1);
}

function formatMetric(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(value)) return "NA";
  return Number(value).toFixed(digits);
}

function pct(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "NA";
  return `${Math.round(value * 100)}%`;
}

function modelSettingLabel(value) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function renderKpis() {
  const outcome = getOutcome();
  const metrics = outcome.metrics;
  els.kpiGrid.innerHTML = [
    kpi("Counties", "88", "Ohio counties in the dashboard"),
    kpi("Health outcomes", "6", "County Health Rankings targets"),
    kpi("Highest priority county", outcome.top_county.county, `Rank #${outcome.top_county.rank} · ${formatValue(outcome.top_county.value, outcome)}`),
    kpi("Top 10% counties", String(outcome.top_10_count), "Critical priority group"),
    kpi("Best model", metrics.model, modelSettingLabel(metrics.setting)),
    kpi("Holdout metrics", `RMSE ${formatMetric(metrics.rmse)}`, `R2 ${formatMetric(metrics.r2)} · Pearson ${formatMetric(metrics.pearson)} · Spearman ${formatMetric(metrics.spearman)}`),
  ].join("");
}

function kpi(label, value, detail) {
  return `<article class="kpi"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></article>`;
}

function renderMap() {
  const outcome = getOutcome();
  const rowByCounty = Object.fromEntries(getRows().map((row) => [row.county_fips, row]));
  const projection = createProjection(state.geojson, 690, 590, 15);

  els.mapSubtitle.textContent =
    state.mapMode === "observed"
      ? `${outcome.label}: observed health burden percentile`
      : state.mapMode === "predicted"
        ? `${outcome.label}: final-fit predicted risk percentile`
        : `${outcome.label}: predicted minus observed value`;

  els.ohioMap.innerHTML = "";
  for (const feature of state.geojson.features) {
    const fips = feature.properties.GEOID;
    const row = rowByCounty[fips];
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", featureToPath(feature, projection));
    path.setAttribute("fill", mapFill(row));
    path.setAttribute("class", `county-path${state.selectedCounty === fips ? " selected" : ""}`);
    path.dataset.fips = fips;
    path.setAttribute("tabindex", "0");
    path.setAttribute("role", "button");
    path.setAttribute("aria-label", `${feature.properties.NAME} county`);
    path.addEventListener("mouseenter", () => {
      state.selectedCounty = fips;
      renderMapDetail();
      markSelection();
    });
    path.addEventListener("click", () => {
      state.selectedCounty = fips;
      renderMapDetail();
      renderCountyDetail();
      renderTable();
      markSelection();
    });
    path.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        state.selectedCounty = fips;
        render();
      }
    });
    els.ohioMap.appendChild(path);
  }
  renderLegend();
}

function createProjection(geojson, width, height, padding) {
  const coords = [];
  for (const feature of geojson.features) {
    walkCoordinates(feature.geometry.coordinates, feature.geometry.type, (lon, lat) => coords.push([lon, lat]));
  }
  const lons = coords.map((item) => item[0]);
  const lats = coords.map((item) => item[1]);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const scale = Math.min((width - padding * 2) / (maxLon - minLon), (height - padding * 2) / (maxLat - minLat));
  const mapWidth = (maxLon - minLon) * scale;
  const mapHeight = (maxLat - minLat) * scale;
  const offsetX = (width - mapWidth) / 2;
  const offsetY = (height - mapHeight) / 2;
  return ([lon, lat]) => [offsetX + (lon - minLon) * scale, offsetY + (maxLat - lat) * scale];
}

function walkCoordinates(coordinates, type, callback) {
  if (type === "Polygon") {
    for (const ring of coordinates) {
      for (const point of ring) callback(point[0], point[1]);
    }
  } else if (type === "MultiPolygon") {
    for (const polygon of coordinates) {
      for (const ring of polygon) {
        for (const point of ring) callback(point[0], point[1]);
      }
    }
  }
}

function featureToPath(feature, projection) {
  const polygonToPath = (polygon) =>
    polygon
      .map((ring) =>
        ring
          .map((point, index) => {
            const [x, y] = projection(point);
            return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
          })
          .join(" ") + " Z",
      )
      .join(" ");

  if (feature.geometry.type === "Polygon") return polygonToPath(feature.geometry.coordinates);
  return feature.geometry.coordinates.map(polygonToPath).join(" ");
}

function mapFill(row) {
  if (!row) return priorityColors.Unknown;
  if (state.mapMode === "observed") return priorityColors[row.observed_priority] || priorityColors.Unknown;
  if (state.mapMode === "predicted") return priorityColors[row.predicted_priority] || priorityColors.Unknown;
  const error = row.prediction_error || 0;
  const abs = Math.abs(error);
  if (abs < errorScale().low) return "#d7e7db";
  if (error > 0) return abs >= errorScale().high ? "#7c3d88" : "#a777b5";
  return abs >= errorScale().high ? "#1f6d8f" : "#79aeca";
}

function errorScale() {
  const errors = getRows().map((row) => Math.abs(row.prediction_error || 0)).sort((a, b) => a - b);
  return {
    low: errors[Math.floor(errors.length * 0.33)] || 0,
    high: errors[Math.floor(errors.length * 0.75)] || 0,
  };
}

function renderLegend() {
  if (state.mapMode === "error") {
    els.mapLegend.innerHTML = [
      legendItem("#1f6d8f", "Observed higher than predicted"),
      legendItem("#d7e7db", "Low absolute error"),
      legendItem("#7c3d88", "Predicted higher than observed"),
    ].join("");
    return;
  }
  els.mapLegend.innerHTML = [
    legendItem(priorityColors["Low risk"], "Low risk"),
    legendItem(priorityColors["Moderate risk"], "Moderate risk"),
    legendItem(priorityColors["High risk"], "High risk"),
    legendItem(priorityColors["Critical priority"], "Critical priority"),
  ].join("");
}

function legendItem(color, label) {
  return `<span class="legend-item"><span class="legend-swatch" style="background:${color}"></span>${escapeHtml(label)}</span>`;
}

function markSelection() {
  els.ohioMap.querySelectorAll(".county-path").forEach((path) => {
    path.classList.toggle("selected", path.dataset.fips === state.selectedCounty);
  });
}

function renderMapDetail() {
  const outcome = getOutcome();
  const row = getSelectedRow();
  els.mapDetail.innerHTML = `
    <h3>${escapeHtml(row.county)} County</h3>
    <div class="detail-list">
      ${detailRow("Observed value", formatValue(row.observed_value, outcome))}
      ${detailRow("Predicted value", formatValue(row.predicted_value, outcome))}
      ${detailRow("Prediction error", formatValue(row.prediction_error, outcome))}
      ${detailRow("Observed rank", `#${row.observed_rank}`)}
      ${detailRow("Predicted rank", `#${row.predicted_rank}`)}
      ${detailRow("Risk percentile", pct(state.mapMode === "predicted" ? row.predicted_percentile : row.observed_percentile))}
      ${detailRow("Priority", priorityPill(state.mapMode === "predicted" ? row.predicted_priority : row.observed_priority))}
    </div>
  `;
}

function detailRow(label, value) {
  return `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${value}</strong></div>`;
}

function priorityPill(priority) {
  const cls = priority.toLowerCase().split(" ")[0];
  return `<span class="priority-pill priority-${cls}">${escapeHtml(priority)}</span>`;
}

function renderImportance() {
  const outcome = getOutcome();
  const rows = outcome.importance.slice(0, 7);
  const max = Math.max(...rows.map((row) => row.delta_rmse_mean || 0), 0.000001);
  els.importanceChart.innerHTML = rows
    .map((row) => {
      const width = Math.max(3, ((row.delta_rmse_mean || 0) / max) * 100);
      const label = groupLabels[row.group] || row.group;
      return `
        <div class="importance-row">
          <span>${escapeHtml(label)}</span>
          <span class="bar-track"><span class="bar-fill" style="width:${width}%"></span></span>
          <strong>${formatMetric(row.delta_rmse_mean, 4)}</strong>
        </div>
      `;
    })
    .join("");
}

function filteredRows() {
  let rows = [...getRows()];
  if (state.search) {
    rows = rows.filter((row) => row.county.toLowerCase().includes(state.search));
  }
  if (state.priorityFilter !== "all") {
    rows = rows.filter((row) => row.observed_priority === state.priorityFilter);
  }
  if (state.topFilter === "top10") {
    rows = rows.filter((row) => row.top_10pct);
  } else if (state.topFilter === "top20") {
    rows = rows.filter((row) => row.top_20pct);
  }

  rows.sort((a, b) => compareRows(a, b, state.sortKey));
  if (state.sortDirection === "desc") rows.reverse();
  return rows;
}

function compareRows(a, b, key) {
  if (key === "county" || key === "observed_priority") {
    return String(a[key]).localeCompare(String(b[key]));
  }
  return (a[key] ?? 0) - (b[key] ?? 0);
}

function renderTable() {
  const outcome = getOutcome();
  const rows = filteredRows();
  els.rankingSubtitle.textContent = `${rows.length} counties shown for ${outcome.label}`;
  els.rankingBody.innerHTML = rows
    .map(
      (row) => `
        <tr data-fips="${row.county_fips}" class="${row.county_fips === state.selectedCounty ? "selected-row" : ""}">
          <td>#${row.observed_rank}</td>
          <td>${escapeHtml(row.county)}</td>
          <td>${formatValue(row.observed_value, outcome)}</td>
          <td>${formatValue(row.predicted_value, outcome)}</td>
          <td>${pct(row.observed_percentile)}</td>
          <td>${priorityPill(row.observed_priority)}</td>
        </tr>
      `,
    )
    .join("");
  els.rankingBody.querySelectorAll("tr").forEach((rowEl) => {
    rowEl.addEventListener("click", () => {
      state.selectedCounty = rowEl.dataset.fips;
      renderMap();
      renderMapDetail();
      renderCountyDetail();
      renderTable();
    });
  });
}

function renderCountyDetail() {
  const row = getSelectedRow();
  const outcome = getOutcome();
  const profile = state.data.counties[row.county_fips];
  els.countyDetailTitle.textContent = `${row.county} County`;
  els.countyDetailSubtitle.textContent = `${outcome.label}: #${row.observed_rank} observed risk rank`;

  const averageDelta = row.observed_value - outcome.ohio_average_observed;
  const profileRows = state.data.outcomes.map((item) => {
    const itemRow = profile.outcomes[item.id];
    return {
      label: item.label,
      rank: itemRow.observed_rank,
      percentile: itemRow.observed_percentile,
      priority: itemRow.observed_priority,
    };
  });

  els.countyDetail.className = "";
  els.countyDetail.innerHTML = `
    <div class="county-detail-grid">
      <article class="detail-card">
        <h3>Selected outcome</h3>
        <div class="detail-list">
          ${detailRow("Observed", formatValue(row.observed_value, outcome))}
          ${detailRow("Predicted", formatValue(row.predicted_value, outcome))}
          ${detailRow("Ohio average", formatValue(outcome.ohio_average_observed, outcome))}
          ${detailRow("Difference vs Ohio", formatValue(averageDelta, outcome))}
          ${detailRow("Observed rank", `#${row.observed_rank}`)}
          ${detailRow("Predicted rank", `#${row.predicted_rank}`)}
          ${detailRow("Priority", priorityPill(row.observed_priority))}
        </div>
        <p class="warn">The results represent predictive associations at the county level and should not be interpreted as causal relationships or individual health risk.</p>
      </article>
      <article class="detail-card">
        <h3>Risk rank across outcomes</h3>
        <div class="mini-bars">
          ${profileRows
            .map(
              (item) => `
              <div class="mini-bar-row">
                <span>${escapeHtml(item.label)}</span>
                <span class="mini-bar-track"><span class="mini-bar-fill" style="width:${Math.max(3, item.percentile * 100)}%"></span></span>
                <strong>#${item.rank}</strong>
              </div>
            `,
            )
            .join("")}
        </div>
      </article>
    </div>
  `;
}

function downloadFilteredCsv() {
  const outcome = getOutcome();
  const headers = ["rank", "county", "observed_risk", "predicted_risk", "risk_percentile", "priority"];
  const lines = [headers.join(",")];
  for (const row of filteredRows()) {
    lines.push(
      [
        row.observed_rank,
        csvCell(row.county),
        row.observed_value,
        row.predicted_value,
        row.observed_percentile,
        csvCell(row.observed_priority),
      ].join(","),
    );
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${outcome.id}_filtered_ranking.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

init().catch((error) => {
  document.body.innerHTML = `<main class="dashboard-shell"><section class="notice">Unable to load dashboard data: ${escapeHtml(error.message)}</section></main>`;
  console.error(error);
});
