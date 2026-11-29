import { useState } from "react";
import { RULES } from "../data/defaults";
import {
  concentrationRatio,
  eurLots,
  isAcquired,
  isConcentrationAlert,
  latentGain,
  marketValue,
} from "../engine/portfolio";
import type { Portfolio } from "../hooks/usePortfolio";
import { formatAmount, formatPercent } from "../util/format";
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

export default function Diagnostic({ portfolio }: { portfolio: Portfolio }) {
  const { lots, clientContext, addLot, updateLot, removeLot, setClientContext, resetDemo } = portfolio;
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);

  const reported = eurLots(lots);
  const foreign = lots.filter((lot) => lot.currency !== "EUR");
  const foreignCodes = [...new Set(foreign.map((lot) => lot.currency))].join(", ");
  const acquired = reported.filter(isAcquired);
  const vestedValue = marketValue(acquired);
  const ratios = concentrationRatio(reported, clientContext.otherInvestableAssets);
  const gain = latentGain(reported);
  const editedLot = editing?.mode === "edit" ? lots.find((lot) => lot.id === editing.id) : undefined;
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
                caption="Cours de référence saisi, lots en EUR, RSU acquis et ESPP."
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
                  </>
                }
              />
            </div>
            <div className="border-l border-hair pl-7">
              <KeyFigure
                label="Plus-value latente"
                value={formatAmount(gain)}
                unit="€"
                caption="Cours de référence moins base d’acquisition, lots en EUR. Pour les lots non acquis, la base est hypothétique : le cours de référence."
              />
            </div>
          </>
        )}
        {foreign.length > 0 && (
          <p className="col-span-3 mt-4 mb-0 font-serif text-note italic text-ink-muted">
            {foreign.length === 1 ? "Un lot" : <><Amount value={foreign.length} /> lots</>} en devise étrangère
            ({foreignCodes}) {foreign.length === 1 ? "affiché brut" : "affichés bruts"},{" "}
            {foreign.length === 1 ? "exclu" : "exclus"} des totaux{"\u00A0"}: conversion FX à venir (D11).
          </p>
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
              otherLots={lots.filter((lot) => lot.id !== editedLot?.id)}
              context={clientContext}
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
        <ContextForm key={JSON.stringify(clientContext)} lots={lots} context={clientContext} onSave={setClientContext} />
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
