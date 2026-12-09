import { storage } from '../services/storage.js';
import { initializeShared } from '../shared/init.js';
import { authRequest } from '../services/auth.js';

initializeShared();

// Load the verified student from the server session.
async function loadProfile() {
    try {
        const { user } = await authRequest('me');
        const name = document.getElementById('profileDisplayName');
        const info = document.querySelector('[data-i18n="accountInfo"]');

        name.removeAttribute('data-i18n');
        name.textContent = storage.getItem('smartbike-nickname') || user.email.split('@')[0];
        info.removeAttribute('data-i18n');
        info.textContent = user.email;
        document.querySelector('.avatar').textContent = name.textContent.slice(0, 2).toUpperCase();
    } catch (error) {
        if (error.status === 401) {
            window.location.replace('/index.html');
        } else {
            document.getElementById('signOutMessage').textContent = error.message;
        }
    }
}

// Invalidate the server session before returning to Login.
const signOutButton = document.getElementById('signOutButton');
signOutButton.addEventListener('click', async () => {
    signOutButton.disabled = true;
    try {
        await authRequest('logout', {});
        window.location.replace('/index.html');
    } catch (error) {
        document.getElementById('signOutMessage').textContent = error.message;
        signOutButton.disabled = false;
    }
});

loadProfile();
