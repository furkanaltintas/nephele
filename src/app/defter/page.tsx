import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Page } from "@/components/Page";
import { Ledger } from "@/modules/voices/components/Ledger";
import { voices } from "@/modules/voices/server/repository";
import { OWNER_COOKIE, readOwner } from "@/modules/voices/server/request";
import { listVoices } from "@/modules/voices/server/service";

export const metadata: Metadata = {
  title: "Defter",
  description: "Portreyi birleştiren ateşi besleyen sesler ve ait oldukları gökler.",
};

async function LedgerData() {
  const owner = readOwner((await cookies()).get(OWNER_COOKIE)?.value);
  const repo = voices();
  return <Ledger first={listVoices(repo, { limit: 24 }, owner)} totals={repo.totals()} />;
}

export default function LedgerPage() {
  return (
    <Page>
      <h1 className="text-(length:--text-baslik) font-bold">Defter</h1>
      <p className="mt-3 mb-5 max-sm:text-kucuk">
        Portreyi birleştiren ateşi bu sesler besler. Çal dediğinde sesin dalgasını, tanrısının perdesinde duyarsın.
      </p>
      <Suspense fallback={<p>Defter açılıyor…</p>}>
        <LedgerData />
      </Suspense>
    </Page>
  );
}
