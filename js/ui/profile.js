// ui/profile.js
// Draws the Data Profile view (dataset info + one card per column).

import { datasetInfo, columnProfiles } from "../dom.js";

function createStatBox(label, value, { wide = false, warning = false } = {}) {
    const box = document.createElement("div");
    box.classList.add("stat-box");
    if (wide) box.classList.add("stat-wide");
    if (warning) box.classList.add("stat-warning");

    const labelEl = document.createElement("span");
    labelEl.classList.add("stat-label");
    labelEl.textContent = label;

    const valueEl = document.createElement("span");
    valueEl.classList.add("stat-value");
    valueEl.textContent = value;

    box.append(labelEl, valueEl);
    return box;
}

function renderColumnProfiles(columns) {
    columnProfiles.innerHTML = "";

    columns.forEach((column, index) => {
        const card = document.createElement("div");
        card.classList.add("card", "column-card");

        // 1. Card header: column name + type badge
        const header = document.createElement("div");
        header.classList.add("column-card-header");

        const heading = document.createElement("h3");
        heading.textContent = column.name?.trim() || `Column ${index + 1} (Unnamed)`;

        const typeBadge = document.createElement("span");
        typeBadge.classList.add("type-badge", `type-${column.headerType}`);
        typeBadge.textContent = column.headerType;

        header.append(heading, typeBadge);

        // 2. Health row: missing + unique values
        const healthRow = document.createElement("div");
        healthRow.classList.add("column-health-row");

        const hasMissing = column.missingValues > 0;
        healthRow.append(
            createStatBox(
                "Missing",
                `${column.missingValues} (${column.missingPercentage.toFixed(1)}%)`,
                { warning: hasMissing }
            ),
            createStatBox("Unique Values", column.uniqueValues)
        );

        // 3. Type-specific statistics
        const statistics = document.createElement("div");
        statistics.classList.add("column-statistics");

        if (column.headerType === "number") {
            statistics.append(
                createStatBox("Minimum", column.minimum),
                createStatBox("Maximum", column.maximum),
                createStatBox("Average", column.average.toFixed(2)),
                createStatBox("Median", column.median),
                createStatBox("Std Dev", column.standardDeviation.toFixed(2)),
                createStatBox("IQR", column.IQR ?? "N/A"),
                createStatBox("Q1", column.Q1 ?? "N/A"),
                createStatBox("Q3", column.Q3 ?? "N/A"),
                createStatBox(
                    "Outliers",
                    column.outliers?.join(", ") || "None detected",
                    { wide: true, warning: column.outliers?.length > 0 }
                )
            );
        }

        if (column.headerType === "date") {
            statistics.append(
                createStatBox("Earliest Date", column.earliestDate ?? "N/A"),
                createStatBox("Latest Date", column.latestDate ?? "N/A"),
                createStatBox("Date Range", `${column.dateRangeDays ?? "N/A"} days`, { wide: true })
            );
        }

        if (column.headerType === "text" || column.headerType === "boolean") {
            statistics.append(
                createStatBox("Most Frequent", column.modes?.join(", ") || "N/A", { wide: true }),
                createStatBox("Least Frequent", column.lowestFrequency?.join(", ") || "N/A", { wide: true })
            );
        }

        if (column.headerType === "empty") {
            statistics.append(
                createStatBox("Status", "This column contains no valid values.", { wide: true, warning: true })
            );
        }

        card.append(header, healthRow, statistics);
        columnProfiles.appendChild(card);
    });
}

// The profile is calculated ONCE elsewhere and passed in here as a parameter.
export function renderDataProfile(dataset, profile) {

    renderColumnProfiles(profile.columns);

    datasetInfo.innerHTML = "";

    const title = document.createElement("h3");
    title.textContent = dataset.name;

    const rows = document.createElement("p");
    rows.textContent = `Total Rows: ${profile.totalRows}`;

    const columns = document.createElement("p");
    columns.textContent = `Total Columns: ${profile.totalColumns}`;

    datasetInfo.append(title, rows, columns);
}