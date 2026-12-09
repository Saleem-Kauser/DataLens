// cleaning.js
// Pure logic for the Data Cleaning section. No "document", no localStorage.
//
// THE BIG IDEA
// The original dataset is NEVER changed. Every change the user makes is stored as a small
// "step" object, like { type: "setCell", rowId: "r3", colId: "c1", value: "Chennai" }.
// The working copy is simply:  original data + all the steps applied in order.
// That gives us undo/redo (remove/re-add the last step) and tiny storage for free.
//
// WORKING COPY SHAPE
// Rows and columns get stable ids, so a step can say "this row, this column"
// even after other rows or columns were deleted.
//   {
//     columns: [{ id: "c0", name: "Name" }, ...],
//     rows:    [{ id: "r0", cells: { c0: "Ali", c1: "20" } }, ...]
//   }
// Ids starting with "c"/"r" come from the original file. New ones start with "n".

import { isMissingValue, medianFind, getOutlierBounds } from "./stats.js";

// ---------- Creating and converting ----------

export function newId() {
    return "n" + crypto.randomUUID().slice(0, 8);
}

export function createWorkingCopy(dataset) {

    const columns = dataset.headers.map((name, index) => ({
        id: `c${index}`,
        name
    }));

    const rows = dataset.rows.map((row, rowIndex) => {

        const cells = {};

        columns.forEach((column, index) => {
            cells[column.id] = row[index] ?? "";
        });

        return { id: `r${rowIndex}`, cells };
    });

    return { columns, rows };
}

// Back to the plain { headers, rows } shape used by the profiler, the CSV exporter and the PDF.
export function toDataset(working) {

    return {
        headers: working.columns.map(column => column.name),
        rows: working.rows.map(row =>
            working.columns.map(column => row.cells[column.id] ?? "")
        )
    };
}

export function replaySteps(dataset, steps) {

    let working = createWorkingCopy(dataset);

    for (const step of steps) {
        working = applyStep(working, step);
    }

    return working;
}

// ---------- Small helpers ----------

function normalizeSpaces(value) {
    return value.replace(/\s+/g, " ").trim();
}

