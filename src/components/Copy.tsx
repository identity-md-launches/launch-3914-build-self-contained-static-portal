import { useEffect, useState } from "react";

export function Copy({ value, what }: { value: string; what: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2_000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <button type="button" className="btn btn-small" onClick={copy} aria-label={`Copy ${what}`}>{state === "copied" ? "Copied" : "Copy"}</button>
      <span className="visually-hidden" role="status">
        {state === "copied" ? `Copied ${what}` : state === "failed" ? "Unable to copy. Select the text and copy it." : ""}
      </span>
    </>
  );
}
