import Link from "next/link";

export default function NotFound() {
  return (
    <main className="tek-ekran px-[clamp(1.25rem,4.5vw,5rem)] pt-24 pb-6">
      <h1 className="text-(length:--text-baslik) font-bold">Bu parça eksik</h1>
      <p className="mt-5 mb-8 max-w-[40ch]">Aradığın sayfa portreden kopmuş olabilir. Adresi kontrol et ya da başa dön.</p>
      <Link href="/" className="dugme">
        Hikâyenin başına dön
      </Link>
    </main>
  );
}
