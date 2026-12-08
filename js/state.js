// state.js
// The ONE place that owns the app's data: the datasets and which one is selected.
// Other files can't reassign these variables, so they use the functions below.

function loadDatasets() {
    try {
        const savedDatasets = localStorage.getItem("datasets");
        const parsedDatasets = savedDatasets ? JSON.parse(savedDatasets) : [];
        return Array.isArray(parsedDatasets) ? parsedDatasets : [];
    } catch (error) {
        console.error("Could not load saved datasets:", error);
        return [];
    }
}

// These two are private to this file (no "export" in front).
let datasets = loadDatasets();
let selectedDatasetId = localStorage.getItem("selectedDatasetId");

// If the saved selection no longer exists, fall back to the first dataset (or nothing).
if (!datasets.some(dataset => dataset.id === selectedDatasetId)) {
    selectedDatasetId = datasets.length > 0 ? datasets[0].id : null;
}

function saveDatasets() {
    localStorage.setItem("datasets", JSON.stringify(datasets));
}

// ---------- Read (getters) ----------

export function getDatasets() {
    return datasets;
}

export function getSelectedId() {
    return selectedDatasetId;
}

export function getSelectedDataset() {
    return datasets.find(dataset => dataset.id === selectedDatasetId) ?? null;
}

// ---------- Change (setters) ----------

export function addDataset(dataset) {
    datasets.push(dataset);
    saveDatasets();
}

export function selectDataset(id) {
    selectedDatasetId = id;

    if (id) {
        localStorage.setItem("selectedDatasetId", id);
    } else {
        localStorage.removeItem("selectedDatasetId");
    }
}

export function removeDataset(id) {
    datasets = datasets.filter(dataset => dataset.id !== id);
    saveDatasets();

    // If we deleted the selected one, select the first remaining (or nothing).
    if (selectedDatasetId === id) {
        selectDataset(datasets.length > 0 ? datasets[0].id : null);
    }
}