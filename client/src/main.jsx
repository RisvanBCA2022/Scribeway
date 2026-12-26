import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import "./theme.css";
import "./editorial.css";
import "./reading.css";
import { Provider } from "react-redux";
import { store, persistor } from "./redux/store.js";
import { PersistGate } from "redux-persist/integration/react";

ReactDOM.createRoot(document.getElementById("root")).render(
  <PersistGate persistor={persistor}>
    <Provider store={store}>
      <App />
    </Provider>
  </PersistGate>
);

if ('PerformanceObserver' in window) {
  import('web-vitals').then(({ onCLS, onINP, onLCP }) => {
    // Local browser measurements only. Inspect the latest values in the Performance timeline.
    const record = ({ name, value, rating }) => {
      performance.clearMarks('scribeway:' + name);
      performance.mark('scribeway:' + name, { detail: { value, rating } });
    };
    for (const observe of [onCLS, onINP, onLCP]) observe(record, { reportAllChanges: true });
  }).catch(() => {});
}
