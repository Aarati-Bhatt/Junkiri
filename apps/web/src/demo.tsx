import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@junkiri/ui/styles.css";
import { I18nProvider, useI18n } from "@junkiri/i18n";
import { resetDemo } from "@junkiri/sync";
import { Action, Link, Wordmark } from "@junkiri/ui";
import s from "./demo.module.css";

// Presenter view: two volunteer phones and the palika office, all live in one
// browser. Same origin, so the iframes share the in-browser hub.
function Demo() {
  const { t, toggle } = useI18n();
  const [resetting, setResetting] = useState(false);
  const reset = async () => {
    setResetting(true);
    await resetDemo(["sarita", "dipak"]);
    location.reload();
  };
  return (
    <div className={s.page}>
      <header className={s.head}>
        <div className={s.intro}>
          <Wordmark href="/" />
          <h1 className={s.title}>{t("demo.title")}</h1>
          <p className={s.body}>{t("demo.body")}</p>
          <p className={s.script}>{t("demo.script")}</p>
        </div>
        <div className={s.actions}>
          <button type="button" className={s.lang} onClick={toggle}>{t("lang.switch")}</button>
          <Link href="/#count">{t("demo.public")}</Link>
          <Action variant="secondary" disabled={resetting} onClick={() => void reset()}>{t("demo.reset")}</Action>
        </div>
      </header>
      <div className={s.stage}>
        <div className={s.device}>
          <span className={s.label}>SARITA · WARD VOLUNTEER · WARDS 3–4</span>
          <iframe className={s.phone} title="Sarita's phone" src="/volunteer/?device=sarita" />
        </div>
        <div className={s.device}>
          <span className={s.label}>DIPAK · RED CROSS VOLUNTEER · WARDS 3–5</span>
          <iframe className={s.phone} title="Dipak's phone" src="/volunteer/?device=dipak" />
        </div>
        <div className={`${s.device} ${s.office}`}>
          <span className={s.label}>PALIKA OFFICE</span>
          <iframe className={s.officeFrame} title="Palika office" src="/office/?role=palika" />
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <Demo />
    </I18nProvider>
  </StrictMode>,
);
