import React from 'react';
import ReactDOM from 'react-dom/client';

import '@fontsource-variable/archivo';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/pacifico/400.css';

import './styles/tokens.css';
import './styles/global.css';
import './styles/chrome.css';
import './styles/preloader.css';
import './styles/hero.css';
import './styles/inside.css';
import './styles/storm.css';
import './styles/shop.css';
import './styles/build-pack.css';
import './styles/rack.css';
import './styles/faq.css';
import './styles/join.css';
import './styles/footer.css';
import './styles/cart.css';
import './styles/checkout.css';

import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
