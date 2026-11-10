import Startscherm from "@/components/Startscherm";
import Kopbalk from "@/components/Kopbalk";
import Hero from "@/components/Hero";
import Lessen from "@/components/Lessen";
import Aanmelden from "@/components/Aanmelden";
import OverJudith from "@/components/OverJudith";
import Footer from "@/components/Footer";

const Index = () => (
  <>
    <Startscherm />
    <a href="#inhoud" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-40 focus:rounded focus:bg-white focus:p-3">
      Naar de inhoud
    </a>
    <Kopbalk />
    <main id="inhoud">
      <Hero />
      <Lessen />
      <Aanmelden />
      <OverJudith />
    </main>
    <Footer />
  </>
);

export default Index;
