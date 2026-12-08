// ui/navigation.js
// Sidebar open/close and switching between views (Datasets, Overview, ...).

import {
    menuBtn,
    sidebar,
    sidebarBackdrop,
    appViews,
    navLinks
} from "../dom.js";

function closeSidebar() {

    if (!sidebar || !sidebarBackdrop || !menuBtn) {
        return;
    }

    sidebar.classList.remove("show");
    sidebarBackdrop.classList.remove("show");

    document.body.classList.remove("menu-open");

    menuBtn.setAttribute("aria-expanded", "false");
}

function initSidebar() {

    if (!menuBtn || !sidebar || !sidebarBackdrop) {
        return;
    }

    // Open or close sidebar
    menuBtn.addEventListener("click", function () {

        const isOpen = sidebar.classList.toggle("show");

        sidebarBackdrop.classList.toggle("show", isOpen);

        document.body.classList.toggle("menu-open", isOpen);

        menuBtn.setAttribute("aria-expanded", String(isOpen));
    });

    // Close when backdrop is clicked
    sidebarBackdrop.addEventListener("click", closeSidebar);

    // Close after clicking a navigation link
    navLinks.forEach(link => {
        link.addEventListener("click", closeSidebar);
    });

    // Close when Escape is pressed
    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {
            closeSidebar();
        }
    });
}

export function showView(viewId) {

    appViews.forEach(view => {
        view.classList.toggle("active", view.id === viewId);
    });

    navLinks.forEach(link => {
        link.classList.toggle(
            "active",
            link.getAttribute("href") === `#${viewId}`
        );
    });
}

export function initNavigation() {

    initSidebar();

    navLinks.forEach(link => {

        const targetId = link.getAttribute("href").slice(1);

        // Ignore links that don't point to an existing view
        if (!document.getElementById(targetId)) {
            return;
        }

        link.addEventListener("click", function (event) {

            event.preventDefault();

            showView(targetId);
        });
    });

    showView("datasetsSection");
}