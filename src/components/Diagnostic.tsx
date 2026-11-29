import { useState } from "react";
import { RULES } from "../data/defaults";
import {
  concentrationRatio,
  isAcquired,
  isConcentrationAlert,
  latentGain,
  marketValue,
} from "../engine/portfolio";
import { type ReportedLot, toReportedLot } from "../fx/convert";
import { type FxStore, lookupFxRate } from "../fx/store";
import type { FxRate } from "../fx/types";
import { useFxSnapshot } from "../hooks/useFxRates";
import type { Portfolio } from "../hooks/usePortfolio";
import { formatAmount, formatDate, formatPercent } from "../util/format";
import Amount from "./Amount";
import Callout from "./Callout";
import ContextForm from "./ContextForm";
import KeyFigure from "./KeyFigure";
import LotForm from "./LotForm";
import LotTable from "./LotTable";

const KICKER = "m-0 font-sans text-label font-semibold tracking-[0.14em] text-ink-muted uppercase";
const SECTION_TITLE = "mt-3 mb-4 font-serif text-display font-normal tracking-[-0.01em] opsz-72";
const ACTION = "cursor-pointer border-b border-ink pb-px font-sans text-label font-semibold tracking-[0.14em] text-ink uppercase";

type Editing = { mode: "add" } | { mode: "edit"; id: string } | null;

const DAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

// What a rate means for the reader: the published day, a day that is not quoted, or a projection (FX §4.4).
function rateSentence(rate: FxRate, todayIso: string): string {
  const effective = formatDate(rate.effectiveDate);
  if (rate.provisional) {
    if (rate.requestedDate === todayIso) return `taux du jour non encore publié ; dernier taux publié du ${effective}`;
    return `dernier taux publié du ${effective} ; le taux du ${formatDate(rate.requestedDate)} n’est pas confirmé (non encore observé, ou jour non coté)`;
  }
  if (rate.effectiveDate === rate.requestedDate) {
    return rate.requestedDate === todayIso ? `taux du jour, publié le ${effective}` : `taux BCE du ${effective}`;
  }
  const weekday = DAY_NAMES[new Date(`${rate.requestedDate}T12:00:00Z`).getUTCDay()];
  return `taux BCE du ${effective} (${weekday} ${formatDate(rate.requestedDate)}, jour non coté)`;
}

// The caption of a current price: the rate of today, or the last published one when today is not yet published.
function todayCaption(rate: FxRate | undefined): string {
  if (rate === undefined) return "";
  if (rate.provisional) return `au dernier taux publié du ${formatDate(rate.effectiveDate)} (taux du jour non encore publié)`;
  return `au taux BCE du ${formatDate(rate.effectiveDate)}`;
}

// One rate per (currency, requested date), in the order the lots used them.
function ratesOf(views: readonly ReportedLot[]): FxRate[] {
  const seen = new Map<string, FxRate>();
  for (const view of views) {
    for (const rate of view.original?.fx ?? []) seen.set(`${rate.currency}|${rate.requestedDate}`, rate);
  }
  return [...seen.values()];
}

