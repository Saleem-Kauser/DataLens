// exporter.js
// Pure logic: turns a dataset ({ headers, rows }) into CSV text.
// It is the reverse of parseCSV in csv.js.

function escapeCell(value) {

    const text = String(value ?? "");

    // Wrap in quotes when the value contains a comma, a quote, a line break,
    // or spaces at the start/end (so they survive being read back in).
    const needsQuotes = /[",\r\n]/.test(text) || text !== text.trim();

    return needsQuotes
        ? `"${text.replace(/"/g, '""')}"`
        : text;
}

export function toCSV(dataset) {

    const lines = [dataset.headers, ...dataset.rows].map(row =>
        row.map(escapeCell).join(",")
    );

    return lines.join("\r\n") + "\r\n";
}