import { initializeShared } from '../shared/init.js';
import { getText } from '../shared/i18n.js';

// Keep the browser title in the selected language.
function updateTitle() {
    document.title = `${getText('rulesRegulations')} | AU SmartBike`;
}

document.addEventListener('languagechange', updateTitle);
initializeShared();

// Show or hide guidance until an official support contact is configured.
const contactButton = document.getElementById('contact-admin');
const contactGuidance = document.getElementById('contact-guidance');
contactButton.addEventListener('click', () => {
    const expanded = contactButton.getAttribute('aria-expanded') === 'true';
    contactButton.setAttribute('aria-expanded', String(!expanded));
    contactGuidance.hidden = expanded;
});

// This page has no bottom navigation; render its topic icons directly.
function renderIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

renderIcons();
window.addEventListener('load', renderIcons, { once: true });
