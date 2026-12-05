import { createApp } from 'vue';
import Knowledge from './Knowledge.vue';
import './knowledge.css';
import '../rounded.css';
import '../postcard.css';
import '../postal-ui.css';
import { mountLifeBridgePet } from '../lib/pet-bootstrap.js';

createApp(Knowledge).mount('#app');
const cleanupPet = mountLifeBridgePet();
if (import.meta.hot) import.meta.hot.dispose(cleanupPet);
