// ui/visualization.js
// Draws the Visualizations view: status bar, custom chart builder, and Chart.js cards.

import {
    vizEmpty, vizContent, vizStatus,
    vizChartType, vizXAxis, vizAgg, vizYAxisField, vizYAxis,
    addChartBtn, resetChartsBtn, exportChartsPdfBtn, vizGrid
} from "../dom.js";

import { getCleaningHistory } from "../state.js";
import { replaySteps, toDataset } from "../cleaning.js";
import { profileDataset } from "../profiler.js";
import { buildChartData, suggestCharts } from "../visualizer.js";
import { createEl, plural } from "./helpers.js";
import { downloadChartsPDF } from "./download.js";  

const CHARTJS_URL = "https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js";

// Matches your style.css design tokens
const PALETTE = [
    "#2563eb", "#059669", "#d97706", "#7c3aed",
    "#0d9488", "#dc2626", "#0284c7", "#65a30d",
    "#db2777", "#ea580c", "#4f46e5", "#475569"
];

// ---------- Private state of this screen ----------

let currentDatasetId = null;
let workingDataset = null;      // original + any cleaning steps applied
let workingProfile = null;
let chartConfigs = [];          // list of chart blueprints currently shown
const chartInstances = new Map(); // config.id -> Chart.js instance

// ---------- Lazy-load Chart.js ----------

