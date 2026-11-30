"use client";
import { useEffect } from "react";
import { useFlight } from "@/lib/store";
import { Fallback } from "./Fallback";
import { PidPanel } from "./PidPanel";
import s from "./Hangar.module.css";

/** The stage (WebGL hangar or 2D fallback) and the controller panel. */
export function HangarLab() {
  const gl = useFlight((st) => st.hangarGL);
  useEffect(() => {
    const section = document.getElementById("hangar");
    section?.toggleAttribute("data-gl", gl);
  }, [gl]);
  return (
    <div className={s.lab}>
      <div className={s.stageWrap}>
        <div id="hangar-stage" className={s.stage} data-gl={gl || undefined}>
          {gl ? null : <Fallback />}
        </div>
        {gl ? (
          <p className={`panel ${s.hint}`}>
            Click the drone to knock it over and watch it recover. Click or flick the tokens.
          </p>
        ) : null}
      </div>
      <PidPanel />
    </div>
  );
}