// RULE-DEVIATION: R4 - Diagnostic is ~225 lines (figures, legends and exclusion sentence kept together) - src/components/Diagnostic.tsx:61
export default function Diagnostic({ portfolio, fx }: { portfolio: Portfolio; fx: FxStore }) {
  const { lots, clientContext, addLot, updateLot, removeLot, setClientContext, resetDemo } = portfolio;
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);
  // Re-renders the figures when a rate resolves (the store notifies); the flags feed the cache notice.
  const snapshot = useFxSnapshot(fx);

  const views = lots.map((lot) => toReportedLot(lot, (currency, date) => lookupFxRate(fx, currency, date), fx.todayIso));
  const reportedById = new Map(lots.map((lot, index): [string, ReportedLot] => [lot.id, views[index]]));
  // Totals are the converted EUR views only: a pending or excluded lot never counts as 0 (D4).
  const reported = views.flatMap((view) => (view.lot !== null ? [view.lot] : []));
  const countOf = (status: ReportedLot["status"]) => views.filter((view) => view.status === status).length;
  const convertedForeign = views.filter((view) => view.original !== null).length;
  const notConverted = lots.length - reported.length;
  const rates = ratesOf(views);
  const todayRate = rates.find((rate) => rate.requestedDate === fx.todayIso);
  const importedForeign = lots.some((lot) => lot.currency !== "EUR" && portfolio.importedIds.has(lot.id));
  const reasons = [...new Set(views.flatMap((view) => (view.status === "excluded" && view.reason ? [view.reason] : [])))];

  const foreign = lots.filter((lot) => lot.currency !== "EUR");
  const foreignCodes = [...new Set(foreign.map((lot) => lot.currency))].join(", ");
  const acquired = reported.filter(isAcquired);
  const vestedValue = marketValue(acquired);
  const ratios = concentrationRatio(reported, clientContext.otherInvestableAssets);
  const gain = latentGain(reported);
  const editedLot = editing?.mode === "edit" ? lots.find((lot) => lot.id === editing.id) : undefined;
  // The base line names the gap whenever a foreign lot exists: captions must not read as all-EUR (mn1).
  const baseNote = foreign.length > 0
    ? ` Base : lots convertis en EUR seuls${notConverted > 0 ? `, ${notConverted} lot(s) non converti(s) non comptés` : ""}.`
    : "";
  const otherLots = views.flatMap((view, index) => (view.lot !== null && lots[index].id !== editedLot?.id ? [view.lot] : []));
  // An edit whose lot vanished closes the form instead of turning into an add.
  const formOpen = editing !== null && (editing.mode === "add" || editedLot !== undefined);

  // Replacing the dossier also closes any open edit: a stale edit would otherwise save as a duplicate.
  const loadDemo = () => {
    setEditing(null);
    setConfirmingDemo(false);
    resetDemo();
  };

  return (
    <>
      <section className="col-span-12 flex items-baseline justify-between gap-8">
        <div>
          <p className={KICKER}>Module 1</p>
          <h2 className={SECTION_TITLE}>Diagnostic de concentration</h2>
        </div>
        {lots.length === 0 && (
          <button type="button" className={ACTION} onClick={loadDemo}>Charger le cas type</button>
        )}
        {lots.length > 0 && !confirmingDemo && (
          <button type="button" className={ACTION} onClick={() => setConfirmingDemo(true)}>
            Remplacer par le cas type
          </button>
        )}
        {lots.length > 0 && confirmingDemo && (
          <span className="flex gap-6">
            <button type="button" className={ACTION} onClick={loadDemo}>Confirmer le remplacement</button>
            <button type="button" className={ACTION} onClick={() => setConfirmingDemo(false)}>Annuler</button>
          </span>
        )}
      </section>

      <section className="col-span-12 grid grid-cols-3">
        {lots.length === 0 ? (
          <p className="col-span-3 m-0 font-serif text-deck italic text-ink-muted">
            Aucun lot saisi. Chargez le cas type, ou ajoutez un lot ci-dessous.
          </p>
        ) : (
          <>
            <div className="pr-7">
              <KeyFigure
                label="Valeur des lots acquis"
                value={formatAmount(vestedValue)}
                unit="€"
                caption={[
                  convertedForeign > 0
                    ? `Cours de référence saisi, lots convertis en EUR ${todayCaption(todayRate)}, RSU acquis et ESPP.`
                    : "Cours de référence saisi, lots en EUR, RSU acquis et ESPP.",
                  baseNote,
                  importedForeign ? " Le cours des lots importés n’est pas daté : il est converti au taux du jour." : "",
                ].join("")}
              />
            </div>
            <div className="border-l border-hair pl-7 pr-7">
              <KeyFigure
                label="Concentration"
                value={ratios.vested === null ? "—" : formatPercent(ratios.vested)}
                unit={ratios.vested === null ? undefined : "%"}
                caption={
                  <>
                    Lots acquis, rapportés à ces lots et au patrimoine hors titres de{" "}
                    <Amount value={clientContext.otherInvestableAssets} unit="€" />. Avec les non acquis :{" "}
                    {ratios.all === null ? "—" : <Amount value={ratios.all * 100} fractionDigits={1} unit="%" />}.
                    {foreign.length > 0 && (
                      <>
                        {" "}Base : lots convertis en EUR seuls
                        {notConverted > 0 && `, ${notConverted} lot(s) non converti(s) non comptés`}.
                      </>
                    )}
                  </>
                }
              />
            </div>
            <div className="border-l border-hair pl-7">
              <KeyFigure
                label="Plus-value latente"
                value={formatAmount(gain)}
                unit="€"
                caption={`Cours de référence moins base d’acquisition, ${convertedForeign > 0 ? `lots convertis en EUR ${todayCaption(todayRate)}` : "lots en EUR"}. Pour les lots non acquis, la base est hypothétique : le cours de référence.${baseNote}`}
              />
            </div>
          </>
        )}
        {foreign.length > 0 && (
          <>
            <p className="col-span-3 mt-4 mb-0 font-serif text-note italic text-ink-muted">
              {foreign.length} lot(s) en devise étrangère ({foreignCodes}) : {convertedForeign} converti(s) en EUR,{" "}
              {countOf("pending")} en attente de conversion, {countOf("excluded")} exclu(s) des totaux
              {reasons.length > 0 && ` (${reasons.join(" ; ")})`}.
            </p>
            {rates.length > 0 && (
              <p className="col-span-3 mt-1 mb-0 font-serif text-note italic text-ink-muted">
                Taux {[...new Set(rates.map((rate) => rate.currency))].join(", ")} → EUR : {rates.map((rate) => rateSentence(rate, fx.todayIso)).join(" ; ")}, via frankfurter.dev.
              </p>
            )}
            <p className="col-span-3 mt-1 mb-0 font-serif text-note italic text-ink-muted">
                Requête GET vers frankfurter.dev : seuls la paire de devises et la date de valorisation sont envoyés
                (date d’acquisition du lot, ou date du jour pour le cours de référence).
            </p>
            {!snapshot.persisted && (
              <p className="col-span-3 mt-1 mb-0 font-serif text-note italic text-ink-muted">
                Cache local indisponible : les taux ne sont pas conservés après rechargement.
              </p>
            )}
          </>
        )}
      </section>

      {isConcentrationAlert(ratios.vested, RULES) && (
        <section className="col-span-7">
          <Callout
            label="Repère de sensibilisation"
            detail={
              <p className="m-0">
                Une baisse du cours de l’employeur touche directement la part investie en titres,
                sans diversification pour l’amortir.
              </p>
            }
          >
            <p className="m-0">Plus de la moitié du patrimoine investi est en titres de l’employeur.</p>
          </Callout>
        </section>
      )}

      <section className="col-span-12">
        <div className="flex items-baseline justify-between gap-8">
          <p className={KICKER}>Lots</p>
          {editing === null && (
            <button type="button" className={ACTION} onClick={() => setEditing({ mode: "add" })}>
              Ajouter un lot
            </button>
          )}
        </div>
        {lots.length > 0 && (
          <div className="mt-4">
            <LotTable
              lots={lots}
              reported={reportedById}
              importedIds={portfolio.importedIds}
              onEdit={(id) => {
                if (!portfolio.importedIds.has(id)) setEditing({ mode: "edit", id });
              }}
              onRemove={(id) => {
                removeLot(id);
                if (editing?.mode === "edit" && editing.id === id) setEditing(null);
              }}
            />
          </div>
        )}
        <p className="mt-4 mb-0 font-serif text-note italic text-ink-muted">
          Base d’acquisition : cours à l’acquisition pour les RSU, juste valeur à l’achat pour l’ESPP.
          Cours de référence : cours saisi pour chaque lot.
        </p>
        {formOpen && (
          <div className="mt-8">
            <LotForm
              key={editing.mode === "edit" ? editing.id : "new"}
              initial={editedLot}
              otherLots={otherLots}
              context={clientContext}
              fx={fx}
              onSave={(lot) => {
                if (editing.mode === "edit") updateLot(lot);
                else addLot(lot);
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          </div>
        )}
      </section>

      <section className="col-span-12">
        <p className={KICKER}>Contexte client</p>
        <p className="mt-2 mb-6 font-serif text-note italic text-ink-muted">
          Règles fiscales {String(RULES.taxYear)} ; rendements par défaut : fichier de règles.
        </p>
        <ContextForm
          key={JSON.stringify(clientContext)}
          lots={reported}
          unverified={{ pending: countOf("pending"), excluded: countOf("excluded") }}
          context={clientContext}
          onSave={setClientContext}
        />
      </section>

      <section className="col-span-7">
        <Callout
          label="Repère pédagogique"
          detail={
            <p className="m-0">
              Au-delà du plafond annuel légal de gain d’acquisition, la fraction excédentaire ne bénéficie plus de l’abattement.
            </p>
          }
        >
          <p className="m-0">Pourquoi un plafond annuel sur les cessions ?</p>
        </Callout>
      </section>
    </>
  );
}
