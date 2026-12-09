// state.js
// The ONE place that owns the app's data: the datasets, which one is selected,
// and the cleaning history of each dataset.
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

// History shape: { [datasetId]: { steps: [...], redo: [...] } }
function loadCleaningHistory() {
    try {
        const saved = localStorage.getItem("cleaningHistory");
        const parsed = saved ? JSON.parse(saved) : {};
        return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : {};
    } catch (error) {
        console.error("Could not load cleaning history:", error);
        return {};
    }
}

// These are private to this file (no "export" in front).
let datasets = loadDatasets();
let selectedDatasetId = localStorage.getItem("selectedDatasetId");
let cleaningHistory = loadCleaningHistory();

// If the saved selection no longer exists, fall back to the first dataset (or nothing).
if (!datasets.some(dataset => dataset.id === selectedDatasetId)) {
    selectedDatasetId = datasets.length > 0 ? datasets[0].id : null;
}

function saveDatasets() {
    localStorage.setItem("datasets", JSON.stringify(datasets));
}

// Returns false when the browser refuses to save (for example, storage is full).
function saveCleaningHistory() {
    try {
        localStorage.setItem("cleaningHistory", JSON.stringify(cleaningHistory));
        return true;
    } catch (error) {
        console.error("Could not save cleaning history:", error);
        return false;
    }
}

// ---------- Datasets: read (getters) ----------

export function getDatasets() {
    return datasets;
}

export function getSelectedId() {
    return selectedDatasetId;
}

export function getSelectedDataset() {
    return datasets.find(dataset => dataset.id === selectedDatasetId) ?? null;
}

// ---------- Datasets: change (setters) ----------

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

    // The cleaning history of a deleted dataset is no longer needed
    if (id in cleaningHistory) {
        delete cleaningHistory[id];
        saveCleaningHistory();
    }

    // If we deleted the selected one, select the first remaining (or nothing).
    if (selectedDatasetId === id) {
        selectDataset(datasets.length > 0 ? datasets[0].id : null);
    }
}

// ---------- Cleaning history ----------

function getOrCreateHistory(datasetId) {

    const existing = cleaningHistory[datasetId];

    if (!existing || !Array.isArray(existing.steps) || !Array.isArray(existing.redo)) {
        cleaningHistory[datasetId] = { steps: [], redo: [] };
    }

    return cleaningHistory[datasetId];
}

export function getCleaningHistory(datasetId) {
    return cleaningHistory[datasetId] ?? { steps: [], redo: [] };
}

// A new change clears whatever could have been "redone".
export function addCleaningStep(datasetId, step) {
    const history = getOrCreateHistory(datasetId);
    history.steps.push(step);
    history.redo = [];
    return saveCleaningHistory();
}

export function undoCleaningStep(datasetId) {
    const history = getOrCreateHistory(datasetId);

    if (history.steps.length > 0) {
        history.redo.push(history.steps.pop());
        saveCleaningHistory();
    }
}

export function redoCleaningStep(datasetId) {
    const history = getOrCreateHistory(datasetId);

    if (history.redo.length > 0) {
        history.steps.push(history.redo.pop());
        saveCleaningHistory();
    }
}

export function resetCleaningHistory(datasetId) {
    delete cleaningHistory[datasetId];
    saveCleaningHistory();
}