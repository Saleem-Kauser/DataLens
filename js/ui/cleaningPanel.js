// ui/cleaningPanel.js
// The "Clean up" side panel: the list of operations (with counts), the form for the chosen
// operation with a live preview, and the list of changes made so far.
//
// This file does not know how steps are saved. When the user clicks Apply it calls
// onApply(step), a function given to it by ui/cleaning.js.

import { cleanupOperations, cleanupForm, cleanupHistory } from "../dom.js";
import { applyStep, summarizeChange } from "../cleaning.js";
import { createEl, plural } from "./helpers.js";

// ---------- Private state of this panel ----------

let activeOp = null;            // key of the operation whose form is open, or null
let formState = createFormState();
let ctx = null;                 // { working, analysis, history, onApply } from the latest render

function createFormState() {
    return {
        missing: { colIds: null, method: "mode", value: "" },     // colIds null = every column listed
        outliers: { colIds: null, method: "cap" },
        findReplace: { find: "", replace: "", scope: "all", matchCase: false, wholeCell: false },
        trim: { scope: "all" },
        standardize: { colIds: null, method: "common" }
    };
}

// ---------- The operations ----------
// To add an operation: add an entry here, a builder below, and a step type in cleaning.js.

const OPERATIONS = [
    { key: "duplicates", label: "Remove duplicates", count: a => a.duplicateRows, build: buildDuplicatesForm },
    { key: "missing", label: "Handle missing values", count: a => a.missingCells, build: buildMissingForm },
    { key: "emptyColumns", label: "Remove empty columns", count: a => a.emptyColumns.length, build: buildEmptyColumnsForm },
    { key: "outliers", label: "Handle outliers", count: a => a.outlierCells, build: buildOutliersForm },
    { key: "findReplace", label: "Find and replace", count: null, build: buildFindReplaceForm },
    { key: "standardize", label: "Standardize text", count: a => a.inconsistentColumns.reduce((sum, c) => sum + c.count, 0), build: buildStandardizeForm },
    { key: "trim", label: "Trim extra spaces", count: a => a.whitespaceCells, build: buildTrimForm }
];

function findOperation(key) {
    return OPERATIONS.find(operation => operation.key === key);
}

// ---------- Public functions ----------

export function resetCleanupPanel() {

    activeOp = null;
    formState = createFormState();
    ctx = null;

    cleanupOperations.innerHTML = "";
    cleanupForm.innerHTML = "";
    cleanupForm.hidden = true;
    cleanupHistory.innerHTML = "";
}

export function renderCleanupPanel(context) {

    ctx = context;

    // Close the form if the problem it was about has been fixed in the meantime
    if (activeOp !== null) {

        const operation = findOperation(activeOp);

        if (operation.count !== null && operation.count(ctx.analysis) === 0) {
            activeOp = null;
        }
    }

    drawOperationList();
    drawForm();
    drawHistory();
}

// ---------- Drawing ----------

function drawOperationList() {

    cleanupOperations.innerHTML = "";

    OPERATIONS.forEach(operation => {

        const count = operation.count === null ? null : operation.count(ctx.analysis);

        const button = createEl("button", "op-btn");
        button.type = "button";
        button.disabled = count === 0;
        button.classList.toggle("active", activeOp === operation.key);

        button.append(createEl("span", "op-label", operation.label));

        if (count !== null) {
            button.append(createEl("span", count === 0 ? "op-count op-zero" : "op-count", String(count)));
        }

        button.addEventListener("click", function () {
            activeOp = activeOp === operation.key ? null : operation.key;
            drawOperationList();
            drawForm();
        });

        cleanupOperations.appendChild(button);
    });
}

