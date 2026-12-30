"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="screen px-[clamp(1.25rem,4.5vw,5rem)] pt-24 pb-6">
      <h1 className="text-(length:--text-title) font-bold">The fire went out</h1>
      <p className="mt-5 mb-8 max-w-[40ch]">Something broke while the page was loading. Trying again is usually enough.</p>
      <button type="button" className="btn" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
