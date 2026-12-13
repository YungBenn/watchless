import './styles/watchless-tokens.css';
import './styles/watchless-components.css';
import './styles/app.css';
import './styles/room.css';
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
