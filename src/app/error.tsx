"use client";

import { useEffect, useRef } from "react";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 bg-canvas px-6 text-slate-200">
      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-medium text-slate-100">The observatory hit a snag.</h1>
      <p className="text-sm leading-6 text-muted">We couldn&apos;t load this view right now. Please try again.</p>
      <button type="button" className="control-button w-fit" onClick={reset}>Try again</button>
    </main>
  );
}
