import Link from "next/link";
import { Page } from "@/components/Page";

export default function NotFound() {
  return (
    <Page>
      <h1 className="text-(length:--text-baslik) font-bold">Bu parça eksik</h1>
      <p className="mt-5 mb-8 max-w-[40ch]">Aradığın sayfa portreden kopmuş olabilir. Adresi kontrol et ya da başa dön.</p>
      <Link href="/" className="dugme">
        Hikâyenin başına dön
      </Link>
    </Page>
  );
}
