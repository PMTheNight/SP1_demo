import { initializeShared } from '../shared/init.js';
initializeShared();
const id=new URLSearchParams(location.search).get('bike') || '';
document.getElementById('bikeNumber').textContent=/^AU-\d{3}$/.test(id) ? id : 'No valid bike selected';
