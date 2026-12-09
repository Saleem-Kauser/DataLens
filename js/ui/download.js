// ui/download.js
// Saving the cleaned data as a CSV file or a PDF table.

import { toCSV } from "../exporter.js";
import { plural } from "./helpers.js";

// The PDF libraries are only downloaded the first time someone clicks "Export PDF".
const JSPDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const AUTOTABLE_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js";

function baseName(datasetName) {

    const name = datasetName
        .replace(/\.csv$/i, "")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .trim();

    return name || "dataset";
}

// Make the browser save a file: put the data in a Blob, click a temporary link.
function triggerDownload(blob, filename) {

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCSV(dataset, datasetName) {

    if (dataset.headers.length === 0) {
        alert("There is nothing to export: the table has no columns.");
        return;
    }

    // The \uFEFF at the start makes Excel read non-English characters correctly.
    const blob = new Blob(["\uFEFF" + toCSV(dataset)], { type: "text/csv;charset=utf-8" });

    triggerDownload(blob, `${baseName(datasetName)}-cleaned.csv`);
}

function loadScript(url) {

    return new Promise((resolve, reject) => {

        const script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Could not load ${url}`));

        document.head.appendChild(script);
    });
}

async function ensurePdfLibraries() {

    if (!window.jspdf) {
        await loadScript(JSPDF_URL);
    }

    if (typeof window.jspdf.jsPDF.API.autoTable !== "function") {
        await loadScript(AUTOTABLE_URL);
    }
}

export async function downloadPDF(dataset, { name, changes }) {

    if (dataset.headers.length === 0) {
        alert("There is nothing to export: the table has no columns.");
        return;
    }

    const columnCount = dataset.headers.length;

    if (dataset.rows.length > 2000 || columnCount > 14) {

        const proceed = confirm(
            `This table has ${plural(dataset.rows.length, "row")} and ${plural(columnCount, "column")}. ` +
            `The PDF may be large or hard to read. A CSV is better for big tables.\n\nCreate the PDF anyway?`
        );

        if (!proceed) return;
    }

    await ensurePdfLibraries();

    const { jsPDF } = window.jspdf;

    // Wide tables need a landscape page
    const doc = new jsPDF({
        orientation: columnCount > 5 ? "landscape" : "portrait",
        unit: "pt",
        format: "a4"
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    doc.setFontSize(16);
    doc.setTextColor(30, 41, 59);
    doc.text(`Cleaned data: ${name}`, 40, 44);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
        `${plural(dataset.rows.length, "row")} × ${plural(columnCount, "column")}  ·  ` +
        `${plural(changes, "change")} applied  ·  ${new Date().toLocaleDateString()}`,
        40,
        62
    );

    // The more columns, the smaller the text
    const fontSize = columnCount <= 6 ? 10 : columnCount <= 10 ? 8 : columnCount <= 16 ? 6.5 : 5.5;

    doc.autoTable({
        startY: 78,
        head: [dataset.headers],
        body: dataset.rows,
        theme: "striped",
        showHead: "everyPage",          // repeat the header row on every page
        margin: { left: 40, right: 40, bottom: 44 },
        styles: { fontSize, cellPadding: 4, overflow: "linebreak", textColor: [30, 41, 59] },
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
        alternateRowStyles: { fillColor: [241, 245, 249] }
    });

    // Page numbers (added at the end, when we know the total)
    const pages = doc.getNumberOfPages();

    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`Page ${page} of ${pages}`, pageWidth - 40, pageHeight - 20, { align: "right" });
    }

    doc.save(`${baseName(name)}-cleaned.pdf`);
}