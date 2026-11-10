import logo from "@/assets/logo-rond-wit.webp";

const Hero = () => (
  <section className="bg-roze px-6 pb-[4.5rem] pt-8">
    <div className="mx-auto flex max-w-pagina flex-wrap items-center gap-12">
      <div className="flex min-w-0 flex-[1_1_420px] justify-center">
        <img
          src={logo}
          alt="Naald&Raad"
          width={640}
          height={640}
          {...{ fetchpriority: "high" }}
          className="block h-auto w-full max-w-[400px]"
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-5">
        <h1 className="m-0 font-kop text-[2.5rem] font-medium leading-[1.05] text-magenta sm:text-[3.25rem]">
          Leren naaien in Noordwijk
        </h1>
        <p className="m-0 text-xl font-semibold">Jouw plek voor naailes, ontwerp &amp; advies.</p>
        <p className="m-0">
          Vanaf januari kun je bij Naald&amp;Raad naailes volgen, hier in Noordwijk. In kleine groepen leer je naaien,
          of je nu helemaal opnieuw begint of al een eigen project hebt liggen. Meld je aan, dan hoor je als eerste waar
          en wanneer de lessen starten.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <a href="#aanmelden" className="knop-primair">Houd me op de hoogte</a>
          <a href="#lessen" className="inline-flex min-h-[48px] items-center justify-center px-5 font-semibold text-aubergine underline">
            Bekijk de lessen
          </a>
        </div>
      </div>
    </div>
  </section>
);

export default Hero;