function drawForm() {

    cleanupForm.innerHTML = "";

    if (activeOp === null) {
        cleanupForm.hidden = true;
        return;
    }

    cleanupForm.hidden = false;

    const operation = findOperation(activeOp);

    cleanupForm.appendChild(createEl("h4", "form-title", operation.label));

    const fields = createEl("div", "form-fields");
    cleanupForm.appendChild(fields);

    const preview = createEl("p", "preview");
    const applyBtn = createEl("button", "btn btn-primary", "Apply");
    applyBtn.type = "button";
    const cancelBtn = createEl("button", "btn", "Cancel");
    cancelBtn.type = "button";

    // Recalculates the "This will..." text. Called after every change in the form.
    function refreshPreview() {

        const step = builder.getStep();

        if (step === null) {
            preview.textContent = builder.getHint();
            applyBtn.disabled = true;
            return;
        }

        const summary = summarizeChange(ctx.working, applyStep(ctx.working, step));
        const text = describeChange(summary, true);
        const note = builder.getNote ? builder.getNote() : "";

        preview.textContent = note ? `${text} ${note}` : text;
        applyBtn.disabled = text === NOTHING;
    }

    const builder = operation.build(fields, refreshPreview);

    applyBtn.addEventListener("click", function () {

        const step = builder.getStep();

        if (step === null) return;

        const summary = summarizeChange(ctx.working, applyStep(ctx.working, step));
        step.label = `${operation.label}: ${describeChange(summary, false)}`;

        activeOp = null;
        formState = createFormState();

        ctx.onApply(step);
    });

    cancelBtn.addEventListener("click", function () {
        activeOp = null;
        drawOperationList();
        drawForm();
    });

    cleanupForm.append(preview, createEl("div", "form-actions"));
    cleanupForm.lastChild.append(applyBtn, cancelBtn);

    refreshPreview();
}

function drawHistory() {

    cleanupHistory.innerHTML = "";

    const steps = ctx.history.steps;

    if (steps.length === 0) {
        cleanupHistory.appendChild(createEl("li", "history-empty", "No changes yet."));
        return;
    }

    const shown = [...steps].reverse().slice(0, 8);

    shown.forEach(step => {
        cleanupHistory.appendChild(createEl("li", "", step.label ?? step.type));
    });

    if (steps.length > shown.length) {
        cleanupHistory.appendChild(
            createEl("li", "history-empty", `…and ${plural(steps.length - shown.length, "earlier change")}.`)
        );
    }
}

// ---------- Preview text ----------

const NOTHING = "Nothing would change.";

// tense: true = "will be removed" (preview), false = "removed" (history)
function describeChange(summary, willHappen) {

    const parts = [];

    if (summary.rowsRemoved > 0) {
        parts.push(`${plural(summary.rowsRemoved, "row")} ${willHappen ? "will be " : ""}removed`);
    }

    if (summary.columnsRemoved > 0) {
        parts.push(`${plural(summary.columnsRemoved, "column")} ${willHappen ? "will be " : ""}removed`);
    }

    if (summary.cellsChanged > 0) {
        parts.push(`${plural(summary.cellsChanged, "cell")} ${willHappen ? "will be " : ""}changed`);
    }

    if (parts.length === 0) {
        return NOTHING;
    }

    const text = parts.join(", ");

    return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}

// ---------- Small form-building helpers ----------

function addField(container, labelText, control, id) {

    const field = createEl("div", "field");

    control.id = id;

    const label = createEl("label", "", labelText);
    label.htmlFor = id;

    field.append(label, control);
    container.appendChild(field);

    return field;
}

function createSelect(options, selectedValue) {

    const select = document.createElement("select");

    options.forEach(([value, text]) => {
        const option = createEl("option", "", text);
        option.value = value;
        select.appendChild(option);
    });

    select.value = options.some(([value]) => value === selectedValue)
        ? selectedValue
        : options[0][0];

    return select;
}

function createTextInput(value, placeholder = "") {

    const input = document.createElement("input");
    input.type = "text";
    input.value = value;
    input.placeholder = placeholder;

    return input;
}

