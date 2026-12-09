import { initializeShared } from '../shared/init.js';
import { authRequest } from '../services/auth.js';

initializeShared();

// 1. Form elements and current login state
const emailForm = document.getElementById('emailForm');
const codeForm = document.getElementById('codeForm');
const emailInput = document.getElementById('email');
const codeInput = document.getElementById('code');
const message = document.getElementById('loginMessage');
const sendButton = document.getElementById('sendCode');
const verifyButton = document.getElementById('verifyCode');
const resendButton = document.getElementById('resendCode');
const changeButton = document.getElementById('changeEmail');
const existingButton = document.getElementById('existingCode');

let pendingEmail = '';
let challengeId = '';
let retryAt = 0;
let busy = false;
let ready = false;
let localMode = false;

// 2. Status messages and button states
function showStatus(text, error = false) {
    message.textContent = text;
    message.classList.toggle('error', error);
}

function updateControls() {
    const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
    sendButton.disabled = busy || !ready || seconds > 0;
    resendButton.disabled = busy || !ready || seconds > 0;
    verifyButton.disabled = busy || !ready;
    existingButton.disabled = busy || !ready;
    changeButton.disabled = busy;
    emailInput.readOnly = busy;
    sendButton.textContent = seconds ? `Send another code in ${seconds}s` : 'Send verification code';
    resendButton.textContent = seconds ? `Resend code in ${seconds}s` : 'Resend code';
}

function selectEmail() {
    if (!emailForm.reportValidity()) return false;

    const email = emailInput.value.trim().toLowerCase();
    if (!/^u[0-9]{1,20}@au\.edu$/.test(email)) {
        showStatus('Enter your u…@au.edu student email.', true);
        return false;
    }
    pendingEmail = email;
    return true;
}

function showCodeForm() {
    emailForm.hidden = true;
    codeForm.hidden = false;
    document.getElementById('sentTo').textContent = pendingEmail;
    codeInput.value = '';
    codeInput.focus();
}

// 3. Request or resend a code
async function sendCode() {
    if (busy || !ready || Date.now() < retryAt) return;

    busy = true;
    updateControls();
    showStatus('Requesting your code…');

    try {
        const result = await authRequest('request-code', { email: pendingEmail });
        challengeId = result.challengeId;
        retryAt = Date.now() + result.retryAfter * 1000;
        showCodeForm();
        showStatus(localMode
            ? 'Test code printed in the Flask server terminal. It expires in 10 minutes.'
            : 'Email accepted for sending. Check your inbox and junk folder. The code expires in 10 minutes.');
    } catch (error) {
        if (error.retryAfter) retryAt = Date.now() + error.retryAfter * 1000;
        showStatus(error.message, true);
    } finally {
        busy = false;
        updateControls();
    }
}

emailForm.addEventListener('submit', event => {
    event.preventDefault();
    if (selectEmail()) sendCode();
});
resendButton.addEventListener('click', sendCode);

existingButton.addEventListener('click', () => {
    if (busy || !ready || !selectEmail()) return;
    challengeId = '';
    showCodeForm();
    showStatus('Enter the newest code you received. This does not request another code.');
});

changeButton.addEventListener('click', () => {
    emailForm.hidden = false;
    codeForm.hidden = true;
    codeInput.value = '';
    challengeId = '';
    showStatus('');
    emailInput.focus();
});

// 4. Verify the code and open the existing Profile page
codeForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !ready || !pendingEmail || !codeForm.reportValidity()) return;

    busy = true;
    updateControls();
    showStatus('Checking your code…');

    try {
        await authRequest('verify-code', {
            email: pendingEmail,
            code: codeInput.value.trim(),
            ...(challengeId ? { challengeId } : {})
        });
        window.location.replace('/pages/profile.html');
    } catch (error) {
        showStatus(error.message, true);
    } finally {
        busy = false;
        updateControls();
    }
});

// 5. Read server configuration and restore an existing login session
async function initializeLogin() {
    updateControls();
    try {
        const config = await authRequest('config');
        localMode = config.local;
        if (config.mailReady === false) {
            throw new Error('Microsoft 365 email delivery is not configured yet. Contact the administrator.');
        }
        if (localMode) {
            const notice = document.getElementById('localNotice');
            notice.hidden = false;
            notice.textContent = 'Local test mode: no email is sent. Request a code, then read it in the terminal running python app.py.';
        }

        try {
            await authRequest('me');
            window.location.replace('/pages/profile.html');
            return;
        } catch (error) {
            if (error.status !== 401) throw error;
        }
        ready = true;
    } catch (error) {
        showStatus(error.message, true);
    }
    updateControls();
}

initializeLogin();
setInterval(updateControls, 1000);
