import { storage } from '../services/storage.js';
import { getText, applyLanguage } from '../shared/i18n.js';
import { applyTheme } from '../shared/theme.js';
import { initializeShared } from '../shared/init.js';

initializeShared();
function updatePasswordToggleText() {
    const passwordInput = document.getElementById("password");
    const togglePassword = document.getElementById("togglePassword");

    if (!passwordInput || !togglePassword) return;

    const isPassword = passwordInput.type === "password";

    togglePassword.textContent = isPassword ? getText("show") : getText("hide");

    togglePassword.setAttribute(
        "aria-label",
        isPassword ? getText("showPassword") : getText("hidePassword")
    );
}

function initializeLogin() {
    const passwordInput = document.getElementById("password");
    const togglePassword = document.getElementById("togglePassword");

    if (passwordInput && togglePassword) {
        togglePassword.addEventListener("click", function () {
            const isPassword = passwordInput.type === "password";
            passwordInput.type = isPassword ? "text" : "password";
            updatePasswordToggleText();
        });

        updatePasswordToggleText();
    }

    // Frontend-only form interaction — original login flow is unchanged.
    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", function (event) {
            event.preventDefault();
            document.getElementById("loginMessage").textContent = getText("loginDemoMessage");
        });
    }
}

document.addEventListener("languagechange", updatePasswordToggleText);
initializeLogin();
