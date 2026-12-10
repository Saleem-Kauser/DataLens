// visualizer.js
// Pure logic: turns a dataset + profile into chart-ready data objects.
// No "document", no Chart.js imports.

import { isMissingValue, dateToTimestamp } from "./stats.js";

const MAX_CATEGORIES = 12;
const HISTOGRAM_BINS = 8;

// ---------- Helpers ----------

function getColumnIndex(dataset, columnName) {
    return dataset.headers.indexOf(columnName);
}

function getColumnMeta(profile, columnName) {
    return profile.columns.find(col => col.name === columnName) ?? null;
}

function roundValue(num) {
    return Number(num.toFixed(2));
}

// ---------- 1. Histogram for a single numeric column ----------

export function buildHistogram(dataset, columnMeta) {

    const colIndex = getColumnIndex(dataset, columnMeta.name);
    if (colIndex === -1) return null;

    const values = [];
    for (const row of dataset.rows) {
        const raw = row[colIndex];
        if (isMissingValue(raw)) continue;
        const num = Number(raw);
        if (Number.isFinite(num)) values.push(num);
    }

    if (values.length === 0) return null;

    const min = columnMeta.minimum;
    const max = columnMeta.maximum;

    // Edge case: every number in the column is identical
    if (min === max) {
        return {
            labels: [String(min)],
            values: [values.length]
        };
    }

    const binCount = Math.min(HISTOGRAM_BINS, Math.max(3, Math.ceil(Math.sqrt(values.length))));
    const step = (max - min) / binCount;

    const counts = new Array(binCount).fill(0);
    const labels = [];

    for (let i = 0; i < binCount; i++) {
        const start = min + i * step;
        const end = start + step;
        labels.push(`${roundValue(start)} – ${roundValue(end)}`);
    }

    for (const val of values) {
        let index = Math.floor((val - min) / step);
        if (index >= binCount) index = binCount - 1; // include max value in last bin
        counts[index]++;
    }

    return { labels, values: counts };
}

// ---------- 2. Grouped aggregation (Count, Sum, Average) ----------

export function buildAggregatedSeries(dataset, profile, { xCol, yCol = null, agg = "count", sortByDate = false }) {

    const xIndex = getColumnIndex(dataset, xCol);
    const yIndex = yCol ? getColumnIndex(dataset, yCol) : -1;

    if (xIndex === -1) return null;
    if ((agg === "sum" || agg === "avg") && yIndex === -1) return null;

    // Map<categoryLabel, { count, sum }>
    const groups = new Map();

    for (const row of dataset.rows) {
        const rawX = row[xIndex];
        if (isMissingValue(rawX)) continue;

        const key = String(rawX).trim();

        if (agg === "count") {
            const entry = groups.get(key) ?? { count: 0, sum: 0 };
            entry.count++;
            groups.set(key, entry);
        } else {
            const rawY = row[yIndex];
            if (isMissingValue(rawY)) continue;
            const numY = Number(rawY);
            if (!Number.isFinite(numY)) continue;

            const entry = groups.get(key) ?? { count: 0, sum: 0 };
            entry.count++;
            entry.sum += numY;
            groups.set(key, entry);
        }
    }

    if (groups.size === 0) return null;

    let entries = [...groups.entries()].map(([label, stats]) => ({
        label,
        value: agg === "count"
            ? stats.count
            : agg === "sum"
                ? roundValue(stats.sum)
                : roundValue(stats.sum / stats.count)
    }));

    const xMeta = getColumnMeta(profile, xCol);
    const isDateAxis = sortByDate || xMeta?.headerType === "date";

    if (isDateAxis) {
        entries.sort((a, b) => dateToTimestamp(a.label) - dateToTimestamp(b.label));
    } else {
        // Highest values first, then trim long tails into "Other"
        entries.sort((a, b) => b.value - a.value);

        if (entries.length > MAX_CATEGORIES) {
            const top = entries.slice(0, MAX_CATEGORIES - 1);
            const rest = entries.slice(MAX_CATEGORIES - 1);
            const otherTotal = rest.reduce((acc, item) => acc + item.value, 0);

            top.push({
                label: "Other",
                value: agg === "avg" ? roundValue(otherTotal / rest.length) : roundValue(otherTotal)
            });
            entries = top;
        }
    }

    return {
        labels: entries.map(e => e.label),
        values: entries.map(e => e.value)
    };
}

