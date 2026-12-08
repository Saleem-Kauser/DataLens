// dom.js
// Every document.getElementById(...) lives here.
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