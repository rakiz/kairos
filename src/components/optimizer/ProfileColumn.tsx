import type { OptimizeResult, ProfileId, ProfileResult } from "../../optimizer/optimize";
import type { ResolvedSettings } from "../../optimizer/optimize";
import Amount from "../Amount";
import CandidateCard from "./CandidateCard";
import Percent from "./Percent";
import type { OptimizerSelection } from "../Optimizer";

const SUB = "m-0 mb-3 font-sans text-label tracking-[0.12em] text-ink-muted uppercase";
const NOTE = "m-0 font-serif text-note italic text-ink-muted";
const HEADING = "m-0 border-b border-ink pb-2 font-serif text-table font-normal";

export const PROFILE_LABEL: Record<ProfileId, string> = { secure: "Sécurisé", medium: "Modéré", risky: "Risqué" };

// A vector is the pace map and the per-type dates; two equal vectors are never shown as different plans (F-1).
function vectorKey(profile: ProfileResult): string | null {
  const best = profile.reportedBest;
  if (best === null) return null;
  const paces = [...best.candidate.paceByYear].sort((a, b) => a[0] - b[0]).map(([year, pace]) => `${year}:${pace}`).join(";");
  const dates = [...best.candidate.perTypeSaleDate].sort((a, b) => a[0].localeCompare(b[0])).map(([id, date]) => `${id}:${date ?? "-"}`).join(";");
  return `${paces}|${dates}`;
}

// One label per column: all three agree, or only the two columns concerned (§9.3).
export function identicalLabelsOf(result: OptimizeResult): Record<ProfileId, string | null> {
  const labels: Record<ProfileId, string | null> = { secure: null, medium: null, risky: null };
  const groups = new Map<string, ProfileId[]>();
  for (const profile of result.profiles) {
    const key = vectorKey(profile);
    if (key === null) continue;
    groups.set(key, [...(groups.get(key) ?? []), profile.id]);
  }
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const label = ids.length === 3
      ? "plan identique pour les trois profils"
      : `plan identique pour ${ids.map((id) => PROFILE_LABEL[id]).join(" et ")}`;
    for (const id of ids) labels[id] = label;
  }
  return labels;
}

// F2, F3, F4 and the P1 comparability flag sit above the candidates of one profile (§9.1).
function ProfileFlags({ profile, budget }: { profile: ProfileResult; budget: number }) {
  if (profile.status === "f2") {
    return <p className="font-serif text-note text-ink">{`Erreur de calcul pour ce profil : ${profile.f2Message ?? "erreur interne"}`}</p>;
  }
  if (profile.status === "f3") {
    return <p className="font-serif text-note text-ink">{`aucun plan ne respecte les garde-fous actifs : ${profile.f3Rule ?? "garde-fou"}`}</p>;
  }
  return (
    <>
      {profile.f4.map((seed) => (
        <p key={seed} className="font-serif text-note text-ink">
          {`recherche interrompue au budget de `}<Amount value={budget} />{` évaluations pour la graine ${seed} : meilleur plan trouvé, non garanti stable`}
        </p>
      ))}
      {profile.p1Label !== null && <p className="font-serif text-note text-ink">{profile.p1Label}</p>}
    </>
  );
}

// One profile column: the yield label, its flags, then the candidates in decreasing metric order.
export default function ProfileColumn({ profile, result, settings, start, E, selection, onSelection, identicalLabel }: {
  profile: ProfileResult;
  result: OptimizeResult;
  settings: ResolvedSettings;
  start: number;
  E: number;
  selection: OptimizerSelection | null;
  onSelection: (selection: OptimizerSelection) => void;
  identicalLabel: string | null;
}) {
  return (
    <section className="col-span-4 flex flex-col gap-2" aria-label={PROFILE_LABEL[profile.id]}>
      <h3 className={HEADING}>
        {`${PROFILE_LABEL[profile.id]} `}<Percent value={profile.r} />
      </h3>
      {identicalLabel !== null && <p className={NOTE}>{identicalLabel}</p>}
      <ProfileFlags profile={profile} budget={result.settings.maxEvaluationsPerSeed} />
      {profile.candidates.length === 0 ? (
        <p className={NOTE}>Aucun plan affiché pour ce profil.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {profile.candidates.map((ranked, index) => (
            <CandidateCard
              key={`${ranked.origin}-${index}`}
              ranked={ranked}
              r={profile.r}
              settings={settings}
              start={start}
              E={E}
              palierInert={result.r21.palierInert}
              selected={selection?.profile === profile.id && selection.index === index}
              onSelect={() => onSelection({ profile: profile.id, index })}
            />
          ))}
        </ul>
      )}
      <p className={SUB}>{`profil ${PROFILE_LABEL[profile.id]}, rendement `}<Percent value={profile.r} />{` par an`}</p>
    </section>
  );
}
