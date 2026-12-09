// ui/cleaning.js
// The Data Cleaning screen: status line, toolbar, editable table, pagination and export buttons.
// The clean-up side panel lives in ui/cleaningPanel.js.
//
// How it works: the original dataset is never changed. Every edit becomes a "step" saved in
// state.js. Each time we draw, we rebuild the working copy = original + all steps (cleaning.js).

import {
    cleaningEmpty, cleaningContent, cleaningStatus, cleaningTableWrap, cleaningPagination,
    addRowBtn, addColumnBtn, deleteSelectedBtn, undoBtn, redoBtn, exportCsvBtn, exportPdfBtn
} from "../dom.js";

import {
    getCleaningHistory, addCleaningStep, undoCleaningStep, redoCleaningStep, resetCleaningHistory
} from "../state.js";

import {
    createWorkingCopy, replaySteps, toDataset, analyzeWorkingCopy,
    createChangeLookup, getCellStatus, newId
} from "../cleaning.js";

import { isMissingValue } from "../stats.js";
import { createEl, plural } from "./helpers.js";
import { renderCleanupPanel, resetCleanupPanel } from "./cleaningPanel.js";
import { downloadCSV, downloadPDF } from "./download.js";

const PAGE_SIZE = 50;

// ---------- Private state of this screen ----------

let currentDataset = null;      // the ORIGINAL dataset (never changed)
let currentWorking = null;      // original + steps
let baselineLookup = null;      // lets us highlight what differs from the original
let currentPage = 1;
let pendingFocus = null;        // { kind: "cell" | "header", rowId, colId } to focus after drawing
const selectedRowIds = new Set();
const selectedColIds = new Set();

// ---------- Public functions ----------

// Called by workspace.js whenever a dataset is shown.
export function renderCleaning(dataset) {

    if (!cleaningContent) return;

    if (currentDataset === null || currentDataset.id !== dataset.id) {

        currentPage = 1;
        selectedRowIds.clear();
        selectedColIds.clear();
        resetCleanupPanel();

        baselineLookup = createChangeLookup(createWorkingCopy(dataset));
    }

    currentDataset = dataset;

    cleaningEmpty.hidden = true;
    cleaningContent.hidden = false;
    exportCsvBtn.disabled = false;
    exportPdfBtn.disabled = false;

    drawCleaning();
}

export function clearCleaningView() {

    if (!cleaningContent) return;

    currentDataset = null;
    currentWorking = null;
    selectedRowIds.clear();
    selectedColIds.clear();
    resetCleanupPanel();

    cleaningTableWrap.innerHTML = "";
    cleaningContent.hidden = true;
    cleaningEmpty.hidden = false;
    exportCsvBtn.disabled = true;
    exportPdfBtn.disabled = true;
}

// ---------- Saving a change ----------

function commitStep(step, options) {

    const saved = addCleaningStep(currentDataset.id, step);

    if (!saved) {
        alert(
            "Your browser could not save this change (storage may be full). " +
            "It still works until you reload the page, so export your data soon."
        );
    }

    drawCleaning(options);
}

// ---------- Drawing ----------

function drawCleaning({ redrawTable = true } = {}) {

    const history = getCleaningHistory(currentDataset.id);

    currentWorking = replaySteps(currentDataset, history.steps);

    pruneSelection();

    // After adding a row, jump to the page that contains it
    if (pendingFocus?.rowId) {

        const index = currentWorking.rows.findIndex(row => row.id === pendingFocus.rowId);

        if (index !== -1) {
            currentPage = Math.floor(index / PAGE_SIZE) + 1;
        }
    }

    currentPage = Math.min(currentPage, totalPages());

    drawStatus(history);
    drawToolbar(history);

    if (redrawTable) {
        drawTable();
        drawPagination();
    }

    renderCleanupPanel({
        working: currentWorking,
        analysis: analyzeWorkingCopy(currentWorking),
        history,
        onApply: step => commitStep(step)
    });

    applyPendingFocus();
}

function totalPages() {
    return Math.max(1, Math.ceil(currentWorking.rows.length / PAGE_SIZE));
}

// Forget selected rows/columns that no longer exist (deleted, or undone)
function pruneSelection() {

    const rowIds = new Set(currentWorking.rows.map(row => row.id));
    const colIds = new Set(currentWorking.columns.map(column => column.id));

    [...selectedRowIds].forEach(id => { if (!rowIds.has(id)) selectedRowIds.delete(id); });
    [...selectedColIds].forEach(id => { if (!colIds.has(id)) selectedColIds.delete(id); });
}

