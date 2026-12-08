// ui/preview.js
// Draws the table preview of a dataset.

import { datasetPreview } from "../dom.js";

export function renderDatasetPreview(dataset) {

    // Clear the previous preview
    datasetPreview.innerHTML = "";

    const table = document.createElement("table");

    // Table heading
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    dataset.headers.forEach(header => {

        const th = document.createElement("th");
        th.textContent = header;

        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Table body
    const tbody = document.createElement("tbody");

    dataset.rows.forEach(row => {

        const tr = document.createElement("tr");

        row.forEach(value => {

            const td = document.createElement("td");
            td.textContent = value;

            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    table.appendChild(tbody);

    datasetPreview.appendChild(table);
}