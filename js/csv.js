// csv.js
// Pure logic: text in, data out. It never touches the page (no "document").

export function parseCSV(fileContent) {

    if (fileContent.trim() === "") {
        return null;
    }

    // Remove UTF-8 BOM if present
    fileContent = fileContent.replace(/^\uFEFF/, "");

    const rows = [];
    let row = [];
    let value = "";

    let insideQuotes = false;
    let quoteClosed = false;

    for (let i = 0; i < fileContent.length; i++) {

        const char = fileContent[i];
        const nextChar = fileContent[i + 1];

        // Handle quotation marks
        if (char === '"') {

            // Escaped quotation mark
            if (insideQuotes && nextChar === '"') {
                value += '"';
                i++;
            }

            // Closing quotation mark
            else if (insideQuotes) {
                insideQuotes = false;
                quoteClosed = true;
            }

            // Opening quotation mark
            else if (value === "" && !quoteClosed) {
                insideQuotes = true;
            }

            else {
                throw new Error("Invalid quotation marks in CSV.");
            }
        }

        // Handle commas
        else if (char === "," && !insideQuotes) {

            row.push(value);
            value = "";
            quoteClosed = false;
        }

        // Handle new lines
        else if ((char === "\n" || char === "\r") && !insideQuotes) {

            // Handle Windows CRLF line endings
            if (char === "\r" && nextChar === "\n") {
                i++;
            }

            row.push(value);

            // Ignore completely empty lines
            if (row.some(cell => cell.trim() !== "")) {
                rows.push(row);
            }

            row = [];
            value = "";
            quoteClosed = false;
        }

        // Handle other characters
        else {

            if (quoteClosed && char !== " " && char !== "\t") {
                throw new Error("Unexpected character after closing quotation mark.");
            }

            if (!quoteClosed) {
                value += char;
            }
        }
    }

    // Check for unfinished quotation marks
    if (insideQuotes) {
        throw new Error("Unclosed quotation mark in CSV.");
    }

    // Add the final row if it contains data
    row.push(value);

    if (row.some(cell => cell.trim() !== "")) {
        rows.push(row);
    }

    if (rows.length === 0) {
        return null;
    }

    // Extract headers
    const headers = rows[0].map(header => header.trim());

    // Extract valid data rows
    const dataRows = [];
    const invalidRows = [];

    for (let i = 1; i < rows.length; i++) {

        if (rows[i].length !== headers.length) {

            invalidRows.push({
                rowNumber: i,
                expectedColumns: headers.length,
                actualColumns: rows[i].length
            });

            continue;
        }

        dataRows.push(rows[i]);
    }

    return {
        headers,
        rows: dataRows,
        totalRows: rows.length - 1,
        validRows: dataRows.length,
        invalidRows: invalidRows
    };
}

// The list of existing datasets is passed IN as a parameter,
// so this file doesn't need to know where the datasets are stored.
export function isDuplicateDataset(existingDatasets, headers, rows) {

    return existingDatasets.some(dataset => {

        const sameHeaders =
            JSON.stringify(dataset.headers) === JSON.stringify(headers);

        const sameRows =
            JSON.stringify(dataset.rows) === JSON.stringify(rows);

        return sameHeaders && sameRows;
    });
}