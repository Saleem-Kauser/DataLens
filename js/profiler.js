// profiler.js
// Takes a dataset and calculates its profile (stats per column, duplicates).
// Pure logic: it returns data, and never draws anything on the page.

import {
    medianFind,
    findMode,
    findLowestFrequency,
    isValidDate,
    dateToTimestamp,
    isMissingValue
} from "./stats.js";

export function profileDataset(dataset) {

    const columnProfiles = dataset.headers.map((header, columnIndex) => {

        let columnFrequency = new Map();

        let missingValues = 0;

        let type = [];

        let columnValues = [];

        let uniqueValues = new Set();

        dataset.rows.forEach(row => {

            const value = row[columnIndex];

            if (isMissingValue(value)) {
                missingValues++;
            }
            else {
                type.push(Number(value));

                columnFrequency.set(
                    value,
                    (columnFrequency.get(value) ?? 0) + 1
                );

                uniqueValues.add(value);
            }

            columnValues.push(row[columnIndex]);

        });

        const nonMissingValues = dataset.rows.length - missingValues;

        const missingPercentage = dataset.rows.length === 0
            ? 0
            : (missingValues / dataset.rows.length) * 100;

        const headerType = type.length === 0
            ? "empty"
            : type.every(value => Number.isFinite(value))
                ? "number"
                : columnValues.filter(value => !isMissingValue(value))
                              .every(value => value.toLowerCase() === "true" || value.toLowerCase() === "false")
                              ? "boolean"
                              : columnValues.filter(value => !isMissingValue(value))
                                .every(value => isValidDate(value))
                                ? "date"
                                : "text";

        let maximum = null;
        let minimum = null;
        let sum = null;
        let average = null;
        let median = null;
        let standardDeviation = null;
        let outliers = null;
        let Q1 = null;
        let Q2 = null;
        let Q3 = null;
        let IQR = null;
        let lowerBound = null;
        let upperBound = null;
        let earliestDate = null;
        let latestDate = null;
        let dateRangeDays = null;

        if (headerType === "number") {

            const numericValues = type.filter(value => Number.isFinite(value));

            minimum = Math.min(...numericValues);

            maximum = Math.max(...numericValues);

            sum = numericValues.reduce((total, current) => total + current, 0);

            average = sum / numericValues.length;

            const sortedValues = [...numericValues].sort((a, b) => a - b);

            const medianObj = medianFind(sortedValues);

            median = Q2 = medianObj.median;

            const sortedValuesMid = medianObj.mid;

            const squaredDifferences = numericValues.map(value =>
                (value - average) ** 2
            );

            const squaredDifferencesAvg = squaredDifferences.reduce((total, current) => total + current, 0) / squaredDifferences.length;

            standardDeviation = Math.sqrt(squaredDifferencesAvg);

            if (sortedValues.length >= 4) {

                let lowerHalf = null;
                let upperHalf = null;

                if (medianObj.size === "odd") {
                    lowerHalf = sortedValues.slice(0, sortedValuesMid);
                    upperHalf = sortedValues.slice(sortedValuesMid + 1);
                }
                else {
                    lowerHalf = sortedValues.slice(0, sortedValuesMid + 1);
                    upperHalf = sortedValues.slice(sortedValuesMid + 1);
                }

                Q1 = medianFind(lowerHalf).median;

                Q3 = medianFind(upperHalf).median;

                IQR = Q3 - Q1;

                lowerBound = Q1 - (1.5 * IQR);

                upperBound = Q3 + (1.5 * IQR);

                outliers = sortedValues.filter(value => value < lowerBound || value > upperBound);

            }

        }

        if (headerType === "date") {

            const dateTimestamps = columnValues
                .filter(value => !isMissingValue(value))
                .map(dateToTimestamp);

            const earliestTimestamp = dateTimestamps.reduce(
                (earliest, current) => Math.min(earliest, current)
            );

            const latestTimestamp = dateTimestamps.reduce(
                (latest, current) => Math.max(latest, current)
            );

            dateRangeDays = (latestTimestamp - earliestTimestamp) / 86400000;

            earliestDate = new Date(earliestTimestamp)
                .toISOString().slice(0, 10);

            latestDate = new Date(latestTimestamp)
                .toISOString().slice(0, 10);
        }

        const modes = findMode(columnFrequency);
        const lowestFrequency = findLowestFrequency(columnFrequency);

        return {
            name: header,
            missingValues: missingValues,
            nonMissingValues: nonMissingValues,
            missingPercentage: Number(missingPercentage.toFixed(2)),
            uniqueValues: uniqueValues.size,
            headerType: headerType,
            maximum: maximum,
            minimum: minimum,
            sum: sum,
            average: average,
            median: median,
            standardDeviation: standardDeviation,
            outliers: outliers,
            Q1: Q1,
            Q2: Q2,
            Q3: Q3,
            IQR: IQR,
            lowerBound: lowerBound,
            upperBound: upperBound,
            columnFrequency,
            modes,
            lowestFrequency,
            earliestDate,
            latestDate,
            dateRangeDays
        };

    });

    // Find duplicate rows
    const rowOccurrences = new Map();

    dataset.rows.forEach((row, index) => {

        const rowKey = JSON.stringify(row);

        if (!rowOccurrences.has(rowKey)) {
            rowOccurrences.set(rowKey, []);
        }

        rowOccurrences.get(rowKey).push(index + 1);

    });

    const duplicateRowDetails = [];

    rowOccurrences.forEach(rowNumbers => {

        if (rowNumbers.length > 1) {

            duplicateRowDetails.push({
                originalRow: rowNumbers[0],
                duplicateRows: rowNumbers.slice(1)
            });

        }

    });

    const uniqueRows = new Set(
        dataset.rows.map(row => JSON.stringify(row))
    );

    const duplicateRows = dataset.rows.length - uniqueRows.size;

    return {
        totalRows: dataset.rows.length,
        totalColumns: dataset.headers.length,
        columns: columnProfiles,
        duplicateRows: duplicateRows,
        duplicateRowDetails: duplicateRowDetails
    };
}