function addCheckbox(container, text, checked, onChange) {

    const row = createEl("label", "check-row");
    const box = document.createElement("input");

    box.type = "checkbox";
    box.checked = checked;
    box.addEventListener("change", () => onChange(box.checked));

    row.append(box, createEl("span", "", text));
    container.appendChild(row);
}

// A list of columns with checkboxes. state.colIds === null means "all of them".
function addColumnChecklist(container, candidates, state, refresh) {

    const field = createEl("div", "field");
    field.appendChild(createEl("span", "field-label", "Columns"));

    const list = createEl("div", "check-list");

    candidates.forEach(candidate => {

        const isChecked = state.colIds === null || state.colIds.has(candidate.colId);

        addCheckbox(list, `${candidate.name} (${candidate.count})`, isChecked, checked => {

            const selected = new Set(state.colIds ?? candidates.map(c => c.colId));

            if (checked) selected.add(candidate.colId);
            else selected.delete(candidate.colId);

            state.colIds = selected;
            refresh();
        });
    });

    field.appendChild(list);
    container.appendChild(field);
}

function selectedColumnIds(candidates, state) {

    return candidates
        .map(candidate => candidate.colId)
        .filter(colId => state.colIds === null || state.colIds.has(colId));
}

function scopeOptions() {
    return [["all", "All columns"], ...ctx.working.columns.map(column => [column.id, column.name])];
}

function scopeToColIds(scope) {
    return scope === "all" ? null : [scope];
}

// ---------- One builder per operation ----------
// Each returns { getStep(), getHint(), getNote?() }.
// getStep() returns the step object, or null when the form is not filled in yet.

function buildDuplicatesForm(container) {

    container.appendChild(createEl("p", "form-help", "Keeps the first copy of every repeated row and removes the others."));

    return {
        getStep: () => ({ type: "removeDuplicates" }),
        getHint: () => ""
    };
}

function buildEmptyColumnsForm(container) {

    const names = ctx.analysis.emptyColumns.map(column => column.name).join(", ");

    container.appendChild(createEl("p", "form-help", `These columns have no values at all: ${names}.`));

    return {
        getStep: () => ({ type: "removeEmptyColumns" }),
        getHint: () => ""
    };
}

function buildMissingForm(container, refresh) {

    const state = formState.missing;
    const candidates = ctx.analysis.missingColumns;

    addColumnChecklist(container, candidates, state, refresh);

    const method = createSelect([
        ["dropRows", "Delete the rows"],
        ["constant", "Fill with a value"],
        ["mean", "Fill with the average (numbers only)"],
        ["median", "Fill with the median (numbers only)"],
        ["mode", "Fill with the most common value"]
    ], state.method);

    addField(container, "What to do", method, "cleanup-missing-method");

    const valueInput = createTextInput(state.value, "e.g. Unknown or 0");
    const valueField = addField(container, "Value to fill with", valueInput, "cleanup-missing-value");
    valueField.hidden = state.method !== "constant";

    method.addEventListener("change", () => {
        state.method = method.value;
        valueField.hidden = state.method !== "constant";
        refresh();
    });

    valueInput.addEventListener("input", () => {
        state.value = valueInput.value;
        refresh();
    });

    return {
        getStep() {

            const colIds = selectedColumnIds(candidates, state);

            if (colIds.length === 0) return null;
            if (state.method === "constant" && state.value === "") return null;

            return { type: "handleMissing", method: state.method, colIds, value: state.value };
        },

        getHint() {
            return selectedColumnIds(candidates, state).length === 0
                ? "Choose at least one column."
                : "Type the value to fill with.";
        },

        getNote() {

            if (state.method !== "mean" && state.method !== "median") return "";

            const skipped = selectedColumnIds(candidates, state)
                .filter(colId => !ctx.analysis.columnInfo[colId].numeric).length;

            return skipped > 0 ? `(${plural(skipped, "text column")} will be skipped.)` : "";
        }
    };
}

