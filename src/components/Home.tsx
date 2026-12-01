import { Altimeter } from "@/components/Chrome/Altimeter";
import { CommandPalette } from "@/components/Chrome/CommandPalette";
import { TopBar } from "@/components/Chrome/TopBar";
import { Bugs } from "@/components/Bugs/Bugs";
import { BuildLog } from "@/components/BuildLog/BuildLog";
import { Contact } from "@/components/Contact/Contact";
import { FlightController } from "@/components/FlightController";
import { FlightLog } from "@/components/FlightLog/FlightLog";
import { Hangar } from "@/components/Hangar/Hangar";
import { Hero } from "@/components/Hero/Hero";
import { Section } from "@/components/Section";
import { StageMount } from "@/components/StageMount";
import { Work } from "@/components/Work/Work";

/** The whole flight. Semantic HTML first: everything here works with WebGL off. */
export function Home({ initialSlug = null }: { initialSlug?: string | null }) {
  return (
    <>
      <StageMount />
      <div id="shell">
        <TopBar />
        <main id="main">
          <Hero />
          {/* Takeoff: a stretch of open sky between the ground and the first waypoint. */}
          <div id="takeoff" data-wp="takeoff" className="takeoff" aria-hidden="true">
            {/* Where the drone burns away on take-off: open sky, no text. */}
            <div id="drone-away" className="drone-away" />
          </div>
          <Bugs />
          <FlightLog />
          <Section id="work" labelledBy="work-title">
            <div className="section__inner">
              <Work initialSlug={initialSlug} />
            </div>
          </Section>
          <Hangar />
          <BuildLog />
          <Contact />
        </main>
        <Altimeter />
      </div>
      <CommandPalette />
      <FlightController />
    </>
  );
}