function formatNumber(number) {
    return String(Number(number.toFixed(2)));
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// All numbers in a column, or null when the column is not numeric (or has no values).
function getNumbers(working, colId) {

    const numbers = [];

    for (const row of working.rows) {

        const value = row.cells[colId];

        if (isMissingValue(value)) continue;

        const number = Number(value);

        if (!Number.isFinite(number)) return null;

        numbers.push(number);
    }

    return numbers.length > 0 ? numbers : null;
}

// Limits for "normal" values in a number column.
// The plain IQR rule has a weakness: when several extreme values exist (or are added), they
// drag the quartiles upwards and hide each other. So first we set aside values that are clearly
// extreme (modified z-score above 3.5, based on the median), and calculate the IQR limits
// from the remaining values.
function getBounds(working, colId) {

    const numbers = getNumbers(working, colId);

    if (numbers === null) return null;

    const sorted = [...numbers].sort((a, b) => a - b);

    if (sorted.length < 4) return null;

    let basis = sorted;
    let spread = 0;

    const median = medianFind(sorted).median;
    const deviations = sorted.map(n => Math.abs(n - median));
    const mad = medianFind([...deviations].sort((a, b) => a - b)).median;

    // The typical size of a deviation. When more than half of the values are identical the
    // MAD is 0, so the average deviation is used instead.
    const scale = mad > 0
        ? mad / 0.6745
        : 1.2533 * (deviations.reduce((sum, d) => sum + d, 0) / deviations.length);

    if (scale > 0) {

        // How far from the median a value can be before it counts as clearly extreme
        spread = 3.5 * scale;

        const typical = sorted.filter(n => Math.abs(n - median) <= spread);

        if (typical.length >= 4) {
            basis = typical;
        }
    }

    const bounds = getOutlierBounds(basis);

    if (bounds === null) return null;

    let lower = bounds.lowerBound;
    let upper = bounds.upperBound;

    // Once the extreme values are set aside, the remaining values can be so alike that the
    // IQR limits become very tight (for example 20 and 20). Never go tighter than the
    // "clearly extreme" distance, or ordinary values like 10 and 30 would be flagged.
    if (spread > 0) {
        lower = Math.min(lower, median - spread);
        upper = Math.max(upper, median + spread);
    }

    return { lower, upper };
}

function rowKey(working, row) {
    return JSON.stringify(working.columns.map(column => row.cells[column.id]));
}

function removeColumns(working, colIds) {

    const remove = new Set(colIds);
    const columns = working.columns.filter(column => !remove.has(column.id));

    const rows = working.rows.map(row => {

        const cells = {};

        columns.forEach(column => {
            cells[column.id] = row.cells[column.id];
        });

        return { ...row, cells };
    });

    return { columns, rows };
}

// Applies transform(value, colId, row) to the chosen columns (colIds = null means all).
// Rows that don't change keep the same object, which makes comparing cheap.
function mapCells(working, colIds, transform) {

    const targets = colIds === null
        ? working.columns.map(column => column.id)
        : colIds;

    const rows = working.rows.map(row => {

        let newCells = null;

        for (const colId of targets) {

            if (!(colId in row.cells)) continue;

            const oldValue = row.cells[colId];
            const newValue = transform(oldValue, colId, row);

            if (newValue !== oldValue) {

                if (newCells === null) {
                    newCells = { ...row.cells };
                }

                newCells[colId] = newValue;
            }
        }

        return newCells === null ? row : { ...row, cells: newCells };
    });

    return { ...working, rows };
}

// ---------- The bulk operations ----------

function getFillValue(working, colId, step) {

    if (step.method === "constant") {
        return step.value === "" ? null : step.value;
    }

    if (step.method === "mode") {

        const counts = new Map();

        for (const row of working.rows) {

            const value = row.cells[colId];

            if (isMissingValue(value)) continue;

            counts.set(value, (counts.get(value) ?? 0) + 1);
        }

        let best = null;
        let bestCount = 0;

        for (const [value, count] of counts) {
            if (count > bestCount) {
                best = value;
                bestCount = count;
            }
        }

        return best;
    }

    // mean and median only make sense for number columns
    const numbers = getNumbers(working, colId);

    if (numbers === null) return null;

    if (step.method === "mean") {
        return formatNumber(numbers.reduce((sum, n) => sum + n, 0) / numbers.length);
    }

    if (step.method === "median") {
        return formatNumber(medianFind([...numbers].sort((a, b) => a - b)).median);
    }

    return null;
}

function applyHandleMissing(working, step) {

    if (step.method === "dropRows") {

        return {
            ...working,
            rows: working.rows.filter(row =>
                !step.colIds.some(colId => isMissingValue(row.cells[colId]))
            )
        };
    }

    const fillValues = {};

    step.colIds.forEach(colId => {

        const fill = getFillValue(working, colId, step);

        if (fill !== null) {
            fillValues[colId] = fill;
        }
    });

    return mapCells(working, Object.keys(fillValues), (value, colId) =>
        isMissingValue(value) ? fillValues[colId] : value
    );
}

function outlierPass(working, step) {

    // Limits are calculated once per pass, from the data as it is right now.
    const bounds = {};

    step.colIds.forEach(colId => {

        const found = getBounds(working, colId);

        if (found !== null) {
            bounds[colId] = found;
        }
    });

    const boundedIds = Object.keys(bounds);

    if (step.method === "remove") {

        return {
            ...working,
            rows: working.rows.filter(row =>
                !boundedIds.some(colId => {

                    const value = row.cells[colId];

                    if (isMissingValue(value)) return false;

                    const number = Number(value);

                    return number < bounds[colId].lower || number > bounds[colId].upper;
                })
            )
        };
    }

    // method === "cap": move extreme values to the nearest limit.
    // The limit is rounded INWARD (and to whole numbers when the column only has whole
    // numbers), so a capped value is never just outside the limit.
    const wholeNumbers = {};

    boundedIds.forEach(colId => {
        wholeNumbers[colId] = getNumbers(working, colId).every(Number.isInteger);
    });

    function capLimit(colId, limit, isUpper) {

        const factor = wholeNumbers[colId] ? 1 : 100;

        return String(isUpper
            ? Math.floor(limit * factor) / factor
            : Math.ceil(limit * factor) / factor);
    }

    return mapCells(working, boundedIds, (value, colId) => {

        if (isMissingValue(value)) return value;

        const number = Number(value);

        if (number < bounds[colId].lower) return capLimit(colId, bounds[colId].lower, false);
        if (number > bounds[colId].upper) return capLimit(colId, bounds[colId].upper, true);

        return value;
    });
}

function applyHandleOutliers(working, step) {

    let current = outlierPass(working, step);

    // Capping can move the limits a little, so repeat until it settles
    if (step.method === "cap") {

        for (let pass = 0; pass < 40; pass++) {

            const next = outlierPass(current, step);

            if (next.rows.every((row, index) => row === current.rows[index])) break;

            current = next;
        }
    }

    return current;
}

function applyFindReplace(working, step) {

    if (step.find === "") return working;

    const regex = new RegExp(escapeRegExp(step.find), "gi");

    return mapCells(working, step.colIds, value => {

        if (step.wholeCell) {

            const same = step.matchCase
                ? value === step.find
                : value.toLowerCase() === step.find.toLowerCase();

            return same ? step.replace : value;
        }

        if (step.matchCase) {
            return value.split(step.find).join(step.replace);
        }

        // A function as the replacement stops "$" in the text from being treated as special
        return value.replace(regex, () => step.replace);
    });
}

function toTitleCase(text) {
    return text.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (match, before, letter) => before + letter.toUpperCase());
}

