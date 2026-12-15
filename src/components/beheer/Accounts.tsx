import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { datum } from "@/lib/boeken";
import { Keuze } from "@/components/beheer/Aanmeldingen";
import Klantkaart from "@/components/beheer/Klantkaart";

// Iedereen met een account, en wie zonder account iets heeft gekocht (verzoek John 15-12).

type Rij = {
  email: string;
  naam: string;
  telefoon: string | null;
  account: boolean;
  bevestigd: boolean;
  sinds: string;
  kinderen: string[];
  lessen: number;
};
type Filter = "alles" | "account" | "zonder";
const PER_KEER = 25;

const Accounts = () => {
  const [rijen, setRijen] = useState<Rij[] | null>(null);
  const [fout, setFout] = useState(false);
  const [filter, setFilter] = useState<Filter>("alles");
  const [zoek, setZoek] = useState("");
  const [tonen, setTonen] = useState(PER_KEER);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let actief = true;
    supabase.rpc("beheer_accounts").then(({ data, error }) => {
      if (!actief) return;
      if (error) setFout(true);
      else setRijen((data ?? []) as unknown as Rij[]);
    });
    return () => {
      actief = false;
    };
  }, []);

  if (fout) return <p role="alert" className="m-0 font-semibold text-fout">De accounts laden niet. Probeer het later opnieuw.</p>;
  if (!rijen) return <p className="m-0 text-gedempt">Laden…</p>;
  if (rijen.length === 0) return <p className="m-0 text-gedempt">Er zijn nog geen accounts.</p>;

  const met = rijen.filter((r) => r.account).length;
  const q = zoek.trim().toLocaleLowerCase("nl");
  const cijfers = q.replace(/\D/g, "");
  const gevonden = rijen.filter(
    (r) =>
      (filter === "alles" || r.account === (filter === "account")) &&
      (!q ||
        [r.naam, r.email, ...r.kinderen].join(" ").toLocaleLowerCase("nl").includes(q) ||
        (cijfers.length > 2 && (r.telefoon ?? "").replace(/\D/g, "").includes(cijfers))),
  );
  const kies = (f: Filter) => () => {
    setFilter(f);
    setTonen(PER_KEER);
  };

  return (
    <div className="flex flex-col gap-4">
      {met < rijen.length && (
        <div role="group" aria-label="Wie wil je zien?" className="flex flex-wrap gap-2">
          <Keuze naam="Iedereen" aantal={rijen.length} aan={filter === "alles"} onKies={kies("alles")} />
          <Keuze naam="Met account" aantal={met} aan={filter === "account"} onKies={kies("account")} />
          <Keuze naam="Zonder account" aantal={rijen.length - met} aan={filter === "zonder"} onKies={kies("zonder")} />
        </div>
      )}
      <div className="flex max-w-[420px] flex-col gap-[0.35rem]">
        <label htmlFor="accounts-zoek" className="font-bold">Zoeken</label>
        <input
          id="accounts-zoek"
          type="search"
          value={zoek}
          aria-describedby="accounts-zoek-uitleg"
          onChange={(e) => {
            setZoek(e.target.value);
            setTonen(PER_KEER);
          }}
          className="invoer"
        />
        <span id="accounts-zoek-uitleg" className="text-sm text-gedempt">Op naam, kind, e-mailadres of telefoonnummer.</span>
      </div>
      <p role="status" className="m-0 text-gedempt">{gevonden.length === 1 ? "1 persoon" : `${gevonden.length} personen`}</p>
      <ul aria-label="Accounts" className="m-0 flex list-none flex-col gap-2 p-0">
        {gevonden.slice(0, tonen).map((r) => {
          const uit = open === r.email;
          return (
            <li key={r.email} className="flex flex-col gap-2">
              <button
                type="button"
                aria-expanded={uit}
                onClick={() => setOpen(uit ? null : r.email)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-roze bg-creme p-4 text-left text-aubergine hover:border-oudroze"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{r.naam}</span>
                  <span className="break-all text-sm text-gedempt">{r.email}</span>
                  <span className="text-sm text-gedempt">
                    {r.account ? `Account sinds ${datum(r.sinds)}` : `Zonder account, klant sinds ${datum(r.sinds)}`}
                    {r.kinderen.length > 0 && ` · ${r.kinderen.join(" en ")}`}
                    {r.lessen > 0 && ` · ${r.lessen === 1 ? "1 komende les" : `${r.lessen} komende lessen`}`}
                  </span>
                  {!r.bevestigd && <span className="text-sm font-semibold">E-mailadres nog niet bevestigd</span>}
                </span>
                <span aria-hidden="true" className="flex-none">{uit ? "▴" : "▾"}</span>
              </button>
              {uit && <Klantkaart email={r.email} />}
            </li>
          );
        })}
      </ul>
      {gevonden.length > tonen && (
        <button type="button" onClick={() => setTonen((n) => n + PER_KEER)} className="min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-semibold text-aubergine underline">
          Toon meer
        </button>
      )}
    </div>
  );
};

export default Accounts;
