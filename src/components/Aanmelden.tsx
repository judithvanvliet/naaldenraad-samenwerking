import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Turnstile, { type TurnstileHandle } from "./Turnstile";
import { AANMELD_URL, SUPABASE_ANON_KEY, TURNSTILE_SITE_KEY } from "@/lib/config";
import { useLesblokken } from "@/lib/lesblokken";
import { cn } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALGEMENE_FOUT = "Het aanmelden lukte nu niet. Probeer het over een paar minuten nog eens.";

const Aanmelden = () => {
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const [gekozen, setGekozen] = useState<string[]>([]);
  const lessen = useLesblokken();
  const keuzes = lessen.status === "ok" ? lessen.blokken.map((b) => b.titel) : [];
  const [akkoord, setAkkoord] = useState(false);
  const [honing, setHoning] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [klaarNaam, setKlaarNaam] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);

  const wissel = (i: string) => {
    setGekozen((g) => (g.includes(i) ? g.filter((x) => x !== i) : [...g, i]));
    setFout("");
  };

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    if (bezig) return;
    const voornaam = naam.trim();
    const adres = email.trim();
    if (!voornaam) return setFout("Vul je voornaam in.");
    if (voornaam.length > 60) return setFout("Je voornaam is te lang.");
    if (!EMAIL_RE.test(adres) || adres.length > 254) return setFout("Vul een geldig e-mailadres in.");
    if (!akkoord) return setFout("Vink aan dat je de nieuwsbrief wilt ontvangen.");
    if (!token) return setFout("Even geduld: we controleren nog of je geen robot bent. Probeer het zo nog eens.");

    setBezig(true);
    setFout("");
    try {
      const res = await fetch(AANMELD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({
          voornaam,
          email: adres,
          interesses: gekozen.filter((i) => keuzes.includes(i)),
          toestemming: akkoord,
          website: honing, // honeypot
          token,
        }),
      });
      if (res.ok) {
        setKlaarNaam(voornaam);
        return;
      }
      let melding = ALGEMENE_FOUT;
      try {
        const data = await res.json();
        if (typeof data?.fout === "string") melding = data.fout;
      } catch {
        /* standaardmelding */
      }
      setFout(melding);
      turnstileRef.current?.reset();
    } catch {
      setFout(ALGEMENE_FOUT);
      turnstileRef.current?.reset();
    } finally {
      setBezig(false);
    }
  };

  return (
    <section id="aanmelden" className="bg-roze px-4 py-[4.5rem] sm:px-6">
      <div className="mx-auto flex max-w-[640px] flex-col gap-5 rounded-[20px] bg-white px-6 py-10 sm:px-8">
        {klaarNaam !== null ? (
          <div role="status" className="flex flex-col gap-3 py-4 text-center">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#A31866" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto">
              <circle cx="12" cy="12" r="9" />
              <path d="M8 12.5l2.5 2.5L16 9.5" />
            </svg>
            <h2 className="m-0 font-kop text-[2rem] font-medium text-magenta">Dank je wel, {klaarNaam}!</h2>
            <p className="m-0 text-gedempt">
              Je staat op de lijst. Zodra bekend is waar en wanneer de lessen starten, hoor je het als eerste. Tot snel aan de
              naaitafel!
            </p>
          </div>
        ) : (
          <form onSubmit={verstuur} noValidate className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <h2 className="kop-h2">Als eerste weten wanneer de lessen starten</h2>
              <p className="m-0 text-gedempt">
                Laat je naam en e-mailadres achter. Je hoort van mij welke lessen er komen, waar ze plaatsvinden, op welke dagen
                en tijden, en wanneer je kunt boeken.
              </p>
            </div>

            <div className="flex flex-col gap-[0.35rem]">
              <label htmlFor="nr-naam" className="font-bold">Voornaam</label>
              <input
                id="nr-naam"
                name="voornaam"
                type="text"
                autoComplete="given-name"
                maxLength={60}
                required
                value={naam}
                onChange={(e) => { setNaam(e.target.value); setFout(""); }}
                className="invoer"
              />
            </div>

            <div className="flex flex-col gap-[0.35rem]">
              <label htmlFor="nr-mail" className="font-bold">E-mailadres</label>
              <input
                id="nr-mail"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                required
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFout(""); }}
                className="invoer"
              />
            </div>

            {/* Honeypot: onzichtbaar voor mensen, bots vullen het in. */}
            <div className="sr-only-veld" aria-hidden="true">
              <label htmlFor="nr-website">Website (niet invullen)</label>
              <input id="nr-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honing} onChange={(e) => setHoning(e.target.value)} />
            </div>

            {keuzes.length > 0 && (
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 p-0 font-bold">
                Waar heb je interesse in? <span className="font-normal text-gedempt">(mag meer dan één)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {keuzes.map((i) => {
                  const aan = gekozen.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={aan}
                      onClick={() => wissel(i)}
                      className={cn(
                        "min-h-[44px] cursor-pointer rounded-full border-[1.5px] px-[1.1rem] text-[0.9375rem] font-semibold",
                        aan ? "border-magenta bg-magenta text-white" : "border-oudroze bg-white text-aubergine",
                      )}
                    >
                      {i}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            )}

            <div className="flex items-start gap-3 text-[0.9375rem]">
              <input
                id="nr-akkoord"
                type="checkbox"
                checked={akkoord}
                onChange={(e) => { setAkkoord(e.target.checked); setFout(""); }}
                className="mt-[0.15rem] h-[22px] w-[22px] flex-none cursor-pointer accent-magenta"
              />
              <label htmlFor="nr-akkoord" className="cursor-pointer">
                Ik wil de nieuwsbrief van Naald&amp;Raad ontvangen. Afmelden kan altijd.{" "}
                <span>
                  Lees de{" "}
                  <Link to="/privacy" target="_blank" rel="noopener">
                    privacyverklaring
                  </Link>
                  .
                </span>
              </label>
            </div>

            <Turnstile ref={turnstileRef} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setToken(null)} />

            <p role="alert" aria-live="assertive" className={cn("m-0 font-semibold text-fout", !fout && "sr-only")}>
              {fout}
            </p>

            <button
              type="submit"
              disabled={bezig}
              className="min-h-[52px] cursor-pointer rounded-full border-0 bg-magenta text-[1.0625rem] font-bold text-white hover:bg-aubergine disabled:cursor-wait disabled:opacity-70"
            >
              {bezig ? "Even geduld…" : "Houd me op de hoogte"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

export default Aanmelden;
