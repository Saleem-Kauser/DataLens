// stats.js
// Small helper functions for statistics, dates and missing values.
// Pure logic: no "document", no imports needed.

export function medianFind(sortedValues) {

    if (sortedValues.length === 0) {
        return {
            median: null,
            mid: null,
            size: "empty"
        };
    }

    const len = sortedValues.length;
    const mid = Math.floor(len / 2);

    const median = len % 2 !== 0
        ? sortedValues[mid]
        : (sortedValues[mid - 1] + sortedValues[mid]) / 2;

    return {
        median,
        mid: len % 2 !== 0 ? mid : mid - 1,
        size: len % 2 !== 0 ? "odd" : "even"
    };
}

export function findMode(columnFrequency) {

    if (columnFrequency.size === 0) {
        return null;
    }

    let maxCount = 0;
    let modes = [];

    for (const [value, count] of columnFrequency) {

        if (count > maxCount) {
            maxCount = count;
            modes = [value];
        }
        else if (count === maxCount) {
            modes.push(value);
        }
    }

    if (maxCount === 1) {
        return null;
    }

    return modes;
}

export function findLowestFrequency(columnFrequency) {

    if (columnFrequency.size === 0) {
        return null;
    }

    let minvalue = Number.MAX_SAFE_INTEGER;
    let leastFrequent = [];

    for (const [value, count] of columnFrequency) {

        if (count < minvalue) {
            minvalue = count;
            leastFrequent = [value];
        }
        else if (count === minvalue) {
            leastFrequent.push(value);
        }
    }

    if (leastFrequent.length === columnFrequency.size) {
        return null;
    }

    return leastFrequent;
}

export function isValidDate(value) {

    let year, month, day;

    // YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        [year, month, day] = value.split("-").map(Number);
    }

    // DD-MM-YYYY
    else if (/^\d{2}-\d{2}-\d{4}$/.test(value)) {
        [day, month, year] = value.split("-").map(Number);
    }

    else {
        return false;
    }

    const date = new Date(Date.UTC(year, month - 1, day));

    return date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;
}

export function dateToTimestamp(value) {

    let year, month, day;

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        [year, month, day] = value.split("-").map(Number);
    } else {
        [day, month, year] = value.split("-").map(Number);
    }

    const date = new Date(0);

    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(0, 0, 0, 0);

    return date.getTime();
}

export function isMissingValue(value) {

    const missingMarkers = [
        "",
        "NA",
        "N/A",
        "NULL",
        "NAN",
        "NOT AVAILABLE"
    ];

    return value === undefined ||
        value === null ||
        missingMarkers.includes(String(value).trim().toUpperCase());
}

// Returns { Q1, Q3, IQR, lowerBound, upperBound } for a SORTED array of numbers,
// or null when there are fewer than 4 values. Same rule profiler.js uses for outliers.
export function getOutlierBounds(sortedValues) {

    if (sortedValues.length < 4) {
        return null;
    }

    const medianObj = medianFind(sortedValues);
    const mid = medianObj.mid;

    const lowerHalf = medianObj.size === "odd"
        ? sortedValues.slice(0, mid)
        : sortedValues.slice(0, mid + 1);

    const upperHalf = sortedValues.slice(mid + 1);

    const Q1 = medianFind(lowerHalf).median;
    const Q3 = medianFind(upperHalf).median;
    const IQR = Q3 - Q1;

    return {
        Q1,
        Q3,
        IQR,
        lowerBound: Q1 - 1.5 * IQR,
        upperBound: Q3 + 1.5 * IQR
    };
}