import { useI18n } from "@junkiri/i18n";
import { Action } from "./components";
import { Icon } from "./icons";
import { useInstall } from "./install";
import s from "./ui.module.css";

// Install the volunteer app or the palika console as its own app. A real
// button where the browser offers one; written steps everywhere else.
export function InstallApp({ app }: { app: "volunteer" | "palika" }) {
  const { t } = useI18n();
  const { state, install } = useInstall();
  if (state === "installed") return null;
  const title = t(app === "volunteer" ? "install.volunteer" : "install.palika");
  if (state === "prompt") {
    return (
      <div className={s.install}>
        <Action type="button" variant="secondary" onClick={() => void install()}>
          <span className={s.installLabel}><Icon name="download" size={18} />{title}</span>
        </Action>
        <span className={s.installNote}>{t("install.separate")}{app === "palika" ? ` ${t("install.shared")}` : ""}</span>
      </div>
    );
  }
  return (
    <details className={s.installHow}>
      <summary><Icon name="download" size={18} />{title}</summary>
      <p>{t(state === "ios" ? "install.ios" : "install.manual")}</p>
      <p className={s.installNote}>{t("install.separate")}{app === "palika" ? ` ${t("install.shared")}` : ""}</p>
    </details>
  );
}
