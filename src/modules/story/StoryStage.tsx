"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SiteNav } from "@/components/SiteNav";
import { TornEdge } from "@/components/TornEdge";
import { sound } from "@/modules/audio/engine";
import { SoundDock } from "@/modules/audio/SoundDock";
import { useSound } from "@/modules/audio/useSound";
import { KINGDOMS } from "@/modules/kingdoms";
import { fetchVoices, VOICES_CHANGED } from "@/modules/voices/client";
import { Fuse } from "./Fuse";
import { Stage } from "./stage";
import css from "./story.module.css";

/** `children` son sahnede, ocağın başında açılan kâğıda yerleşir. */
export function StoryStage({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const fuse = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [still, setStill] = useState(false);
  const [burning, setBurning] = useState(0);
  const { source } = useSound();

  useEffect(() => {
    const scenes = [...root.current!.querySelectorAll<HTMLElement>("[data-scene]")];
    const voices = () =>
      fetchVoices({ limit: 24 }).then(
        (p) => {
          stage.current?.setVoices(p.voices.map((v) => v.envelope));
          setBurning(p.voices.length);
        },
        () => {}, // Ateş, ses olmadan da varsayılan boyla yanar
      );

    const s = new Stage({ root: root.current!, sky: sky.current!, paper: paper.current!, fuse: fuse.current!, scenes });
    stage.current = s;
    s.start();
    void voices();
    s.load().then(
      (ok) => ok || setStill(true),
      (e) => {
        console.error(e);
        setStill(true);
      },
    );
    addEventListener(VOICES_CHANGED, voices);
    return () => {
      removeEventListener(VOICES_CHANGED, voices);
      s.dispose();
      stage.current = null;
    };
  }, []);

  /** Aynı sayfadaki "ses bırak" bağlantıları yolculuğu ocağa götürür. */
  const toHearth = (e: React.MouseEvent) => {
    if (!stage.current || !(e.target as Element).closest('a[href$="#ses"]')) return;
    e.preventDefault();
    stage.current.journey.go("ocak");
  };

  return (
    <section ref={root} className={css.root} onClickCapture={toHearth} aria-label="Bulutname hikâyesi">
      <canvas ref={sky} className={css.canvas} aria-hidden />
      <h1 className={css.title} data-scene="acilis">
        Bulutname
      </h1>
      <canvas ref={paper} className={css.canvas} role="img" aria-label="Tanrıça Hera’nın on bir parçaya ayrılmış yağlı boya portresi" />
      {still && (
        // eslint-disable-next-line @next/next/no-img-element -- WebGL yoksa tek karelik yedek
        <img src="/art/hera.webp" alt="Hera portresi" className={css.still} data-scene="acilis" />
      )}

      <div className={`${css.scene} ${css.hero}`} data-scene="acilis">
        <p>Olympos’un kraliçesi Hera’nın portresi on bir parçaya ayrıldı.</p>
        <p>
          <span className={css.wheel}>Tekerleği çevir ya da ok tuşlarına bas.</span>
          <span className={css.finger}>Parmağınla yukarı it.</span> Ses çıkarırsan gökyüzü karşılık verir.
        </p>
      </div>

      <div className={`${css.scene} ${css.center}`} data-scene="kura">
        <div className={css.lots}>
          <h2 className={css.reveal}>Üç kardeş kura çekti. Poseidon’a deniz, Hades’e yeraltı, Zeus’a gök ve bulutlar düştü.</h2>
          <p>Olympos hepsinin ortak toprağı kaldı. Orada her tanrının kendi göğü var.</p>
        </div>
      </div>

      {KINGDOMS.map((k, i) => (
        <div key={k.id} className={`${css.scene} ${i % 2 ? css.right : css.left}`} data-scene={k.id}>
          <div className={css.god}>
            <h2 className={css.reveal}>
              {k.god}
              <span>
                {k.cloud} bulutları, <i lang="la">{k.latin}</i>
              </span>
            </h2>
            <p>{k.about}</p>
            <p>{k.hears}</p>
            <button type="button" className="dugme" onClick={() => sound.use(source === "wind" ? "off" : "wind")}>
              {source === "wind" ? "Rüzgârı sustur" : "Bu göğü dinle"}
            </button>
          </div>
        </div>
      ))}

      <div className={`${css.scene} ${css.left}`} data-scene="birlesme">
        <div className={css.fire}>
          <h2 className={css.reveal}>Parçalar ateşle kapanır.</h2>
          <p>
            Yarıklarda yanan alevin boyu, buraya bırakılmış seslerin dalgasından gelir
            {burning > 0 ? `. Şu an ateşte ${burning} ses var.` : "."}
          </p>
        </div>
      </div>

      <div className={`${css.scene} ${css.foot}`} data-scene="yanis">
        <div className={css.fire}>
          <h2 className={css.reveal}>Hera kâğıttan çıkıyor.</h2>
        </div>
      </div>

      <div className={`${css.scene} ${css.grand}`} data-scene="nephele">
        <h2 className={css.reveal}>Nephele</h2>
        <p>Zeus bir buluta Hera’nın yüzünü verdi. Sonradan bu buluta Nephele dendi.</p>
      </div>

      <div className={`${css.scene} ${css.caption}`} data-scene="kapi">
        <div>
          <h2 className={css.reveal}>Kapıları Horalar bekler.</h2>
          <p>İlyada’da Olympos’un önündeki kalın bulutu onlar açar, onlar kapatır.</p>
        </div>
      </div>

      <div className={`${css.scene} ${css.caption}`} data-scene="avlu">
        <div>
          <h2 className={css.reveal}>Eirene</h2>
          <p>Barışın tanrıçası, kapıdaki üç Hora’dan biridir.</p>
        </div>
      </div>

      <div className={`${css.scene} ${css.grand} ${css.olympos}`} data-scene="olympos">
        <h2 className={css.reveal}>Olympos</h2>
        <p>Odysseia’ya göre buraya ne yağmur düşer ne kar.</p>
        <Link href="/#ses" className="dugme">
          Ocağa bir ses ver
        </Link>
      </div>

      <div className={css.hearth} data-scene="ocak">
        <TornEdge />
        <div className={`tek-ekran ${css.sheet}`}>{children}</div>
      </div>

      <SiteNav home />
      <div className={css.dock}>
        <Fuse canvas={fuse} onSeek={(beat) => stage.current?.journey.seek(beat)} />
        <SoundDock />
      </div>
    </section>
  );
}
