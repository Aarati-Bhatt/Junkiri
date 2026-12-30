import { useState, type ReactNode } from "react";
import type { FamilyView, RemovalCategory } from "@junkiri/core";
import { useI18n } from "@junkiri/i18n";
import { Action, Choice, Field, Firefly } from "@junkiri/ui";
import type { Ctx } from "./context";
import s from "./palika.module.css";

const CATEGORIES: RemovalCategory[] = ["moved_away", "not_affected", "duplicate_entry", "other"];

export function Families({ ctx }: { ctx: Ctx }) {
  const { t, n, time } = useI18n();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [category, setCategory] = useState<RemovalCategory>("moved_away");
  const [reason, setReason] = useState("");
  const all = [...ctx.state.families.values()]
    .filter((f) => !f.mergedInto && (!ctx.wards || ctx.wards.includes(f.details.ward)))
    .sort((a, b) => a.details.ward - b.details.ward || a.details.head.localeCompare(b.details.head));
  const needle = q.trim().toLowerCase();
  const shown = needle ? all.filter((f) => `${f.details.head} ${f.details.tole} ${f.details.phone ?? ""}`.toLowerCase().includes(needle)) : all;
  return (
    <>
      <h1 className={s.title}>{t("office.tab.families")}</h1>
      <div className={s.searchBox}><Field label={t("office.fam.search")} value={q} onChange={(e) => setQ(e.target.value)} type="search" /></div>
      {shown.length === 0 ? <p className={s.muted}>{t("p.fam.empty")}</p> : (
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>{t("vol.reg.head")}</th><th>{t("vol.reg.ward")}</th><th>{t("vol.reg.tole")}</th><th>{t("vol.reg.size")}</th><th>{t("office.fam.points")}</th><th /></tr></thead>
            <tbody>
              {shown.map((f) => (
                <Row key={f.id} f={f} open={open === f.id} onToggle={() => { setOpen(open === f.id ? null : f.id); setReason(""); }}>
                  <div className={s.detail}>
                    <span className={s.secondary}>{t("p.fam.phone")}: {f.details.phone ?? "—"}</span>
                    <span className={s.muted}>{t("office.fam.by", { by: f.registered.by.displayName, time: time(f.registered.at) })}{t("sep")}{f.confirmed ? t("office.fam.confirmed") : t("office.fam.unconfirmed")}</span>
                    {f.removal && <p className={s.note}>{t("office.fam.removed", { by: f.removal.by.displayName, time: time(f.removal.at), reason: f.removal.reason })}</p>}
                    {f.removal && ctx.may("restore_family") && (
                      <div className={s.buttons}><Action variant="secondary" onClick={() => void ctx.emit([ctx.make("family.restored", f.details.ward, { familyId: f.id })])}>{t("office.fam.restore")}</Action></div>
                    )}
                    {!f.removal && ctx.may("remove_family") && (
                      <form className={s.inlineForm} onSubmit={(e) => {
                        e.preventDefault();
                        if (!reason.trim()) return;
                        void ctx.emit([ctx.make("family.removed", f.details.ward, { familyId: f.id, category, reason: reason.trim() })]);
                        setReason("");
                      }}>
                        <fieldset className={s.group}>
                          <legend className={s.legend}>{t("office.fam.category")}</legend>
                          {CATEGORIES.map((c) => <Choice key={c} type="radio" name={`cat-${f.id}`} checked={category === c} onChange={() => setCategory(c)}>{t(`office.cat.${c}`)}</Choice>)}
                        </fieldset>
                        <Field label={t("office.fam.reason")} value={reason} onChange={(e) => setReason(e.target.value)} required />
                        <div className={s.buttons}><Action variant="secondary" type="submit" disabled={!reason.trim()}>{t("office.fam.remove")}</Action></div>
                      </form>
                    )}
                    <h3 className={s.legend}>{t("office.fam.history")}</h3>
                    <ol className={s.history}>
                      {f.history.map((id) => {
                        const e = ctx.eventById.get(id);
                        return e ? <li key={id}><span className={s.muted}>{time(e.occurredAt)}</span><span>{t(`office.hist.${e.type}`, { by: e.actor.displayName, ward: e.wardId ?? "" })}</span></li> : null;
                      })}
                    </ol>
                  </div>
                </Row>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={s.muted}>{n(shown.length)} / {n(all.length)}</p>
    </>
  );
}

function Row({ f, open, onToggle, children }: { f: FamilyView; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { t, n } = useI18n();
  return (
    <>
      <tr>
        <td><button type="button" className={s.rowBtn} aria-expanded={open} onClick={onToggle}>{f.details.head}</button></td>
        <td className={s.num}>{n(f.details.ward)}</td>
        <td>{f.details.tole}</td>
        <td className={s.num}>{n(f.details.size)}</td>
        <td className={s.num}>{n(f.points)}</td>
        <td><span className={s.status}><Firefly status={f.status} size="s" />{t(`status.${f.status}`)}</span></td>
      </tr>
      {open && <tr><td colSpan={6}>{children}</td></tr>}
    </>
  );
}
