import type { HomeView } from "@/lib/home/view";
import { HeroBeat, LockupBeat, QuestionBeat } from "./hero-beats";
import { ScrollVideo } from "./scroll-video";

/**
 * The homepage opener: the old cinematic scroll video, shortened to 300vh. Beat 1 is the hero (the page's h1,
 * one sentence, the two buttons, the credentials), so the first screen says what CasCet is and what to do
 * next (the owner removed the status tag and the note under the buttons on 2026-12-11). Beat 2 is the old
 * question, beat 3 the lockup without its small sub-line.
 */
export function HomeIntro({ view }: { view: HomeView }) {
  const { lang, hero, intro } = view;
  return (
    <ScrollVideo
      heightVh={300}
      captions={[
        <HeroBeat key="hero" lang={lang} hero={hero} />,
        <QuestionBeat key="beat2" text={intro.beat2} />,
        <LockupBeat key="beat3" kicker={intro.beat3Kicker} />,
      ]}
    />
  );
}
