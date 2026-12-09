import { initializeShared } from '../shared/init.js';
initializeShared();
document.getElementById('bikeForm').addEventListener('submit', event => {
 event.preventDefault();
 const input=document.getElementById('bikeId');
 const id=input.value.trim().toUpperCase();
 if (!/^AU-\d{3}$/.test(id)) { document.getElementById('scanMessage').textContent='Enter a bike ID in the format AU-024.'; return; }
 window.location.href=`rental.html?bike=${encodeURIComponent(id)}`;
});
