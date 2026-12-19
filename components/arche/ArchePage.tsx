import { Architecture } from "./Architecture";
import { Clients } from "./Clients";
import { Cta } from "./Cta";
import { Faq } from "./Faq";
import { Footer } from "./Footer";
import { Hero } from "./Hero";
import { Manifesto } from "./Manifesto";
import { Navbar } from "./Navbar";
import { Operational } from "./Operational";
import { Process } from "./Process";
import { SmoothScroll } from "./SmoothScroll";
import { Team } from "./Team";

export function ArchePage() {
  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col">
      <SmoothScroll />
      <Navbar />
      <main data-arche="Main" className="arche-rails relative flex w-full flex-col">
        <Hero />
        <Clients />
        <Manifesto />
        <Operational />
        <Architecture />
        <Process />
        <Team />
        <Faq />
      </main>
      <Cta />
      <Footer />
    </div>
  );
}
