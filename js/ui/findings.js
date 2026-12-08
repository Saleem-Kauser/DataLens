// ui/findings.js
// Draws the Findings view: a summary bar with filter buttons, then one card per finding.

import { findingsSummary, findingsList } from "../dom.js";
import { generateFindings, summarizeFindings } from "../findings.js";

// Private state of this file. Nobody else needs it, so it is not exported.
let currentFindings = [];
let activeFilter = "all";

// Small helper: create an element, give it a class and some text.
function createEl(tag, className, text) {

    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;

    return element;
}

function createFindingCard(finding) {

    const card = createEl("div", `finding finding-${finding.severity}`);

    const header = createEl("div", "finding-header");
    header.append(createEl("span", "finding-badge", finding.severity));

    if (finding.column) {
        header.append(createEl("span", "finding-column", finding.column));
    }

    card.append(
        header,
        createEl("h3", "finding-title", finding.title),
        createEl("p", "finding-description", finding.description),
        createEl("p", "finding-evidence", finding.evidence),
        createEl("p", "finding-suggestion", `Suggestion: ${finding.suggestion}`)
    );

    return card;
}

function createFilterBar() {

    const counts = summarizeFindings(currentFindings);

    const bar = createEl("div", "findings-bar");

    const filters = [
        ["all", "All", counts.total],
        ["critical", "Critical", counts.critical],
        ["warning", "Warnings", counts.warning],
        ["info", "Info", counts.info]
    ];

    filters.forEach(([key, label, count]) => {

        // Hide filters that would show nothing (but always keep "All").
        if (count === 0 && key !== "all") return;

        const button = createEl("button", `filter-chip chip-${key}`, `${label} (${count})`);
        button.type = "button";
        button.classList.toggle("active", activeFilter === key);

        button.addEventListener("click", function () {
            activeFilter = key;
            drawFindings();          // redraw from the stored findings. No need to recalculate.
        });

        bar.appendChild(button);
    });

    return bar;
}

function drawFindings() {

    findingsSummary.innerHTML = "";
    findingsList.innerHTML = "";

    // Nothing wrong: show a friendly message
    if (currentFindings.length === 0) {
        findingsSummary.appendChild(
            createEl("p", "findings-success", "No issues found in this dataset.")
        );
        return;
    }

    findingsSummary.appendChild(createFilterBar());

    const visibleFindings = activeFilter === "all"
        ? currentFindings
        : currentFindings.filter(finding => finding.severity === activeFilter);

    visibleFindings.forEach(finding => {
        findingsList.appendChild(createFindingCard(finding));
    });
}

// Called by workspace.js whenever a dataset is shown.
export function renderFindings(profile) {

    currentFindings = generateFindings(profile);
    activeFilter = "all";

    drawFindings();
}

export function resetFindings() {

    currentFindings = [];
    activeFilter = "all";

    findingsSummary.innerHTML = "<p class=\"empty-state\">Select a dataset to discover findings.</p>";
    findingsList.innerHTML = "";
}