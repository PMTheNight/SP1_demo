import { storage } from '../services/storage.js';
import { getText, applyLanguage } from '../shared/i18n.js';
import { applyTheme } from '../shared/theme.js';
import { initializeShared } from '../shared/init.js';

initializeShared();
function initializeSettings() {
    const profileForm = document.getElementById("profileForm");
    const displayNameInput = document.getElementById("displayName");
    const formMessage = document.getElementById("formMessage");

    if (profileForm && displayNameInput && formMessage) {
        displayNameInput.value = storage.getItem("smartbike-nickname") || "";

        profileForm.addEventListener("submit", function (event) {
            event.preventDefault();

            const nickname = displayNameInput.value.trim();

            storage.setItem("smartbike-nickname", nickname);

            formMessage.textContent = getText("nicknameSaved");
        });
    }

    // Original shared-setting.js change listeners, now initialized only once.
    document.querySelectorAll('input[name="theme"]').forEach(input => {
        input.addEventListener("change", () => applyTheme(input.value));
    });

    document.querySelectorAll('input[name="language"]').forEach(input => {
        input.addEventListener("change", () => {
            applyLanguage(input.value);

            if (formMessage && formMessage.textContent) {
                formMessage.textContent = getText("nicknameSaved");
            }
        });
    });
}

initializeSettings();
