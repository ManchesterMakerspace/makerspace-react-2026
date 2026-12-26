/**
 * Main injection point for application. Webpacker compiles everything in this folder by default.
 */
import './giftScan';
import 'assets/application.scss';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { applyMiddleware, compose, createStore, Store } from 'redux';
import { thunk as reduxThunk } from 'redux-thunk';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';

import App from 'app/App';
import { AppearanceProvider } from './Appearance';
import { registerPwa } from './pwa';
import { State as ReduxState, getRootReducer } from 'ui/reducer';
import { ToastContextProvider } from 'components/Toast/Toast';

const composeEnhancers = (window as any).__REDUX_DEVTOOLS_EXTENSION_COMPOSE__ || compose;

const store: Store<ReduxState> = createStore(
  getRootReducer(),
  composeEnhancers(
    applyMiddleware(reduxThunk),
  ),
);

export const getStore = () => store;

const container = document.body.appendChild(document.createElement('div'));
registerPwa();
const root = createRoot(container);

root.render(
  <Provider store={store}>
    <BrowserRouter>
      <AppearanceProvider>
        <ToastContextProvider>
          <App />
        </ToastContextProvider>
      </AppearanceProvider>
    </BrowserRouter>
  </Provider>
);