// Makes different spellings of the same text identical.
// method "common": every spelling becomes the most common one in that column
// method "lower" | "upper" | "title": one capitalization style for everything
function applyStandardizeText(working, step) {

    const canonical = {};      // colId -> Map(groupKey -> chosen spelling)

    if (step.method === "common") {

        step.colIds.forEach(colId => {

            if (getNumbers(working, colId) !== null) return;

            const spellings = new Map();       // groupKey -> Map(spelling -> count)

            for (const row of working.rows) {

                const value = row.cells[colId];

                if (isMissingValue(value)) continue;

                const spelling = normalizeSpaces(value);
                const key = spelling.toLowerCase();

                if (!spellings.has(key)) spellings.set(key, new Map());

                const counts = spellings.get(key);
                counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
            }

            const chosen = new Map();

            for (const [key, counts] of spellings) {

                let best = null;
                let bestCount = 0;

                for (const [spelling, count] of counts) {
                    if (count > bestCount) {
                        best = spelling;
                        bestCount = count;
                    }
                }

                chosen.set(key, best);
            }

            canonical[colId] = chosen;
        });
    }

    return mapCells(working, step.colIds, (value, colId) => {

        if (isMissingValue(value)) return value;

        const text = normalizeSpaces(value);

        if (step.method === "lower") return text.toLowerCase();
        if (step.method === "upper") return text.toUpperCase();
        if (step.method === "title") return toTitleCase(text);

        // "common"
        const chosen = canonical[colId];

        return chosen === undefined ? value : chosen.get(text.toLowerCase()) ?? value;
    });
}

// ---------- applyStep: the one function that knows every kind of step ----------

export function applyStep(working, step) {

    switch (step.type) {

        case "setCell":
            return {
                ...working,
                rows: working.rows.map(row =>
                    row.id === step.rowId
                        ? { ...row, cells: { ...row.cells, [step.colId]: step.value } }
                        : row
                )
            };

        case "addRow": {
            const cells = {};
            working.columns.forEach(column => { cells[column.id] = ""; });
            return { ...working, rows: [...working.rows, { id: step.rowId, cells }] };
        }

        case "deleteRows": {
            const remove = new Set(step.rowIds);
            return { ...working, rows: working.rows.filter(row => !remove.has(row.id)) };
        }

        case "addColumn":
            return {
                columns: [...working.columns, { id: step.colId, name: step.name }],
                rows: working.rows.map(row => ({
                    ...row,
                    cells: { ...row.cells, [step.colId]: "" }
                }))
            };

        case "renameColumn":
            return {
                ...working,
                columns: working.columns.map(column =>
                    column.id === step.colId ? { ...column, name: step.name } : column
                )
            };

        case "deleteColumns":
            return removeColumns(working, step.colIds);

        case "removeDuplicates": {
            const seen = new Set();
            return {
                ...working,
                rows: working.rows.filter(row => {
                    const key = rowKey(working, row);
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                })
            };
        }

        case "handleMissing":
            return applyHandleMissing(working, step);

        case "removeEmptyColumns":
            return removeColumns(working, findEmptyColumnIds(working));

        case "handleOutliers":
            return applyHandleOutliers(working, step);

        case "findReplace":
            return applyFindReplace(working, step);

        case "trimSpaces":
            return mapCells(working, step.colIds, value => normalizeSpaces(value));

        case "standardizeText":
            return applyStandardizeText(working, step);

        // Several steps that should count as ONE undo
        case "batch":
            return step.steps.reduce((current, inner) => applyStep(current, inner), working);

        default:
            return working;
    }
}

