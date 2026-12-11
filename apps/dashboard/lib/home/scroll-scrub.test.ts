import { test } from "node:test";
import assert from "node:assert/strict";
import { beatStyle, clipTime, createSeeker, easeToward, trackProgress } from "./scroll-scrub";

// A 300vh section at 900px under a 61px header: the stage is 839px tall and pins at 61px.
const HEADER = 61;
const SECTION = 2700;
const STAGE = 900 - HEADER;
const at = (scrollY: number) => trackProgress({ sectionTop: HEADER - scrollY, sectionHeight: SECTION, stageHeight: STAGE, stickyTop: HEADER });

test("the track starts at the first pixel of scroll: at scroll 0 the stage already sits where it pins", () => {
  assert.equal(at(0), 0);
  assert.ok(at(1) > 0, "no dead zone while the stage slides under the header");
  assert.equal(at((SECTION - STAGE) / 2), 0.5);
  assert.equal(at(SECTION - STAGE), 1);
  assert.equal(at(SECTION), 1);
  assert.equal(at(-50), 0); // overscroll at the top
});

test("progress depends on the stage's height, not the window's, so a collapsing phone toolbar does not move it", () => {
  const p = trackProgress({ sectionTop: -400, sectionHeight: 2532, stageHeight: 783, stickyTop: HEADER });
  // the same layout read while the toolbar is shown or hidden gives the same answer: innerHeight is not an input
  assert.equal(p, trackProgress({ sectionTop: -400, sectionHeight: 2532, stageHeight: 783, stickyTop: HEADER }));
  assert.equal(trackProgress({ sectionTop: 0, sectionHeight: 800, stageHeight: 800, stickyTop: 0 }), 0); // no track
});

test("the clip time follows progress and stops just short of the end", () => {
  assert.equal(clipTime(0, 10), 0);
  assert.equal(clipTime(0.5, 10), 4.975);
  assert.equal(clipTime(1, 10), 9.95);
  assert.equal(clipTime(2, 10), 9.95);
  assert.equal(clipTime(0.5, Number.NaN), 0); // metadata not loaded yet
  assert.equal(clipTime(0.5, 0.02), 0);
});

test("the playhead eases toward the scroll target and snaps when close", () => {
  assert.equal(easeToward(0, 1), 0.085);
  assert.equal(easeToward(0.9996, 1), 1);
  assert.equal(easeToward(0.5, 0.5), 0.5);
  let p = 0;
  for (let frame = 0; frame < 60; frame++) p = easeToward(p, 1);
  assert.ok(p > 0.99, "settled within a second at 60 fps");
});

test("three beats: the hero is crisp at the top of the track, the lockup at the bottom, faded beats are hidden", () => {
  assert.deepEqual(beatStyle(0, 0, 3), { opacity: 1, visible: true, translateY: -0 });
  assert.equal(beatStyle(0, 1, 3).visible, false);
  assert.equal(beatStyle(0, 2, 3).visible, false);
  assert.equal(beatStyle(0.5, 1, 3).opacity, 1);
  assert.equal(beatStyle(0.5, 0, 3).visible, false);
  assert.equal(beatStyle(1, 2, 3).opacity, 1);
  const between = beatStyle(0.155, 0, 3); // half way out of the first band
  assert.ok(between.opacity > 0.4 && between.opacity < 0.6);
  assert.equal(beatStyle(0.25, 1, 3).translateY, 8.5); // drifts up as the scroll passes it
  const single = beatStyle(0.3, 0, 1); // one caption: centred on the track, fading over all of it
  assert.ok(Math.abs(single.opacity - 0.896) < 1e-9 && single.visible && Math.abs(single.translateY - 6.8) < 1e-9);
});

test("the seeker keeps one seek in flight and runs only the latest target when it lands", () => {
  const video = { currentTime: 0, seeking: false };
  const seeker = createSeeker(video);
  seeker.seek(1);
  assert.equal(video.currentTime, 1);
  video.seeking = true;
  seeker.seek(2);
  seeker.seek(3);
  assert.equal(video.currentTime, 1, "no new seek while one decodes");
  video.seeking = false;
  seeker.onSeeked();
  assert.equal(video.currentTime, 3, "the latest target wins");
  seeker.onSeeked();
  assert.equal(video.currentTime, 3, "nothing pending");
  seeker.seek(3.01);
  assert.equal(video.currentTime, 3, "a step under 15 ms is not worth a seek");
});
