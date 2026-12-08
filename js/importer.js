// importer.js
// Handles choosing a CSV file: validate -> read -> parse -> save -> show.

import { csvFile } from "./dom.js";
import { parseCSV, isDuplicateDataset } from "./csv.js";
import { getDatasets, addDataset, selectDataset } from "./state.js";
import { renderDatasets } from "./ui/datasets.js";
import { renderSelectedDataset } from "./ui/workspace.js";

export function initImporter() {

    if (!csvFile) {
        return;
    }

    csvFile.addEventListener("change", function () {

        const file = csvFile.files[0];

        if (!file) {
            return;
        }

        // Validate file type
        if (!file.name.toLowerCase().endsWith(".csv")) {

            alert("Please select a CSV file.");
            csvFile.value = "";
            return;
        }

        // Validate file size (maximum 5 MB)
        const maxSize = 5 * 1024 * 1024;

        if (file.size > maxSize) {

            alert("File size must be less than 5 MB.");
            csvFile.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onerror = function () {

            alert("Unable to read the selected file.");
            csvFile.value = "";
        };

        // Process the CSV after reading
        reader.onload = function (event) {

            const fileContent = event.target.result;
            let result;

            try {
                result = parseCSV(fileContent);
            }
            catch (error) {

                alert(error.message);
                csvFile.value = "";
                return;
            }

            if (result === null) {

                alert("The selected CSV file is empty.");
                csvFile.value = "";
                return;
            }

            if (isDuplicateDataset(getDatasets(), result.headers, result.rows)) {

                alert("This dataset has already been imported");
                csvFile.value = "";
                return;
            }

            // Create a dataset object
            const dataset = {
                id: crypto.randomUUID(),
                name: file.name,
                headers: result.headers,
                rows: result.rows,
                importedAt: new Date().toISOString(),
                fileSize: file.size
            };

            // Store it, select it, show it
            addDataset(dataset);
            selectDataset(dataset.id);

            renderDatasets();
            renderSelectedDataset();

            // Allow the same file to be selected again
            csvFile.value = "";

            let skippedDetails = "";

            for (const invalidRow of result.invalidRows) {
                skippedDetails +=
                    `\nRecord ${invalidRow.rowNumber}: ` +
                    `Expected ${invalidRow.expectedColumns} columns, ` +
                    `found ${invalidRow.actualColumns}.`;
            }

            alert(
                `Import completed!\n\n` +
                `Columns detected: ${result.headers.length}\n` +
                `Total rows: ${result.totalRows}\n` +
                `Successfully imported: ${result.validRows}\n` +
                `Skipped rows: ${result.invalidRows.length}\n` +
                skippedDetails
            );
        };

        reader.readAsText(file);
    });
}