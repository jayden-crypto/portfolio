"use client";
import { useEffect, useRef, useState } from "react";
import { SITE } from "@/content/site";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without async clipboard permission.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

/** "Copy email" → "Copied", announced to screen readers. */
export function CopyEmail({ className = "btn btn--ghost", label = "Copy email" }: { className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <>
      <button
        type="button"
        className={className}
        data-copied={copied || undefined}
        onClick={async () => {
          if (await copyText(SITE.email)) {
            setCopied(true);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 2200);
          }
        }}
        aria-label={copied ? `Copied ${SITE.email}` : `${label}: ${SITE.email}`}
      >
        <span className="copy-dot" aria-hidden="true" />
        {copied ? "Copied" : label}
      </button>
      <span className="visually-hidden" aria-live="polite">
        {copied ? "Email address copied" : ""}
      </span>
    </>
  );
}
