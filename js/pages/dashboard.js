const screens=[...document.querySelectorAll('[data-view]')];
function renderRoute(){
 const requested=location.hash.slice(1) || 'overview';
 const route=screens.some(screen=>screen.dataset.view===requested) ? requested : 'overview';
 screens.forEach(screen=>{screen.hidden=screen.dataset.view!==route;});
 document.querySelectorAll('[data-route]').forEach(link=>{const active=link.dataset.route===route;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
}
window.addEventListener('hashchange',renderRoute);renderRoute();
const toggle=document.querySelector('.menu-toggle');
if(toggle)toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));document.querySelector('.sidebar').classList.toggle('is-open',open);});
