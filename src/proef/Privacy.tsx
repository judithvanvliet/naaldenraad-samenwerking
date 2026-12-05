import Kader from "@/components/account/Kader";
import { kaart } from "@/lib/account";

/** In de proefversie staat de privacyverklaring niet: die ligt ter beoordeling op de samenwerkingspagina. */
const Privacy = () => (
  <Kader titel="Privacyverklaring">
    <div className={`${kaart} flex flex-col gap-3`}>
      <p className="m-0">
        In deze proefversie staat de privacyverklaring niet. De tekst die op je site komt, lees je op de samenwerkingspagina op het
        blad Beoordelen.
      </p>
    </div>
  </Kader>
);

export default Privacy;
