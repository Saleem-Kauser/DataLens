// dom.js
// Every document.getElementById(...) lives here, once.
// Other files import the elements they need.

// Datasets view
export const csvFile = document.getElementById("csvFile");
export const datasetList = document.getElementById("datasetList");
export const datasetCount = document.getElementById("datasetCount");
export const datasetPreview = document.getElementById("datasetPreview");
export const toggleDatasetListBtn = document.getElementById("toggleDatasetListBtn");
export const activeDatasetSelect = document.getElementById("activeDatasetSelect");

// Overview view
export const overviewTotalRows = document.getElementById("overviewTotalRows");
export const overviewTotalColumns = document.getElementById("overviewTotalColumns");
export const overviewMissingPercentage = document.getElementById("overviewMissingPercentage");
export const overviewMissingDetails = document.getElementById("overviewMissingDetails");
export const overviewDuplicateDetails = document.getElementById("overviewDuplicateDetails");
export const overviewColumnsWithMissing = document.getElementById("overviewColumnsWithMissing");
export const overviewDatasetName = document.getElementById("overviewDatasetName");
export const overviewDatasetMetadata = document.getElementById("overviewDatasetMetadata");

// Data profile view
export const profileContent = document.getElementById("profileContent");
export const datasetInfo = document.getElementById("datasetInfo");
export const columnProfiles = document.getElementById("columnProfiles");

// Findings view
export const findingsSummary = document.getElementById("findingsSummary");
export const findingsList = document.getElementById("findingsList");

// Navigation / sidebar
export const menuBtn = document.getElementById("menuBtn");   // was called "menu" before
export const sidebar = document.getElementById("sidebar");
export const sidebarBackdrop = document.getElementById("sidebarBackdrop");
export const appViews = document.querySelectorAll(".app-view");
export const navLinks = document.querySelectorAll("nav a");

// Data Cleaning view
export const cleaningEmpty = document.getElementById("cleaningEmpty");
export const cleaningContent = document.getElementById("cleaningContent");
export const cleaningStatus = document.getElementById("cleaningStatus");
export const cleaningTableWrap = document.getElementById("cleaningTableWrap");
export const cleaningPagination = document.getElementById("cleaningPagination");
export const addRowBtn = document.getElementById("addRowBtn");
export const addColumnBtn = document.getElementById("addColumnBtn");
export const deleteSelectedBtn = document.getElementById("deleteSelectedBtn");
export const undoBtn = document.getElementById("undoBtn");
export const redoBtn = document.getElementById("redoBtn");
export const exportCsvBtn = document.getElementById("exportCsvBtn");
export const exportPdfBtn = document.getElementById("exportPdfBtn");
export const cleanupOperations = document.getElementById("cleanupOperations");
export const cleanupForm = document.getElementById("cleanupForm");
export const cleanupHistory = document.getElementById("cleanupHistory");

// Visualizations view
export const vizEmpty = document.getElementById("vizEmpty");
export const vizContent = document.getElementById("vizContent");
export const vizStatus = document.getElementById("vizStatus");
export const vizChartType = document.getElementById("vizChartType");
export const vizXAxis = document.getElementById("vizXAxis");
export const vizAgg = document.getElementById("vizAgg");
export const vizYAxisField = document.getElementById("vizYAxisField");
export const vizYAxis = document.getElementById("vizYAxis");
export const addChartBtn = document.getElementById("addChartBtn");
export const resetChartsBtn = document.getElementById("resetChartsBtn");
export const exportChartsPdfBtn = document.getElementById("exportChartsPdfBtn");
export const vizGrid = document.getElementById("vizGrid");