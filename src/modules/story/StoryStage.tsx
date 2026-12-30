"use client";

import { useEffect, useRef, useState } from "react";
import { sound } from "@/modules/audio/engine";
import { SoundDock } from "@/modules/audio/SoundDock";
import { useSound } from "@/modules/audio/useSound";
import { KINGDOMS } from "@/modules/kingdoms";
import { fetchVoices } from "@/modules/voices/client";
import { Fuse } from "./Fuse";
import { Stage } from "./stage";
import css from "./story.module.css";

export function StoryStage() {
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
    const s = new Stage({ root: root.current!, sky: sky.current!, paper: paper.current!, fuse: fuse.current!, scenes });
    stage.current = s;
    s.start();
    fetchVoices({ limit: 24 }).then(
      (p) => {
        stage.current?.setVoices(p.voices.map((v) => v.envelope));
        setBurning(p.voices.length);
      },
      () => {}, // Without voices the fire still burns, at its default height
    );
    s.load().then(
      (ok) => ok || setStill(true),
      (e) => {
        console.error(e);
        setStill(true);
      },
    );
    return () => {
      s.dispose();
      stage.current = null;
    };
  }, []);

  return (
    <section ref={root} className={css.root} aria-label="The story of Nephele">
      <canvas ref={sky} className={css.canvas} aria-hidden />
      <h1 className={css.title} data-scene="opening">
        Nephele
      </h1>
      <canvas ref={paper} className={css.canvas} role="img" aria-label="An oil portrait of the goddess Hera, torn into eleven pieces" />
      {still && (
        // eslint-disable-next-line @next/next/no-img-element -- single-image fallback without WebGL
        <img src="/art/hera.webp" alt="Portrait of Hera" className={css.still} data-scene="opening" />
      )}

      <div className={`${css.scene} ${css.hero}`} data-scene="opening">
        <p>A portrait of Hera, queen of Olympus, torn into eleven pieces.</p>
        <p>
          <span className={css.wheel}>Turn the wheel or press the arrow keys.</span>
          <span className={css.finger}>Swipe up.</span> Make a sound and the sky answers.
        </p>
      </div>

      <div className={`${css.scene} ${css.center}`} data-scene="lots">
        <div className={css.lots}>
          <h2 className={css.reveal}>Three brothers drew lots. Poseidon got the sea, Hades the underworld, Zeus the sky and its clouds.</h2>
          <p>Olympus stayed common ground. There, every god has a sky of their own.</p>
        </div>
      </div>

      {KINGDOMS.map((k, i) => (
        <div key={k.id} className={`${css.scene} ${i % 2 ? css.right : css.left}`} data-scene={k.id}>
          <div className={css.god}>
            <h2 className={css.reveal}>
              {k.god}
              <span>
                {k.cloud}, <i lang="la">{k.latin}</i>
              </span>
            </h2>
            <p>{k.about}</p>
            <p>{k.hears}</p>
            <button type="button" className="btn" onClick={() => sound.use(source === "wind" ? "off" : "wind")}>
              {source === "wind" ? "Silence the wind" : "Listen to this sky"}
            </button>
          </div>
        </div>
      ))}

      <div className={`${css.scene} ${css.left}`} data-scene="mending">
        <div className={css.fire}>
          <h2 className={css.reveal}>Fire closes the gaps.</h2>
          <p>
            The flames rise as high as the recorded voices.
            {burning > 0 && ` Right now ${burning} ${burning === 1 ? "voice is" : "voices are"} burning.`}
          </p>
        </div>
      </div>

      <div className={`${css.scene} ${css.foot}`} data-scene="burning">
        <div className={css.fire}>
          <h2 className={css.reveal}>Hera leaves the paper.</h2>
        </div>
      </div>

      <div className={`${css.scene} ${css.grand}`} data-scene="nephele">
        <h2 className={css.reveal}>Nephele</h2>
        <p>Zeus gave a cloud the face of Hera. Later, the cloud was named Nephele.</p>
      </div>

      <div className={`${css.scene} ${css.caption}`} data-scene="gate">
        <div>
          <h2 className={css.reveal}>The Horae keep the gates.</h2>
          <p>In the Iliad, they open and close the thick cloud before Olympus.</p>
        </div>
      </div>

      <div className={`${css.scene} ${css.caption}`} data-scene="court">
        <div>
          <h2 className={css.reveal}>Eirene</h2>
          <p>Goddess of peace, one of the three Horae at the gate.</p>
        </div>
      </div>

      <div className={`${css.scene} ${css.grand} ${css.olympus}`} data-scene="olympus">
        <h2 className={css.reveal}>Olympus</h2>
        <p>Neither rain nor snow falls here, says the Odyssey.</p>
      </div>

      <div className={css.dock}>
        <Fuse canvas={fuse} onSeek={(beat) => stage.current?.journey.seek(beat)} />
        <SoundDock />
      </div>
    </section>
  );
}
