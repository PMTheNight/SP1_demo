import { storage } from '../services/storage.js';
import { applyTheme } from './theme.js';
import { applyLanguage } from './i18n.js';
import { initializeNavigation } from './navigation.js';
export function initializeShared() {
 initializeNavigation();
 applyTheme(storage.getItem('smartbike-theme') || 'light');
 applyLanguage(storage.getItem('smartbike-language') || 'en');
}
