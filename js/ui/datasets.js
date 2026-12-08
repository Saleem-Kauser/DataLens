// ui/datasets.js
// The "My Datasets" list, the active-dataset dropdown, and the "Show more" button.

import {
    datasetList,
    datasetCount,
    activeDatasetSelect,
    toggleDatasetListBtn
} from "../dom.js";

import {
    getDatasets,
    getSelectedId,
    selectDataset,
    removeDataset
} from "../state.js";

import { renderSelectedDataset } from "./workspace.js";

// Private to this file: only the list cares whether it is expanded.
let isDatasetListExpanded = false;

export function renderDatasets() {

    const datasets = getDatasets();
    const selectedDatasetId = getSelectedId();

    datasetList.innerHTML = "";

    datasets.forEach(dataset => {

        const item = document.createElement("li");
        item.classList.add("dataset-item");
        if (selectedDatasetId === dataset.id) {
            item.classList.add("selected");
        }

        const name = document.createElement("span");
        name.textContent = dataset.name;

        const metadata = document.createElement("div");
        metadata.classList.add("dataset-metadata");

        const rowCount = dataset.rows.length;
        const columnCount = dataset.headers.length;
        const fileSize = (dataset.fileSize / 1024).toFixed(2);
        const importedDate = new Date(dataset.importedAt).toLocaleDateString();

        metadata.textContent =
            `Rows: ${rowCount} | ` +
            `Columns: ${columnCount} | ` +
            `Size: ${fileSize} KB | ` +
            `Imported: ${importedDate}`;

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "Delete";
        deleteBtn.classList.add("delete-btn");

        deleteBtn.addEventListener("click", function (event) {

            event.stopPropagation();

            const confirmed = confirm(
                `Are you sure you want to delete ${dataset.name}?`
            );

            if (!confirmed) {
                return;
            }

            removeDataset(dataset.id);   // state.js also fixes the selection
            renderSelectedDataset();
            renderDatasets();
        });

        item.addEventListener("click", function () {

            // Clicking the selected dataset again un-selects it
            if (getSelectedId() === dataset.id) {
                selectDataset(null);
            } else {
                selectDataset(dataset.id);
            }

            renderSelectedDataset();
            renderDatasets();
        });

        const details = document.createElement("div");
        details.classList.add("dataset-details");

        details.appendChild(name);
        details.appendChild(metadata);

        item.appendChild(details);
        item.appendChild(deleteBtn);

        datasetList.appendChild(item);
    });

    toggleDatasetListBtn.hidden = datasets.length <= 3;

    datasetList.classList.toggle("expanded", isDatasetListExpanded);

    toggleDatasetListBtn.textContent = isDatasetListExpanded
        ? "Show less"
        : "Show more";

    datasetCount.textContent =
        `${datasets.length} ${datasets.length === 1 ? "dataset" : "datasets"}`;

    renderActiveDatasetSelect();
}

function renderActiveDatasetSelect() {

    const datasets = getDatasets();

    activeDatasetSelect.innerHTML = "";

    if (datasets.length === 0) {

        const option = document.createElement("option");

        option.value = "";
        option.textContent = "No dataset selected";

        activeDatasetSelect.appendChild(option);

        activeDatasetSelect.disabled = true;

        return;
    }

    activeDatasetSelect.disabled = false;

    datasets.forEach(dataset => {

        const option = document.createElement("option");

        option.value = dataset.id;
        option.textContent = dataset.name;

        activeDatasetSelect.appendChild(option);
    });

    activeDatasetSelect.value = getSelectedId() || "";
}

// Attaches the click/change listeners for this part of the page.
// main.js calls this once at startup.
export function initDatasetList() {

    toggleDatasetListBtn.addEventListener("click", function () {

        isDatasetListExpanded = !isDatasetListExpanded;

        datasetList.classList.toggle("expanded", isDatasetListExpanded);

        toggleDatasetListBtn.textContent = isDatasetListExpanded
            ? "Show less"
            : "Show more";
    });

    activeDatasetSelect.addEventListener("change", function () {

        const selectedId = activeDatasetSelect.value;

        const exists = getDatasets().some(dataset => dataset.id === selectedId);

        if (!exists) {
            return;
        }

        selectDataset(selectedId);
        renderSelectedDataset();
        renderDatasets();
    });
}