import { createApp } from 'vue';
import App from './App.vue';
import AdminConsole from './components/AdminConsole.vue';
import './style.css';
import './journal.css';
import './rounded.css';
import './harbour-login.css';
import './postal-ui.css';
import './night.css';
import './buddy.css';
import './readable.css';
import { mountLifeBridgePet } from './lib/pet-bootstrap.js';

import {demo} from './postcard-preview.js';
if(window.location.pathname==='/admin/')window.history.replaceState(null,'','/admin'+window.location.search+window.location.hash);
const adminPage=window.location.pathname==='/admin';
createApp(adminPage?AdminConsole:App).mount('#app');
const cleanupPet = adminPage||demo?()=>{}:mountLifeBridgePet();
if (import.meta.hot) import.meta.hot.dispose(cleanupPet);
