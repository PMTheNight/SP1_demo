import { storage } from '../services/storage.js';
export function applyTheme(theme) {
    const selected = theme === "dark" ? "dark" : "light";

    document.documentElement.classList.toggle(
        "dark-mode",
        selected === "dark"
    );

    storage.setItem("smartbike-theme", selected);

    document.querySelectorAll('input[name="theme"]').forEach(input => {
        input.checked = input.value === selected;
    });
}
