"use client";
import { useEffect, useState } from "react";
import s from "./Hero.module.css";

const ZONE = "Asia/Kolkata";
const fmt = (zone?: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone });

/**
 * "Patiala, Punjab · 04:33 IST", plus the visitor's own time when they're in another zone, so a recruiter
 * sees at a glance when I'm reachable. The static HTML carries the place only; the time appears after
 * mount (no hydration mismatch) and updates on the minute.
 */
export function LocalTime({ place }: { place: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = window.setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);

  if (!now) return <>{place}</>;
  const mine = fmt(ZONE).format(now);
  const theirs = fmt().format(now);
  return (
    <>
      {place} <span aria-hidden="true">/</span> <time dateTime={now.toISOString()}>{mine} IST</time>
      {theirs !== mine ? <span className={s.theirs}>, your time {theirs}</span> : null}
    </>
  );
}
