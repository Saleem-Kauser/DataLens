// main.js
// The entry point: the only file the HTML loads.
// It doesn't contain logic. It just starts each part of the app.

import { initNavigation } from "./ui/navigation.js";
import { initDatasetList, renderDatasets } from "./ui/datasets.js";
import { renderSelectedDataset } from "./ui/workspace.js";
import { initImporter } from "./importer.js";
import { initCleaning } from "./ui/cleaning.js";
import { initVisualization } from "./ui/visualization.js";

// 1. Attach event listeners (once)
initNavigation();
initDatasetList();
initImporter();
initCleaning();
initVisualization();

// 2. Draw what's already saved in the browser
renderDatasets();
renderSelectedDataset();