function drawStatus(history) {

    cleaningStatus.innerHTML = "";

    const changes = history.steps.length;

    const resetBtn = createEl("button", "btn", "Reset to original");
    resetBtn.type = "button";
    resetBtn.disabled = changes === 0 && history.redo.length === 0;

    resetBtn.addEventListener("click", function () {

        const confirmed = confirm(
            `Discard ${plural(changes, "change")} and go back to the original data?\n` +
            `The original file in Datasets is not affected either way.`
        );

        if (!confirmed) return;

        resetCleaningHistory(currentDataset.id);
        selectedRowIds.clear();
        selectedColIds.clear();
        currentPage = 1;

        drawCleaning();
    });

    cleaningStatus.append(
        createEl("strong", "status-name", `Working copy: ${currentDataset.name}`),
        createEl(
            "span",
            "status-pill",
            `${plural(currentWorking.rows.length, "row")} × ${plural(currentWorking.columns.length, "column")}`
        ),
        createEl("span", "status-pill", changes === 0 ? "No changes yet" : plural(changes, "change")),
        resetBtn
    );
}

function describeSelection(rowCount, colCount) {

    const parts = [];

    if (rowCount > 0) parts.push(plural(rowCount, "row"));
    if (colCount > 0) parts.push(plural(colCount, "column"));

    return parts.length === 0 ? "Delete selected" : `Delete ${parts.join(" and ")}`;
}

function drawToolbar(history) {

    undoBtn.disabled = history.steps.length === 0;
    redoBtn.disabled = history.redo.length === 0;

    deleteSelectedBtn.disabled = selectedRowIds.size + selectedColIds.size === 0;
    deleteSelectedBtn.textContent = describeSelection(selectedRowIds.size, selectedColIds.size);
}

function createCheckbox(kind, id, checked) {

    const box = document.createElement("input");

    box.type = "checkbox";
    box.checked = checked;
    box.dataset.kind = kind;

    if (id) box.dataset.id = id;

    return box;
}

function applyCellClasses(cell, status, value) {

    cell.classList.toggle("cell-changed", status === "changed");
    cell.classList.toggle("cell-new", status === "new");
    cell.classList.toggle("cell-missing", isMissingValue(value));
}

