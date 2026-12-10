// ui/workspace.js
// "Show whatever dataset is currently selected" in every view at once.
// Anything that changes the selection (click, delete, import, dropdown) calls this.

import { getSelectedDataset } from "../state.js";
import { profileDataset } from "../profiler.js";

import { datasetPreview, datasetInfo, columnProfiles } from "../dom.js";
import { renderDatasetPreview } from "./preview.js";
import { renderDataProfile } from "./profile.js";
import { renderOverview, resetOverview } from "./overview.js";
import { renderFindings, resetFindings } from "./findings.js";
import { renderCleaning, clearCleaningView } from "./cleaning.js";
import { renderVisualization, clearVisualizationView } from "./visualization.js";

export function renderSelectedDataset() {

    const dataset = getSelectedDataset();

    // Nothing selected: show the empty states
    if (!dataset) {

        datasetPreview.innerHTML =
            "<p class=\"empty-state\">Select a dataset to preview its contents.</p>";

        datasetInfo.innerHTML =
            "<p class=\"empty-state\">Select a dataset to view its profile.</p>";

        columnProfiles.innerHTML = "";

        resetOverview();
        resetFindings();
        clearCleaningView();
        clearVisualizationView();
        return;
    }

    // Something selected: calculate the profile ONCE, then give it to each view
    const profile = profileDataset(dataset);

    renderDatasetPreview(dataset);
    renderDataProfile(dataset, profile);
    renderOverview(profile, dataset);
    renderFindings(profile);
    renderCleaning(dataset);
    renderVisualization(dataset);
}