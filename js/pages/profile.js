import { storage } from '../services/storage.js';
import { getText, applyLanguage } from '../shared/i18n.js';
import { applyTheme } from '../shared/theme.js';
import { initializeShared } from '../shared/init.js';

initializeShared();
function initializeProfile() {
    const nickname = storage.getItem("smartbike-nickname");
    const profileDisplayName = document.getElementById("profileDisplayName");

    if (nickname && profileDisplayName) {
        profileDisplayName.textContent = nickname;

        // Original logic: prevent the stored nickname being translated.
        profileDisplayName.removeAttribute("data-i18n");

        // Extra convenience: show the nickname initials in the avatar.
        const avatar = document.querySelector(".profile-page .avatar");

        if (avatar) {
            avatar.textContent = nickname.split(/\s+/).filter(Boolean)
                .slice(0, 2)
                .map(word => word[0].toUpperCase())
                .join("");
        }
    }

    // Sign out button had no handler in the original frontend.
    // This demo only returns to Login; connect actual sign-out to backend later.
    const signOutButton = document.getElementById("signOutButton");

    if (signOutButton) {
        signOutButton.addEventListener("click", () => {
            window.location.href = "../index.html";
        });
    }
}

initializeProfile();