function loadScript(url) {
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Could not load ${url}`));
        document.head.appendChild(script);
    });
}

async function ensureChartLibrary() {
    if (!window.Chart) {
        await loadScript(CHARTJS_URL);
    }
}

function destroyAllCharts() {
    for (const instance of chartInstances.values()) {
        instance.destroy();
    }
    chartInstances.clear();
}

// ---------- Builder dropdown synchronization ----------

function populateBuilderDropdowns() {

    const columns = workingProfile.columns.filter(c => c.headerType !== "empty");
    const numericColumns = columns.filter(c => c.headerType === "number");

    vizXAxis.innerHTML = "";
    columns.forEach(col => {
        const opt = createEl("option", "", `${col.name} (${col.headerType})`);
        opt.value = col.name;
        vizXAxis.appendChild(opt);
    });

    vizYAxis.innerHTML = "";
    numericColumns.forEach(col => {
        const opt = createEl("option", "", col.name);
        opt.value = col.name;
        vizYAxis.appendChild(opt);
    });

    // Disable numeric-only measures if the dataset has no number columns
    const hasNumeric = numericColumns.length > 0;
    [...vizAgg.options].forEach(opt => {
        if (opt.value === "sum" || opt.value === "avg" || opt.value === "raw") {
            opt.disabled = !hasNumeric;
        }
    });

    if (!hasNumeric) {
        vizAgg.value = "count";
    }

    syncBuilderControls();
}

function syncBuilderControls() {

    const isScatter = vizChartType.value === "scatter";

    if (isScatter) {
        vizAgg.value = "raw";
        vizAgg.disabled = true;
    } else {
        vizAgg.disabled = false;
        if (vizAgg.value === "raw") {
            vizAgg.value = "count";
        }
    }

    const needsY = vizAgg.value !== "count";
    vizYAxisField.hidden = !needsY;
    addChartBtn.disabled = workingProfile.columns.length === 0 || (needsY && vizYAxis.options.length === 0);
}

// ---------- Drawing ----------

function drawStatus(datasetName, changeCount) {

    vizStatus.innerHTML = "";

    const sourceLabel = changeCount > 0
        ? `Cleaned copy (${plural(changeCount, "change")})`
        : "Original data";

    vizStatus.append(
        createEl("strong", "status-name", `Visualizing: ${datasetName}`),
        createEl("span", "status-pill", `${plural(workingDataset.rows.length, "row")} × ${plural(workingDataset.columns?.length ?? workingDataset.headers.length, "column")}`),
        createEl("span", "status-pill", sourceLabel)
    );
}

function createChartInstance(canvas, chartData) {

    const isCircular = chartData.type === "doughnut" || chartData.type === "pie";
    const isScatter = chartData.type === "scatter";

    // White background plugin so exported PNGs/PDFs never have transparent black backgrounds
    const whiteBgPlugin = {
        id: "customCanvasBackgroundColor",
        beforeDraw(chart) {
            const { ctx, width, height } = chart;
            ctx.save();
            ctx.globalCompositeOperation = "destination-over";
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
        }
    };

    const datasetConfig = isScatter
        ? {
            label: chartData.datasetLabel,
            data: chartData.points,
            backgroundColor: "#2563eb",
            pointRadius: 5
        }
        : {
            label: chartData.datasetLabel,
            data: chartData.values,
            backgroundColor: isCircular ? PALETTE : "rgba(37, 99, 235, 0.85)",
            borderColor: isCircular ? "#ffffff" : "#1d4ed8",
            borderWidth: isCircular ? 2 : 1.5,
            borderRadius: chartData.type === "bar" ? 6 : 0,
            tension: 0.25,
            fill: chartData.type === "line" ? "rgba(37, 99, 235, 0.08)" : false
        };

    return new window.Chart(canvas, {
        type: chartData.type,
        data: {
            labels: isScatter ? undefined : chartData.labels,
            datasets: [datasetConfig]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false, // ensures instant crisp rendering for PDF capture
            plugins: {
                legend: {
                    display: isCircular,
                    position: "right"
                }
            },
            scales: isCircular ? {} : {
                x: {
                    grid: { display: false },
                    ticks: { maxRotation: 35, autoSkip: true }
                },
                y: {
                    beginAtZero: !isScatter,
                    grid: { color: "#e2e8f0" }
                }
            }
        },
        plugins: [whiteBgPlugin]
    });
}

function drawCharts() {

    destroyAllCharts();
    vizGrid.innerHTML = "";

    let renderedCount = 0;

    chartConfigs.forEach(config => {

        const chartData = buildChartData(workingDataset, workingProfile, config);
        if (!chartData) return;

        renderedCount++;

        const card = createEl("div", "card viz-card");

        const header = createEl("div", "viz-card-header");
        const titleWrap = document.createElement("div");
        titleWrap.append(
            createEl("h3", "", chartData.title),
            createEl("p", "viz-card-subtitle", chartData.subtitle)
        );

        const removeBtn = createEl("button", "btn", "Remove");
        removeBtn.type = "button";
        removeBtn.addEventListener("click", () => {
            chartConfigs = chartConfigs.filter(c => c.id !== config.id);
            drawCharts();
        });

        header.append(titleWrap, removeBtn);

        const canvasWrap = createEl("div", "viz-canvas-wrap");
        const canvas = document.createElement("canvas");
        canvas.dataset.chartTitle = chartData.title;
        canvas.dataset.chartSubtitle = chartData.subtitle;
        canvasWrap.appendChild(canvas);

        card.append(header, canvasWrap);
        vizGrid.appendChild(card);

        const instance = createChartInstance(canvas, chartData);
        chartInstances.set(config.id, instance);
    });

    if (renderedCount === 0) {
        vizGrid.appendChild(
            createEl("p", "empty-state", "No charts to display. Use the builder above to add a chart.")
        );
    }

    exportChartsPdfBtn.disabled = renderedCount === 0;
}

// ---------- Public functions ----------

export async function renderVisualization(dataset) {

    if (!vizContent) return;

    const history = getCleaningHistory(dataset.id);
    workingDataset = toDataset(replaySteps(dataset, history.steps));
    workingProfile = profileDataset(workingDataset);

    // Regenerate starter charts when switching to a different dataset
    if (currentDatasetId !== dataset.id) {
        currentDatasetId = dataset.id;
        chartConfigs = suggestCharts(workingProfile);
    }

    vizEmpty.hidden = true;
    vizContent.hidden = false;
    resetChartsBtn.disabled = false;

    drawStatus(dataset.name, history.steps.length);
    populateBuilderDropdowns();

    try {
        await ensureChartLibrary();
        drawCharts();
    } catch (error) {
        console.error(error);
        vizGrid.innerHTML =
            "<p class=\"empty-state\">Could not load Chart.js. Check your internet connection and reload.</p>";
    }
}

export function clearVisualizationView() {

    if (!vizContent) return;

    destroyAllCharts();
    currentDatasetId = null;
    workingDataset = null;
    workingProfile = null;
    chartConfigs = [];

    vizGrid.innerHTML = "";
    vizContent.hidden = true;
    vizEmpty.hidden = false;
    resetChartsBtn.disabled = true;
    exportChartsPdfBtn.disabled = true;
}

async function exportChartsPdf() {

    const canvases = [...vizGrid.querySelectorAll("canvas")];
    if (canvases.length === 0) return;

    const originalText = exportChartsPdfBtn.textContent;
    exportChartsPdfBtn.disabled = true;
    exportChartsPdfBtn.textContent = "Preparing…";

    try {
        const history = getCleaningHistory(currentDatasetId);
        await downloadChartsPDF(canvases, {
            name: vizStatus.querySelector(".status-name")?.textContent.replace(/^Visualizing:\s*/, "") || "dataset",
            rowCount: workingDataset.rows.length,
            columnCount: workingDataset.headers.length,
            changes: history.steps.length
        });
    } catch (error) {
        console.error(error);
        alert("Could not create the PDF. Check your internet connection and try again.");
    } finally {
        exportChartsPdfBtn.textContent = originalText;
        exportChartsPdfBtn.disabled = false;
    }
}

export function initVisualization() {

    if (!vizContent) return;

    vizChartType.addEventListener("change", syncBuilderControls);
    vizAgg.addEventListener("change", syncBuilderControls);
    exportChartsPdfBtn.addEventListener("click", exportChartsPdf);

    addChartBtn.addEventListener("click", () => {

        const type = vizChartType.value;
        const xCol = vizXAxis.value;
        const agg = vizAgg.value;
        const yCol = agg === "count" ? null : vizYAxis.value;

        if (!xCol) return;

        chartConfigs.push({
            id: crypto.randomUUID(),
            type,
            xCol,
            yCol,
            agg
        });

        drawCharts();
    });

    resetChartsBtn.addEventListener("click", () => {
        if (!workingProfile) return;
        chartConfigs = suggestCharts(workingProfile);
        drawCharts();
    });
}