// ---------- 3. Scatter plot raw (x, y) pairs ----------

export function buildScatterPoints(dataset, xCol, yCol) {

    const xIndex = getColumnIndex(dataset, xCol);
    const yIndex = getColumnIndex(dataset, yCol);

    if (xIndex === -1 || yIndex === -1) return null;

    const points = [];

    for (const row of dataset.rows) {
        const rawX = row[xIndex];
        const rawY = row[yIndex];

        if (isMissingValue(rawX) || isMissingValue(rawY)) continue;

        const x = Number(rawX);
        const y = Number(rawY);

        if (Number.isFinite(x) && Number.isFinite(y)) {
            points.push({ x, y });
        }
    }

    return points.length > 0 ? points : null;
}

// ---------- 4. Master builder from a chart config ----------

export function buildChartData(dataset, profile, config) {

    if (config.kind === "histogram") {
        const meta = getColumnMeta(profile, config.xCol);
        if (!meta || meta.headerType !== "number") return null;

        const hist = buildHistogram(dataset, meta);
        if (!hist) return null;

        return {
            type: "bar",
            title: config.title || `Distribution of ${config.xCol}`,
            subtitle: `Histogram · ${hist.labels.length} intervals`,
            datasetLabel: "Row count",
            labels: hist.labels,
            values: hist.values
        };
    }

    if (config.type === "scatter") {
        const points = buildScatterPoints(dataset, config.xCol, config.yCol);
        if (!points) return null;

        return {
            type: "scatter",
            title: config.title || `${config.yCol} vs ${config.xCol}`,
            subtitle: `Scatter plot · ${points.length} records`,
            datasetLabel: `${config.xCol} vs ${config.yCol}`,
            points
        };
    }

    const series = buildAggregatedSeries(dataset, profile, {
        xCol: config.xCol,
        yCol: config.yCol,
        agg: config.agg
    });

    if (!series) return null;

    const measureText = config.agg === "count"
        ? "Row count"
        : `${config.agg === "sum" ? "Total" : "Average"} ${config.yCol}`;

    return {
        type: config.type,
        title: config.title || `${measureText} by ${config.xCol}`,
        subtitle: `${config.type.charAt(0).toUpperCase() + config.type.slice(1)} chart · ${measureText}`,
        datasetLabel: measureText,
        labels: series.labels,
        values: series.values
    };
}

// ---------- 5. Auto-suggest starter charts from profile ----------

export function suggestCharts(profile) {

    const configs = [];

    const textCols = profile.columns.filter(
        c => (c.headerType === "text" || c.headerType === "boolean") && c.uniqueValues >= 2 && c.uniqueValues <= 50
    );
    const numCols = profile.columns.filter(c => c.headerType === "number");
    const dateCols = profile.columns.filter(c => c.headerType === "date");

    // 1. Trend over time if both date and number columns exist
    if (dateCols.length > 0 && numCols.length > 0) {
        configs.push({
            id: crypto.randomUUID(),
            type: "line",
            xCol: dateCols[0].name,
            yCol: numCols[0].name,
            agg: "sum"
        });
    }

    // 2. Category breakdown for the first categorical column
    if (textCols.length > 0) {
        configs.push({
            id: crypto.randomUUID(),
            type: textCols[0].uniqueValues <= 6 ? "doughnut" : "bar",
            xCol: textCols[0].name,
            yCol: null,
            agg: "count"
        });
    }

    // 3. Distribution histogram for the first numeric column
    if (numCols.length > 0) {
        configs.push({
            id: crypto.randomUUID(),
            kind: "histogram",
            type: "bar",
            xCol: numCols[0].name
        });
    }

    // 4. Category vs Numeric comparison (or second numeric histogram)
    if (textCols.length > 0 && numCols.length > 0) {
        configs.push({
            id: crypto.randomUUID(),
            type: "bar",
            xCol: textCols[0].name,
            yCol: numCols[0].name,
            agg: "avg"
        });
    } else if (numCols.length > 1) {
        configs.push({
            id: crypto.randomUUID(),
            kind: "histogram",
            type: "bar",
            xCol: numCols[1].name
        });
    }

    return configs;
}