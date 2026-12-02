import { useEffect } from "react";
import { Link } from "react-router-dom";
import { BEDRIJF } from "@/lib/inhoud";
import { PRIVACY_VERSIE } from "@/lib/privacy";

const h2 = "m-0 mt-6 font-kop text-2xl font-medium text-magenta";

const Privacy = () => {
  useEffect(() => {
    const oud = document.title;
    document.title = "Privacyverklaring – Naald&Raad";
    // Bij een link naar #gegevens (footer) direct naar dat kopje, anders bovenaan beginnen.
    const doel = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    if (doel) doel.scrollIntoView();
    else window.scrollTo(0, 0);
    return () => {
      document.title = oud;
    };
  }, []);

  return (
    <div className="min-h-screen bg-creme px-4 py-10 sm:px-6">
      <main className="mx-auto flex max-w-[720px] flex-col gap-3">
        <Link to="/" className="inline-flex min-h-[44px] items-center self-start font-semibold">← Terug naar de site</Link>

        <h1 className="m-0 font-kop text-4xl font-medium text-magenta">Privacyverklaring</h1>
        <p className="m-0 text-gedempt">Versie: {PRIVACY_VERSIE}</p>

        <p className="m-0">
          {BEDRIJF.naam} is de naaipraktijk van {BEDRIJF.eigenaar} in Noordwijk. In deze verklaring lees je welke gegevens ik
          verzamel via deze website, waarom, en wat jouw rechten zijn.
        </p>

        <h2 id="gegevens" className={`${h2} scroll-mt-4`}>Wie is verantwoordelijk?</h2>
        <p className="m-0">
          {BEDRIJF.naam}, {BEDRIJF.eigenaar}
          <br />
          {BEDRIJF.vestigingsadres}
          <br />
          KvK {BEDRIJF.kvk}
          <br />
          E-mail: <a href={`mailto:${BEDRIJF.email}`}>{BEDRIJF.email}</a>
        </p>

        <h2 className={h2}>Welke gegevens?</h2>
        <p className="m-0">Als je je aanmeldt voor de nieuwsbrief, bewaar ik:</p>
        <ul className="m-0 pl-6">
          <li>je voornaam;</li>
          <li>je e-mailadres;</li>
          <li>de lessen waarin je interesse hebt (als je die aanvinkt);</li>
          <li>het moment van aanmelden en welke versie van de toestemmingstekst je hebt gezien.</li>
        </ul>
        <p className="m-0">
          Bij je aanmelding bewaar ik geen IP-adres. Op de website gebruik ik geen trackingcookies of advertentiecookies.
          In de bevestigingsmail telt Brevo anoniem hoe vaak mails worden geopend; dat wordt niet aan jou of je
          e-mailadres gekoppeld.
        </p>

        <h2 className={h2}>Waarvoor?</h2>
        <p className="m-0">
          Alleen om je per e-mail te laten weten welke lessen er komen, waar ze plaatsvinden, op welke dagen en tijden, en
          wanneer je kunt boeken. Ik verkoop of deel je gegevens niet voor andere doelen.
        </p>

        <h2 className={h2}>Op welke grond?</h2>
        <p className="m-0">
          Op basis van jouw toestemming. Die geef je door het vinkje bij het aanmeldformulier. Je kunt je toestemming altijd
          intrekken door een mail te sturen naar <a href={`mailto:${BEDRIJF.email}`}>{BEDRIJF.email}</a>. Ik verwijder je
          gegevens dan.
        </p>

        <h2 className={h2}>Foto's op de website</h2>
        <p className="m-0">
          Op deze website kunnen foto's van de lessen staan. Een foto waarop iemand herkenbaar is, plaats ik alleen met
          toestemming van die persoon. Bij kinderen jonger dan 16 jaar vraag ik toestemming aan een ouder of verzorger. Wil je
          dat een foto van jou of je kind van de site verdwijnt? Mail dan naar{" "}
          <a href={`mailto:${BEDRIJF.email}`}>{BEDRIJF.email}</a>. Ik haal de foto zo snel mogelijk weg en verwijder hem.
        </p>

        <h2 className={h2}>Hoe lang?</h2>
        <p className="m-0">
          Tot je je afmeldt, en uiterlijk twee jaar na het laatste contact. Daarna verwijder ik je gegevens.
        </p>

        <h2 className={h2}>Wie verwerkt de gegevens voor mij?</h2>
        <ul className="m-0 pl-6">
          <li>
            <strong>Supabase</strong> – database waarin de aanmeldingen en de foto's van de site staan, opgeslagen in de Europese Unie (Ierland).
          </li>
          <li>
            <strong>Brevo</strong> – verstuurt de bevestigingsmail na je aanmelding. Brevo is een Frans bedrijf en slaat je
            voornaam en e-mailadres op in de Europese Unie.
          </li>
          <li>
            <strong>Jons TankeSmed</strong> – bouwt en beheert deze website en kan daarvoor de aanmeldingen inzien.
          </li>
          <li>
            <strong>Netlify</strong> – hosting van deze website. Netlify verwerkt technische gegevens (zoals je IP-adres) om de
            site te kunnen tonen en te beveiligen.
          </li>
          <li>
            <strong>Cloudflare Turnstile</strong> – controleert bij het aanmelden of je een mens bent en geen robot. Hiervoor
            verwerkt Cloudflare technische gegevens van je browser. Turnstile gebruikt geen advertentiecookies.
          </li>
          <li>
            <strong>ImprovMX</strong> – stuurt mail die je naar {BEDRIJF.email} stuurt door naar mijn mailbox. Daarbij
            verwerkt ImprovMX je e-mailadres en je bericht.
          </li>
        </ul>
        <p className="m-0">
          Supabase, Netlify, Cloudflare en ImprovMX zijn Amerikaanse bedrijven, en ook Brevo kan voor onderdelen van zijn dienst
          partijen buiten de EU inschakelen. Als gegevens daardoor buiten de EU terechtkomen, gebeurt dat op basis van de
          EU-standaardcontractbepalingen en/of het EU-VS Data Privacy Framework.
        </p>

        <h2 className={h2}>Beveiliging</h2>
        <p className="m-0">
          De gegevens staan in een beveiligde database. Alleen ik en mijn webbeheerder (Jons TankeSmed) kunnen ze inzien, na inloggen met een persoonlijk account.
        </p>

        <h2 className={h2}>Jouw rechten</h2>
        <p className="m-0">
          Je mag je gegevens inzien, laten verbeteren of laten verwijderen, en je kunt bezwaar maken of je toestemming
          intrekken. Stuur daarvoor een mail naar <a href={`mailto:${BEDRIJF.email}`}>{BEDRIJF.email}</a>. Ik reageer binnen
          een maand.
        </p>
        <p className="m-0">
          Ben je het niet eens met hoe ik met je gegevens omga? Dan kun je een klacht indienen bij de Autoriteit
          Persoonsgegevens (autoriteitpersoonsgegevens.nl).
        </p>

        <h2 className={h2}>Wijzigingen</h2>
        <p className="m-0">Als deze verklaring verandert, staat de nieuwe versie op deze pagina, met een nieuwe datum.</p>
      </main>
    </div>
  );
};

export default Privacy;
