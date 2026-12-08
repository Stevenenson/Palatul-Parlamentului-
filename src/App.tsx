import { Suspense, lazy, useEffect, useLayoutEffect } from "react";
import { ROOMS } from "./content/rooms";
import { initDirector } from "./scroll/director";
import { loadCityData, loadPastData } from "./state/cityData";
import { useTour } from "./state/tour";
import { ChurchPanel } from "./ui/ChurchPanel";
import { Footer } from "./ui/Footer";
import { Hero, PalaceSection, PastSection } from "./ui/Hero";
import { MapSection } from "./ui/MapSection";
import { RealRoom } from "./ui/RealRoom";
import { RoomSection } from "./ui/RoomSection";
import { SceneBoundary } from "./ui/SceneBoundary";
import { StopNav } from "./ui/StopNav";
import { TopBar } from "./ui/TopBar";
import { ZoomControl } from "./ui/ZoomControl";
import { hasWebGL } from "./ui/webgl";

// Scena 3D e partea grea a paginii: se încarcă separat, după ce textul e deja pe ecran.
const Scene = lazy(() =>
  import("./three/Scene").then((module) => ({ default: module.Scene })),
);

const WEBGL = hasWebGL();

// Macheta orașului e primul lucru de pe ecran: datele ei pornesc odată cu scena, nu după ea.
if (WEBGL) {
  loadCityData().catch(() => {});
  loadPastData().catch(() => {});
}

export function App() {
  const scene = useTour((s) => s.scene);

  // Before the first paint: the page opens on today's city, below the time journey, without a jump.
  useLayoutEffect(() => initDirector(), []);
  useEffect(() => {
    if (!WEBGL) useTour.getState().set({ scene: "failed" });
  }, []);

  return (
    <>
      <a className="skip" href="#continut">
        Skip to content
      </a>
      <TopBar />
      <div className="stage" aria-hidden="true">
        {WEBGL && (
          <SceneBoundary>
            <Suspense fallback={null}>
              <Scene />
            </Suspense>
          </SceneBoundary>
        )}
        {scene === "loading" && (
          <p className="stage__status">Loading the model</p>
        )}
      </div>
      <div className="cityveil" aria-hidden="true" />
      <main id="continut">
        <PastSection />
        <Hero />
        <PalaceSection />
        {/* The archive first (the demolitions, the construction, the 1:1 models), then the halls, then the map. */}
        {ROOMS.map((room, i) =>
          room.virtual ? (
            <RoomSection key={room.id} room={room} index={i} />
          ) : null,
        )}
        {ROOMS.map((room, i) =>
          room.virtual ? null : (
            <RoomSection key={room.id} room={room} index={i} />
          ),
        )}
        <MapSection />
      </main>
      <Footer />
      <StopNav />
      <ZoomControl />
      <RealRoom />
      <ChurchPanel />
    </>
  );
}