function buildOutliersForm(container, refresh) {

    const state = formState.outliers;
    const candidates = ctx.analysis.outlierColumns;

    container.appendChild(createEl(
        "p",
        "form-help",
        "Outliers are values far outside the usual range. The median is used to find that range, so a few extreme values cannot hide each other."
    ));

    addColumnChecklist(container, candidates, state, refresh);

    const method = createSelect([
        ["cap", "Move them to the nearest limit"],
        ["remove", "Delete the rows"]
    ], state.method);

    addField(container, "What to do", method, "cleanup-outliers-method");

    method.addEventListener("change", () => {
        state.method = method.value;
        refresh();
    });

    return {
        getStep() {

            const colIds = selectedColumnIds(candidates, state);

            return colIds.length === 0
                ? null
                : { type: "handleOutliers", method: state.method, colIds };
        },

        getHint: () => "Choose at least one column."
    };
}

function buildFindReplaceForm(container, refresh) {

    const state = formState.findReplace;

    const findInput = createTextInput(state.find, "Text to find");
    addField(container, "Find", findInput, "cleanup-find");

    const replaceInput = createTextInput(state.replace, "Replace with (can be empty)");
    addField(container, "Replace with", replaceInput, "cleanup-replace");

    const scope = createSelect(scopeOptions(), state.scope);
    state.scope = scope.value;
    addField(container, "Where", scope, "cleanup-find-scope");

    const options = createEl("div", "check-list check-list-plain");
    addCheckbox(options, "Match capital letters", state.matchCase, checked => { state.matchCase = checked; refresh(); });
    addCheckbox(options, "Whole cell only", state.wholeCell, checked => { state.wholeCell = checked; refresh(); });
    container.appendChild(options);

    findInput.addEventListener("input", () => { state.find = findInput.value; refresh(); });
    replaceInput.addEventListener("input", () => { state.replace = replaceInput.value; refresh(); });
    scope.addEventListener("change", () => { state.scope = scope.value; refresh(); });

    return {
        getStep() {

            if (state.find === "") return null;

            return {
                type: "findReplace",
                find: state.find,
                replace: state.replace,
                colIds: scopeToColIds(state.scope),
                matchCase: state.matchCase,
                wholeCell: state.wholeCell
            };
        },

        getHint: () => "Type the text to find."
    };
}

function buildStandardizeForm(container, refresh) {

    const state = formState.standardize;
    const candidates = ctx.analysis.inconsistentColumns;

    container.appendChild(createEl(
        "p",
        "form-help",
        "These columns write the same value in different ways (capital letters or spaces). The number is how many values are written in more than one way."
    ));

    addColumnChecklist(container, candidates, state, refresh);

    const method = createSelect([
        ["common", "Use the most common spelling"],
        ["lower", "all lowercase"],
        ["upper", "ALL UPPERCASE"],
        ["title", "Title Case"]
    ], state.method);

    addField(container, "Make them", method, "cleanup-standardize-method");

    method.addEventListener("change", () => {
        state.method = method.value;
        refresh();
    });

    return {
        getStep() {

            const colIds = selectedColumnIds(candidates, state);

            return colIds.length === 0
                ? null
                : { type: "standardizeText", method: state.method, colIds };
        },

        getHint: () => "Choose at least one column."
    };
}

function buildTrimForm(container, refresh) {

    const state = formState.trim;

    container.appendChild(createEl(
        "p",
        "form-help",
        "Removes spaces at the start and end of cells, and turns repeated spaces into one."
    ));

    const scope = createSelect(scopeOptions(), state.scope);
    state.scope = scope.value;
    addField(container, "Where", scope, "cleanup-trim-scope");

    scope.addEventListener("change", () => { state.scope = scope.value; refresh(); });

    return {
        getStep: () => ({ type: "trimSpaces", colIds: scopeToColIds(state.scope) }),
        getHint: () => ""
    };
}