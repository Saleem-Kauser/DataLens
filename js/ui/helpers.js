// ui/helpers.js
// Small helpers shared by the ui files.

// Create an element, give it a class and some text, in one line.
export function createEl(tag, className, text) {

    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;

    return element;
}

export function plural(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}