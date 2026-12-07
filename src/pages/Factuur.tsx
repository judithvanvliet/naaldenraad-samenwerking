import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { stukNaam } from "@/components/account/LessenEnFacturen";
import { knopSecundair, useSessie } from "@/lib/account";
import { datum, euro, haalFacturen, isVolledigeFactuur, type Factuur as FactuurType } from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";

// Eén factuur of betaalbewijs, bedoeld om af te drukken of als pdf te bewaren via de browser.
// De gegevens komen uit de factuur zoals die bij het betalen is vastgelegd, niet uit de huidige instellingen.
const Factuur = () => {
  const { nummer } = useParams();
  const sessie = useSessie();
  const navigate = useNavigate();
  const [factuur, setFactuur] = useState<FactuurType | null | undefined>(undefined);
  // De titel is ook de bestandsnaam bij opslaan als pdf: dezelfde naam als de kop van het stuk.
  useNoindex(`${factuur ? stukNaam(factuur) : "Betaling"} ${nummer ?? ""} – Naald&Raad`);

  useEffect(() => {
    if (sessie === null) navigate(`/inloggen?na=/account/factuur/${nummer ?? ""}`, { replace: true });
    if (!sessie) return;
    let actief = true;
    haalFacturen(sessie.access_token)
      .then((lijst) => actief && setFactuur(lijst.find((f) => f.nummer === nummer) ?? null))
      .catch(() => actief && setFactuur(null));
    return () => {
      actief = false;
    };
  }, [sessie, nummer, navigate]);

  if (factuur === undefined) return <div className="min-h-screen bg-roze p-8">Laden…</div>;
  if (factuur === null) {
    return (
      <div className="min-h-screen bg-roze p-8">
        <p>Deze factuur staat niet bij je account.</p>
        <Link to="/account">Terug naar Mijn account</Link>
      </div>
    );
  }

  const v = factuur.verkoper;
  const volledig = isVolledigeFactuur(factuur);
  const exBtw = factuur.btw_cent !== null ? factuur.bedrag_cent - factuur.btw_cent : null;

  return (
    <div className="min-h-screen bg-roze px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[760px] flex-wrap gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className={knopSecundair}>Afdrukken of opslaan als pdf</button>
        <Link to="/account" className={knopSecundair}>Terug naar Mijn account</Link>
      </div>
      <main className="mx-auto flex max-w-[760px] flex-col gap-8 rounded-[20px] bg-white p-8 sm:p-12 print:max-w-none print:rounded-none print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="m-0 font-kop text-3xl font-medium text-magenta">{v.handelsnaam}</p>
            {v.straat_huisnummer && <p className="m-0">{v.straat_huisnummer}</p>}
            {(v.postcode || v.plaats) && <p className="m-0">{[v.postcode, v.plaats].filter(Boolean).join(" ")}</p>}
            {v.kvk && <p className="m-0">KvK {v.kvk}</p>}
            {v.btw_id && <p className="m-0">Btw-id {v.btw_id}</p>}
          </div>
          <div className="text-right">
            <h1 className="m-0 text-2xl font-bold text-aubergine">{stukNaam(factuur)}</h1>
            <p className="m-0">Nummer {factuur.nummer}</p>
            <p className="m-0">Datum {datum(factuur.datum)}</p>
          </div>
        </header>

        <section aria-label="Klant">
          <p className="m-0 text-gedempt">Voor</p>
          <p className="m-0 font-semibold">{factuur.naam}</p>
          <p className="m-0">{sessie?.user.email}</p>
        </section>

        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-aubergine">
              <th scope="col" className="py-2 pr-4">Omschrijving</th>
              <th scope="col" className="py-2 text-right">Bedrag</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-roze">
              <td className="py-3 pr-4">{factuur.omschrijving}</td>
              <td className="py-3 text-right">{euro(exBtw ?? factuur.bedrag_cent)}</td>
            </tr>
            {factuur.btw_regeling === "btw" && factuur.btw_cent !== null && (
              <tr className="border-b border-roze">
                <td className="py-3 pr-4">Btw {String(factuur.btw_percentage).replace(".", ",").replace(/,0$/, "")}%</td>
                <td className="py-3 text-right">{euro(factuur.btw_cent)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="py-3 pr-4">Totaal</th>
              <td className="py-3 text-right font-bold">{euro(factuur.bedrag_cent)}</td>
            </tr>
          </tfoot>
        </table>

        <section className="flex flex-col gap-2">
          <p className="m-0 font-semibold">
            {factuur.betaling_status === "teruggeboekt"
              ? "Deze betaling is teruggeboekt."
              : `Betaald op ${datum(factuur.datum)} via een online betaling. Je hoeft niets meer over te maken.`}
          </p>
          {factuur.btw_regeling === "kor" && <p className="m-0 text-gedempt">Factuur vrijgesteld van omzetbelasting op grond van artikel 25 Wet OB.</p>}
          {!volledig && (
            <p className="m-0 text-gedempt">
              Dit is een betaalbewijs. Heb je een factuur met alle bedrijfsgegevens nodig, stuur dan een bericht naar Naald&Raad.
            </p>
          )}
        </section>
      </main>
    </div>
  );
};

export default Factuur;
