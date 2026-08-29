import { EnvelopeGenerator } from "./components/EnvelopeGenerator";
import { EnvelopeTracker } from "./components/EnvelopeTracker";
import { useI18n } from "./i18n-context";
import corsScriptUrl from "./assets/disable-usps.user.js?url";
import licenseText from "../LICENSE?raw";

const licenseUrl = URL.createObjectURL(new Blob([licenseText], { type: "text/plain;charset=utf-8" }));

function App() {
  const { locale, setLocale, LL } = useI18n();

  return (
    <main>
      <aside>
        <p>
          {LL.corsNotice()}{" "}
          <a download="disable-usps.user.js" href={corsScriptUrl}>
            {LL.corsScriptLink()}
          </a>
        </p>
        <p>
          <strong>{LL.corsWarning()}</strong>
        </p>
      </aside>
      <header>
        <h1>{LL.appTitle()}</h1>
        <p>{LL.appDescription()}</p>
        <label>
          {LL.language()}{" "}
          <select value={locale} onChange={(event) => setLocale(event.target.value as "en" | "zh" | "hx")}>
            <option value="en">{LL.english()}</option>
            <option value="zh">{LL.chinese()}</option>
            <option value="hx">{LL.huoxing()}</option>
          </select>
        </label>
      </header>
      <EnvelopeGenerator />
      <hr />
      <EnvelopeTracker />
      <footer>
        <p>
          <a href={licenseUrl} rel="noreferrer" target="_blank">
            {LL.license()}
          </a>
        </p>
      </footer>
    </main>
  );
}

export default App;
