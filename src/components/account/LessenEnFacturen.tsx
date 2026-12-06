import { Link } from "react-router-dom";
import { kaart, knopSecundair } from "@/lib/account";
import { dagEnTijd, datum, euro, isVolledigeFactuur, tijdvak, type AccountOverzicht, type Factuur } from "@/lib/boeken";

// Wat bij het account hoort uit het boekenmodel: betaalde lessen, strippenkaarten en facturen.
// De koppeling loopt via het bevestigde e-mailadres. Afzeggen en verzetten gaan via de pagina Mijn lessen.

export const MijnLessenBlok = ({ overzicht }: { overzicht: AccountOverzicht }) => {
  if (!overzicht.klant) {
    return (
      <section className={`${kaart} flex flex-col gap-3`} aria-labelledby="kop-lessen">
        <h2 id="kop-lessen" className="kop-h2">Mijn lessen en strippenkaarten</h2>
        {overzicht.te_koppelen ? (
          <p className="m-0">
            Op je e-mailadres staan al lessen of een strippenkaart. Open één keer de link naar Mijn lessen uit je bevestigingsmail,
            op dit apparaat en terwijl je bent ingelogd. Daarna staan je lessen en facturen hier.
          </p>
        ) : (
          <p className="m-0">
            Je hebt nog geen les of strippenkaart gekocht. Boek je in de agenda met het e-mailadres van dit account, dan krijg je
            een mail met je eigen link. Open je die terwijl je bent ingelogd, dan staan je lessen en facturen hier.
          </p>
        )}
        <Link to="/boeken" className={`${knopSecundair} self-start`}>Naar de agenda</Link>
      </section>
    );
  }
  const nu = Date.now();
  // Gratis kinderaanmeldingen staan in hun eigen blok (per kind, met afmelden) en hier dus niet nog een keer.
  const komend = overzicht.boekingen.filter(
    (b) => b.status === "geboekt" && new Date(b.begint_op).getTime() > nu && (b.betaalwijze as string) !== "gratis",
  );
  const kaarten = overzicht.kaarten.filter((k) => !k.verlopen);
  return (
    <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-lessen">
      <h2 id="kop-lessen" className="kop-h2">Mijn lessen en strippenkaarten</h2>
      {komend.length === 0 ? (
        <p className="m-0 text-gedempt">Je hebt geen les openstaan.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Komende lessen">
          {komend.map((b) => (
            <li key={b.id} className="flex flex-col rounded-xl border border-roze px-4 py-2">
              <span className="font-semibold">{b.les}</span>
              <span>
                {dagEnTijd(b.begint_op).replace(/ om .*/, "")}, {tijdvak(b.begint_op, b.duur_minuten)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {kaarten.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Strippenkaarten">
          {kaarten.map((k) => (
            <li key={k.id} className="flex flex-col rounded-xl border border-roze px-4 py-2">
              <span className="font-semibold">{k.naam}</span>
              <span className="text-gedempt">
                {k.saldo} van {k.strippen_totaal} strippen over, geldig tot en met {datum(k.geldig_tot)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <Link to={`/mijn/${overzicht.toegangscode}`} className={knopSecundair}>Lessen bekijken, verzetten of afzeggen</Link>
        <Link to="/boeken" className={knopSecundair}>Naar de agenda</Link>
      </div>
    </section>
  );
};

/** Hoe het stuk heet: pas een factuur als de gegevens van de verkoper compleet zijn. */
export const stukNaam = (f: Factuur) => (isVolledigeFactuur(f) ? "Factuur" : "Betaalbewijs");

export const FacturenBlok = ({ facturen }: { facturen: Factuur[] }) => (
  <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-facturen">
    <h2 id="kop-facturen" className="kop-h2">Betalingen en facturen</h2>
    {facturen.length === 0 ? (
      <p className="m-0 text-gedempt">Je hebt nog niets betaald. Na een betaling staat je factuur hier.</p>
    ) : (
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {facturen.map((f) => (
          <li key={f.nummer} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-roze px-4 py-2">
            <span className="flex flex-col">
              <span className="font-semibold">{f.omschrijving}</span>
              <span className="text-gedempt">
                {stukNaam(f)} {f.nummer} · {datum(f.datum)} · {euro(f.bedrag_cent)} ·{" "}
                {f.betaling_status === "teruggeboekt" ? <span className="font-semibold text-fout">teruggeboekt</span> : "betaald"}
              </span>
            </span>
            <Link to={`/account/factuur/${f.nummer}`} className="inline-flex min-h-[44px] items-center font-semibold">
              Bekijken en afdrukken
            </Link>
          </li>
        ))}
      </ul>
    )}
  </section>
);
