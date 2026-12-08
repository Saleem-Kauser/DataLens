// ui/overview.js
// Draws the Overview cards.

import {
    overviewTotalRows,
    overviewTotalColumns,
    overviewMissingPercentage,
    overviewMissingDetails,
    overviewDuplicateDetails,
    overviewColumnsWithMissing,
    overviewDatasetName,
    overviewDatasetMetadata
} from "../dom.js";

export function renderOverview(profile, dataset) {

    const totalMissingValues = profile.columns.reduce(
        (total, column) => total + column.missingValues,
        0
    );

    const totalCells = profile.totalRows * profile.totalColumns;

    const totalMissingValuePercentage = totalCells === 0
        ? 0
        : (totalMissingValues / totalCells) * 100;

    const columnsWithMissing = profile.columns.filter(
        column => column.missingValues > 0
    ).length;

    const fileSize = (dataset.fileSize / 1024).toFixed(2);

    const importedDate = new Date(dataset.importedAt).toLocaleDateString();

    // 1. Update text content
    overviewTotalRows.textContent = profile.totalRows;
    overviewTotalColumns.textContent = profile.totalColumns;
    overviewMissingPercentage.textContent =
        `${totalMissingValuePercentage.toFixed(2)}%`;

    overviewMissingDetails.textContent =
        `${totalMissingValues} missing values`;

    overviewDuplicateDetails.textContent = profile.duplicateRows;

    overviewColumnsWithMissing.textContent = columnsWithMissing;

    overviewDatasetName.textContent = dataset.name;

    overviewDatasetMetadata.textContent =
        `Size: ${fileSize} KB | ` +
        `Imported: ${importedDate}`;

    // 2. Dynamic status styling
    const missingCard = overviewMissingPercentage.closest(".card");
    const duplicateCard = overviewDuplicateDetails.closest(".card");
    const missingColsCard = overviewColumnsWithMissing.closest(".card");

    missingCard.classList.toggle("status-warning", totalMissingValues > 0);
    missingCard.classList.toggle("status-success", totalMissingValues === 0);

    duplicateCard.classList.toggle("status-warning", profile.duplicateRows > 0);
    duplicateCard.classList.toggle("status-success", profile.duplicateRows === 0);

    missingColsCard.classList.toggle("status-warning", columnsWithMissing > 0);
}

export function resetOverview() {

    overviewTotalRows.textContent = "0";
    overviewTotalColumns.textContent = "0";

    overviewMissingPercentage.textContent = "0%";
    overviewMissingDetails.textContent = "0 missing values";

    overviewDuplicateDetails.textContent = "0";
    overviewColumnsWithMissing.textContent = "0";

    overviewDatasetName.textContent = "No dataset selected";
    overviewDatasetMetadata.textContent = "—";

    // Clear any status colors
    document.querySelectorAll(".dashboard .card").forEach(card => {
        card.classList.remove("status-warning", "status-success");
    });
}