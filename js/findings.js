// findings.js
// Turns a profile into a ranked list of problems, each with advice.
// ---------- Small helpers ----------

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 };

// Shows at most `max` items: "1, 2, 3, 4, 5 and 45 more"
function truncateList(values, max = 5) {
    const shown = values.slice(0, max).join(", ");
    const extra = values.length - max;
    return extra > 0 ? `${shown} and ${extra} more` : shown;
}

// Every finding is created here, so they all have the same shape.
function makeFinding({ type, severity, column = null, title, description, evidence, suggestion }) {
    return { type, severity, column, title, description, evidence, suggestion };
}

// The more of a column is missing, the more serious it is.
function missingSeverity(percentage) {
    if (percentage >= 50) return "critical";
    if (percentage >= 10) return "warning";
    return "info";
}

// ---------- One small check per kind of problem ----------
// Each check receives (column, profile) and returns a finding, or null if all is fine.

function checkEmptyColumn(column, profile) {

    return makeFinding({
        type: "empty",
        severity: "warning",
        column: column.name,
        title: "Empty column",
        description: `The ${column.name} column contains no valid values.`,
        evidence: `All ${profile.totalRows} records are missing values.`,
        suggestion: "Consider removing this column."
    });
}

function checkMissingValues(column, profile) {

    if (column.missingValues === 0) return null;

    const suggestion = column.headerType === "number"
        ? "Fill the gaps with the median, or remove the affected rows."
        : "Fill the gaps with a placeholder such as \"Unknown\", or remove the affected rows.";

    return makeFinding({
        type: "missing",
        severity: missingSeverity(column.missingPercentage),
        column: column.name,
        title: "Missing values",
        description: `The ${column.name} column contains missing values.`,
        evidence: `${column.missingValues} out of ${profile.totalRows} records (${column.missingPercentage}%)`,
        suggestion
    });
}

function checkOutliers(column) {

    if (column.outliers === null || column.outliers.length === 0) return null;

    // Many outliers (more than 5% of the values) are more worrying than one or two.
    const share = (column.outliers.length / column.nonMissingValues) * 100;

    return makeFinding({
        type: "outliers",
        severity: share > 5 ? "warning" : "info",
        column: column.name,
        title: "Potential outliers",
        description: `The ${column.name} column contains unusually distant values.`,
        evidence: `${column.outliers.length} potential outlier(s): ${truncateList(column.outliers)}`,
        suggestion: "Check whether these are typing mistakes before removing them."
    });
}

function checkConstantColumn(column) {

    if (column.uniqueValues !== 1 || column.nonMissingValues < 2) return null;

    // "modes" is null when nothing repeats, so read the value from the frequency map instead.
    const onlyValue = [...column.columnFrequency.keys()][0];

    return makeFinding({
        type: "constant",
        severity: "info",
        column: column.name,
        title: "Constant column",
        description: `The ${column.name} column has the same value in every valid record.`,
        evidence: `Only one unique value found: ${onlyValue}`,
        suggestion: "A column that never changes adds no information. You can usually remove it."
    });
}

function checkNearConstant(column) {

    // Skip tiny columns, and columns already caught by the constant check.
    if (column.uniqueValues < 2 || column.nonMissingValues < 10) return null;

    const [topValue, topCount] = [...column.columnFrequency.entries()]
        .sort((a, b) => b[1] - a[1])[0];

    const share = (topCount / column.nonMissingValues) * 100;

    if (share < 95) return null;

    return makeFinding({
        type: "near-constant",
        severity: "info",
        column: column.name,
        title: "Almost constant column",
        description: `The ${column.name} column is dominated by a single value.`,
        evidence: `"${topValue}" appears in ${share.toFixed(1)}% of valid records.`,
        suggestion: "This column may not help much in analysis."
    });
}

function checkLikelyId(column) {

    if (column.headerType !== "text") return null;
    if (column.nonMissingValues < 5) return null;
    if (column.uniqueValues !== column.nonMissingValues) return null;

    return makeFinding({
        type: "likely-id",
        severity: "info",
        column: column.name,
        title: "Likely identifier column",
        description: `Every value in the ${column.name} column is unique.`,
        evidence: `${column.uniqueValues} unique values in ${column.nonMissingValues} records.`,
        suggestion: "Identifiers are useful for lookups but not for grouping or averaging."
    });
}

function checkInconsistentText(column) {

    if (column.headerType !== "text") return null;

    // Group values that are the same once trimmed and lower-cased.
    const groups = new Map();

    for (const value of column.columnFrequency.keys()) {

        const key = value.trim().toLowerCase();

        if (!groups.has(key)) {
            groups.set(key, []);
        }

        groups.get(key).push(value);
    }

    const variants = [...groups.values()].filter(group => group.length > 1);

    if (variants.length === 0) return null;

    const examples = variants
        .slice(0, 3)
        .map(group => group.map(value => JSON.stringify(value)).join(" / "))
        .join("; ");

    const more = variants.length - 3;

    return makeFinding({
        type: "inconsistent-text",
        severity: "warning",
        column: column.name,
        title: "Inconsistent text values",
        description: `The ${column.name} column writes the same value in different ways.`,
        evidence: `${examples}${more > 0 ? `; and ${more} more` : ""}`,
        suggestion: "Standardize the spelling, capitalization and spacing."
    });
}

// The list of checks that run on every column.
// To add a new check: write a function above, then add its name here.
const columnChecks = [
    checkMissingValues,
    checkOutliers,
    checkConstantColumn,
    checkNearConstant,
    checkLikelyId,
    checkInconsistentText
];

// ---------- Dataset-level check ----------

function checkDuplicateRows(profile) {

    if (profile.duplicateRows === 0) return null;

    const share = (profile.duplicateRows / profile.totalRows) * 100;

    const examples = profile.duplicateRowDetails
        .slice(0, 3)
        .map(detail => `row ${detail.originalRow} is repeated at ${truncateList(detail.duplicateRows, 3)}`)
        .join("; ");

    const more = profile.duplicateRowDetails.length - 3;

    return makeFinding({
        type: "duplicates",
        severity: share >= 20 ? "critical" : "warning",
        title: "Duplicate rows",
        description: "The dataset contains duplicate records.",
        evidence: `${profile.duplicateRows} duplicate row(s), ${share.toFixed(1)}% of the data. ` +
                  `${examples}${more > 0 ? `; and ${more} more group(s)` : ""}.`,
        suggestion: "Keep one copy of each repeated row and remove the rest."
    });
}

// ---------- Public functions ----------

export function generateFindings(profile) {

    const findings = [];

    profile.columns.forEach(column => {

        // An empty column only needs one finding. Skip the other checks for it.
        if (column.headerType === "empty") {
            findings.push(checkEmptyColumn(column, profile));
            return;
        }

        columnChecks.forEach(check => {

            const finding = check(column, profile);

            if (finding !== null) {
                findings.push(finding);
            }
        });
    });

    const duplicateFinding = checkDuplicateRows(profile);

    if (duplicateFinding !== null) {
        findings.push(duplicateFinding);
    }

    // Most serious first
    findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

    return findings;
}

// Counts per severity, for the summary bar.
export function summarizeFindings(findings) {

    const summary = { total: findings.length, critical: 0, warning: 0, info: 0 };

    findings.forEach(finding => {
        summary[finding.severity]++;
    });

    return summary;
}