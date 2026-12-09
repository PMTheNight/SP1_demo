import { storage } from '../services/storage.js';
import { translations } from './translations.js';
export function getText(key) {
    const language = storage.getItem("smartbike-language") || "en";
    return (translations[language] || translations.en)[key]
        ?? translations.en[key]
        ?? key;
}

export function applyLanguage(language) {
    const selected = translations[language] ? language : "en";
    document.documentElement.lang = selected;
    storage.setItem("smartbike-language", selected);

    // Translation markers are only on visible labels, not icon elements.
    document.querySelectorAll("[data-i18n]").forEach(element => {
        const key = element.dataset.i18n;
        const translation = translations[selected][key] ?? translations.en[key];

        if (translation !== undefined) {
            element.textContent = translation;
        }
    });

    // Preserve the existing placeholder translation support.
    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {
        const key = element.dataset.i18nPlaceholder;
        const translation = translations[selected][key] ?? translations.en[key];

        if (translation !== undefined) {
            element.placeholder = translation;
        }
    });

    document.querySelectorAll('input[name="language"]').forEach(input => {
        input.checked = input.value === selected;
    });

    // Dynamic button text needs updating separately after changing language.
    document.dispatchEvent(new Event("languagechange"));
}