// ---------- Looking for problems (used for the counts on the buttons) ----------

function findEmptyColumnIds(working) {

    if (working.rows.length === 0) return [];

    return working.columns
        .filter(column => working.rows.every(row => isMissingValue(row.cells[column.id])))
        .map(column => column.id);
}

export function analyzeWorkingCopy(working) {

    // Duplicate rows (same rule as the profiler: identical in every column)
    const seen = new Set();
    let duplicateRows = 0;

    working.rows.forEach(row => {

        const key = rowKey(working, row);

        if (seen.has(key)) {
            duplicateRows++;
        } else {
            seen.add(key);
        }
    });

    const missingColumns = [];
    const outlierColumns = [];
    const inconsistentColumns = [];
    const columnInfo = {};
    let missingCells = 0;
    let whitespaceCells = 0;
    let outlierCells = 0;

    working.columns.forEach(column => {

        let missing = 0;

        working.rows.forEach(row => {

            const value = row.cells[column.id];

            if (value !== normalizeSpaces(value)) whitespaceCells++;
            if (isMissingValue(value)) missing++;
        });

        const numbers = getNumbers(working, column.id);
        const numeric = numbers !== null;

        columnInfo[column.id] = { numeric, missing };

        // Text that is written in different ways ("chennai", "Chennai ", "CHENNAI")
        if (!numeric) {

            const groups = new Map();

            working.rows.forEach(row => {

                const value = row.cells[column.id];

                if (isMissingValue(value)) return;

                const key = normalizeSpaces(value).toLowerCase();

                if (!groups.has(key)) groups.set(key, new Set());
                groups.get(key).add(value);
            });

            const count = [...groups.values()].filter(variants => variants.size > 1).length;

            if (count > 0) {
                inconsistentColumns.push({ colId: column.id, name: column.name, count });
            }
        }

        // A column with NO values at all is a different problem ("remove it"), exactly like on the
        // Findings page, so it is not offered for filling in.
        const completelyEmpty = working.rows.length > 0 && missing === working.rows.length;

        if (missing > 0 && !completelyEmpty) {
            missingColumns.push({ colId: column.id, name: column.name, count: missing });
            missingCells += missing;
        }

        if (numeric) {

            const bounds = getBounds(working, column.id);

            if (bounds !== null) {

                const count = numbers.filter(n => n < bounds.lower || n > bounds.upper).length;

                if (count > 0) {
                    outlierColumns.push({ colId: column.id, name: column.name, count });
                    outlierCells += count;
                }
            }
        }
    });

    const emptyColumns = findEmptyColumnIds(working).map(colId => ({
        colId,
        name: working.columns.find(column => column.id === colId).name
    }));

    return {
        totalRows: working.rows.length,
        duplicateRows,
        missingColumns,
        missingCells,
        emptyColumns,
        outlierColumns,
        outlierCells,
        inconsistentColumns,
        whitespaceCells,
        columnInfo
    };
}

// Compares two working copies: how many rows/columns disappeared and how many cells changed.
// Used for the "This will..." preview before the user applies an operation.
export function summarizeChange(before, after) {

    const beforeRows = new Map(before.rows.map(row => [row.id, row]));

    let cellsChanged = 0;

    after.rows.forEach(row => {

        const old = beforeRows.get(row.id);

        if (old === undefined || old === row) return;

        after.columns.forEach(column => {
            if (column.id in old.cells && old.cells[column.id] !== row.cells[column.id]) {
                cellsChanged++;
            }
        });
    });

    return {
        rowsRemoved: before.rows.length - after.rows.length,
        columnsRemoved: before.columns.length - after.columns.length,
        cellsChanged
    };
}

// ---------- Highlighting what the user changed ----------

export function createChangeLookup(baseline) {

    return {
        rows: new Map(baseline.rows.map(row => [row.id, row])),
        colIds: new Set(baseline.columns.map(column => column.id))
    };
}

// "same" | "changed" | "new"
export function getCellStatus(lookup, rowId, colId, value) {

    const baseRow = lookup.rows.get(rowId);

    if (baseRow === undefined || !(colId in baseRow.cells)) return "new";

    return baseRow.cells[colId] !== value ? "changed" : "same";
}