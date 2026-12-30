"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="tek-ekran px-[clamp(1.25rem,4.5vw,5rem)] pt-24 pb-6">
      <h1 className="text-(length:--text-baslik) font-bold">Ateş söndü</h1>
      <p className="mt-5 mb-8 max-w-[40ch]">Sayfa yüklenirken bir şey bozuldu. Yeniden denemek çoğu zaman yeter.</p>
      <button type="button" className="dugme" onClick={reset}>
        Yeniden dene
      </button>
    </main>
  );
}