function drawTable() {

    cleaningTableWrap.innerHTML = "";

    const { columns, rows } = currentWorking;

    if (columns.length === 0) {
        cleaningTableWrap.appendChild(
            createEl("p", "empty-state", "This table has no columns. Use \"Add column\" or undo your last change.")
        );
        return;
    }

    const visibleRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    const table = createEl("table", "cleaning-table");

    // ----- Header -----
    const headRow = document.createElement("tr");

    const selectAllCell = createEl("th", "cell-select");
    const selectAll = createCheckbox(
        "select-all",
        null,
        visibleRows.length > 0 && visibleRows.every(row => selectedRowIds.has(row.id))
    );
    selectAll.title = "Select all rows on this page";
    selectAllCell.appendChild(selectAll);

    headRow.append(selectAllCell, createEl("th", "row-number", "#"));

    columns.forEach(column => {

        const th = createEl("th", "col-header");
        th.classList.toggle("col-selected", selectedColIds.has(column.id));
        th.classList.toggle("col-new", !baselineLookup.colIds.has(column.id));

        const wrapper = createEl("div", "header-cell");

        const box = createCheckbox("col-select", column.id, selectedColIds.has(column.id));
        box.title = "Select this column";

        const input = document.createElement("input");
        input.type = "text";
        input.className = "header-input";
        input.value = column.name;
        input.dataset.kind = "header";
        input.dataset.colId = column.id;
        input.title = "Click to rename this column";

        wrapper.append(box, input);
        th.appendChild(wrapper);
        headRow.appendChild(th);
    });

    const thead = document.createElement("thead");
    thead.appendChild(headRow);
    table.appendChild(thead);

    // ----- Body -----
    const tbody = document.createElement("tbody");

    visibleRows.forEach((row, index) => {

        const tr = document.createElement("tr");
        tr.dataset.rowId = row.id;
        tr.classList.toggle("row-selected", selectedRowIds.has(row.id));

        const selectCell = createEl("td", "cell-select");
        selectCell.appendChild(createCheckbox("row-select", row.id, selectedRowIds.has(row.id)));

        tr.append(
            selectCell,
            createEl("td", "row-number", String((currentPage - 1) * PAGE_SIZE + index + 1))
        );

        columns.forEach(column => {

            const value = row.cells[column.id] ?? "";

            const td = document.createElement("td");
            applyCellClasses(td, getCellStatus(baselineLookup, row.id, column.id, value), value);

            const input = document.createElement("input");
            input.type = "text";
            input.className = "cell-input";
            input.value = value;
            input.dataset.kind = "cell";
            input.dataset.rowId = row.id;
            input.dataset.colId = column.id;

            td.appendChild(input);
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    cleaningTableWrap.appendChild(table);
}

function drawPagination() {

    cleaningPagination.innerHTML = "";

    const total = currentWorking.rows.length;

    if (total === 0) {
        cleaningPagination.appendChild(createEl("span", "", "No rows. Use \"Add row\" to start."));
        return;
    }

    const first = (currentPage - 1) * PAGE_SIZE + 1;
    const last = Math.min(total, currentPage * PAGE_SIZE);

    cleaningPagination.appendChild(createEl("span", "", `Rows ${first}–${last} of ${total}`));

    if (totalPages() === 1) return;

    const controls = createEl("div", "pagination-controls");

    const prev = createEl("button", "btn", "Previous");
    prev.type = "button";
    prev.disabled = currentPage === 1;
    prev.addEventListener("click", () => goToPage(currentPage - 1));

    const next = createEl("button", "btn", "Next");
    next.type = "button";
    next.disabled = currentPage === totalPages();
    next.addEventListener("click", () => goToPage(currentPage + 1));

    controls.append(prev, createEl("span", "", `Page ${currentPage} of ${totalPages()}`), next);
    cleaningPagination.appendChild(controls);
}

function goToPage(page) {
    currentPage = page;
    drawTable();
    drawPagination();
}

function applyPendingFocus() {

    if (pendingFocus === null) return;

    const { kind, rowId, colId } = pendingFocus;
    pendingFocus = null;

    const selector = kind === "header"
        ? `.header-input[data-col-id="${colId}"]`
        : `.cell-input[data-row-id="${rowId}"][data-col-id="${colId}"]`;

    const element = cleaningTableWrap.querySelector(selector);

    if (element) {
        element.focus();
        element.select();
    }
}

// ---------- Editing cells and column names ----------

function findRow(rowId) {
    return currentWorking.rows.find(row => row.id === rowId);
}

function findColumn(colId) {
    return currentWorking.columns.find(column => column.id === colId);
}

// Returns true if the edit was saved
function commitCellEdit(input) {

    const { rowId, colId } = input.dataset;

    const row = findRow(rowId);
    const column = findColumn(colId);

    if (!row || !column || row.cells[colId] === input.value) return false;

    const rowNumber = currentWorking.rows.indexOf(row) + 1;

    // The table is not redrawn for a single cell, so keyboard focus (Tab, Enter) is kept
    commitStep(
        { type: "setCell", rowId, colId, value: input.value, label: `Edited "${column.name}" in row ${rowNumber}` },
        { redrawTable: false }
    );

    applyCellClasses(
        input.parentElement,
        getCellStatus(baselineLookup, rowId, colId, input.value),
        input.value
    );

    return true;
}

function commitRename(input) {

    const colId = input.dataset.colId;
    const column = findColumn(colId);

    if (!column) return;

    const name = input.value.trim();

    if (name === "" || name === column.name) {
        input.value = column.name;      // empty names are not allowed: go back
        return;
    }

    input.value = name;

    commitStep(
        { type: "renameColumn", colId, name, label: `Renamed column "${column.name}" to "${name}"` },
        { redrawTable: false }
    );
}

// ---------- Event handlers (attached once, on the table wrapper) ----------

function handleTableChange(event) {

    const target = event.target;
    const kind = target.dataset.kind;

    if (kind === "cell") {
        commitCellEdit(target);
    }
    else if (kind === "header") {
        commitRename(target);
    }
    else if (kind === "row-select") {

        if (target.checked) selectedRowIds.add(target.dataset.id);
        else selectedRowIds.delete(target.dataset.id);

        target.closest("tr").classList.toggle("row-selected", target.checked);
        syncSelectAll();
        drawToolbar(getCleaningHistory(currentDataset.id));
    }
    else if (kind === "col-select") {

        if (target.checked) selectedColIds.add(target.dataset.id);
        else selectedColIds.delete(target.dataset.id);

        target.closest("th").classList.toggle("col-selected", target.checked);
        drawToolbar(getCleaningHistory(currentDataset.id));
    }
    else if (kind === "select-all") {

        cleaningTableWrap.querySelectorAll("tbody tr").forEach(tr => {

            const id = tr.dataset.rowId;

            if (target.checked) selectedRowIds.add(id);
            else selectedRowIds.delete(id);

            tr.classList.toggle("row-selected", target.checked);
            tr.querySelector('[data-kind="row-select"]').checked = target.checked;
        });

        drawToolbar(getCleaningHistory(currentDataset.id));
    }
}

function syncSelectAll() {

    const selectAll = cleaningTableWrap.querySelector('[data-kind="select-all"]');
    const boxes = [...cleaningTableWrap.querySelectorAll('[data-kind="row-select"]')];

    if (selectAll) {
        selectAll.checked = boxes.length > 0 && boxes.every(box => box.checked);
    }
}

function handleTableKeydown(event) {

    const input = event.target;
    const kind = input.dataset.kind;

    if (kind !== "cell" && kind !== "header") return;

    if (event.key === "Escape") {

        // Put back the saved value and leave the cell
        input.value = kind === "cell"
            ? findRow(input.dataset.rowId)?.cells[input.dataset.colId] ?? ""
            : findColumn(input.dataset.colId)?.name ?? "";

        input.blur();
    }
    else if (event.key === "Enter") {

        event.preventDefault();

        if (kind === "header") {
            input.blur();           // the change event saves it
            return;
        }

        commitCellEdit(input);

        // Move down to the same column in the next row
        const nextRow = input.closest("tr").nextElementSibling;
        const next = nextRow?.querySelector(`.cell-input[data-col-id="${input.dataset.colId}"]`);

        if (next) {
            next.focus();
            next.select();
        }
    }
}

// ---------- Toolbar and export buttons ----------

function addRow() {

    const rowId = newId();

    pendingFocus = currentWorking.columns.length > 0
        ? { kind: "cell", rowId, colId: currentWorking.columns[0].id }
        : null;

    commitStep({ type: "addRow", rowId, label: "Added a row" });
}

function addColumn() {

    const colId = newId();
    const name = `Column ${currentWorking.columns.length + 1}`;

    pendingFocus = { kind: "header", colId };

    commitStep({ type: "addColumn", colId, name, label: `Added column "${name}"` });
}

function deleteSelected() {

    const steps = [];

    if (selectedRowIds.size > 0) {
        steps.push({ type: "deleteRows", rowIds: [...selectedRowIds] });
    }

    if (selectedColIds.size > 0) {
        steps.push({ type: "deleteColumns", colIds: [...selectedColIds] });
    }

    if (steps.length === 0) return;

    const label = describeSelection(selectedRowIds.size, selectedColIds.size).replace("Delete", "Deleted");

    // Rows and columns together are ONE step, so one Undo brings both back
    const step = steps.length === 1 ? steps[0] : { type: "batch", steps };
    step.label = label;

    selectedRowIds.clear();
    selectedColIds.clear();

    commitStep(step);
}

async function exportPdf() {

    const original = exportPdfBtn.textContent;

    exportPdfBtn.disabled = true;
    exportPdfBtn.textContent = "Preparing…";

    try {
        await downloadPDF(toDataset(currentWorking), {
            name: currentDataset.name,
            changes: getCleaningHistory(currentDataset.id).steps.length
        });
    }
    catch (error) {
        console.error(error);
        alert("Could not create the PDF. Check your internet connection (the PDF tools are downloaded the first time) and try again.");
    }
    finally {
        exportPdfBtn.textContent = original;
        exportPdfBtn.disabled = false;
    }
}

// Called once from main.js
export function initCleaning() {

    if (!cleaningContent) return;

    cleaningTableWrap.addEventListener("change", handleTableChange);
    cleaningTableWrap.addEventListener("keydown", handleTableKeydown);

    addRowBtn.addEventListener("click", addRow);
    addColumnBtn.addEventListener("click", addColumn);
    deleteSelectedBtn.addEventListener("click", deleteSelected);

    undoBtn.addEventListener("click", function () {
        undoCleaningStep(currentDataset.id);
        drawCleaning();
    });

    redoBtn.addEventListener("click", function () {
        redoCleaningStep(currentDataset.id);
        drawCleaning();
    });

    exportCsvBtn.addEventListener("click", function () {
        downloadCSV(toDataset(currentWorking), currentDataset.name);
    });

    exportPdfBtn.addEventListener("click", exportPdf);

    exportCsvBtn.disabled = true;
    exportPdfBtn.disabled = true;
}