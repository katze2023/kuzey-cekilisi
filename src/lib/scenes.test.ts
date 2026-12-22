import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCENE_ID,
  SCENE_IDS,
  WINTER_SCENES,
  getNextSceneId,
  getPrevSceneId,
  getSceneById,
  getSceneByIndex,
  getSceneCssVariables,
  getSceneIndex,
  isSceneId,
  pickNextVisitSceneId,
} from './scenes';
import {
  DEPTH_Z_INDEX,
  SCENE_CASTS,
  STAGE_LAYER_Z_INDEX,
  evaluateFigurePose,
  getActorsByDepth,
  getFigureCssMotion,
  getSceneCast,
  type FigureDepth,
  type FigureKind,
} from './livingFigures';

test('WINTER_SCENES contains all 4 selectable scenes with requested names, assets and palettes', () => {
  assert.equal(WINTER_SCENES.length, 4);
  assert.equal(DEFAULT_SCENE_ID, 'alpine-castle');

  assert.deepEqual(SCENE_IDS, [
    'alpine-castle',
    'nutcracker-workshop',
    'ice-rink-square',
    'fireside-tree',
  ]);

  assert.equal(getSceneById('alpine-castle').name, 'Buzdan Şato');
  assert.equal(getSceneById('nutcracker-workshop').name, "Noel Baba'nın Atölyesi");
  assert.equal(getSceneById('ice-rink-square').name, 'Karlı Şehir Meydanı');
  assert.equal(getSceneById('fireside-tree').name, 'Şömine & Yılbaşı Ağacı');

  assert.equal(
    getSceneById('alpine-castle').imageSrc,
    '/scenes/alpine-castle-desktop.webp',
  );
  assert.equal(
    getSceneById('nutcracker-workshop').imageSrc,
    '/scenes/nutcracker-workshop-desktop.webp',
  );
  assert.equal(
    getSceneById('ice-rink-square').imageSrc,
    '/scenes/ice-rink-square-desktop.webp',
  );
  assert.equal(
    getSceneById('fireside-tree').imageSrc,
    '/scenes/fireside-tree-desktop.webp',
  );

  const motifs = new Set<string>();
  const accents = new Set<string>();
  for (const scene of WINTER_SCENES) {
    assert.ok(scene.name.length > 2);
    assert.ok(scene.swatchColor.startsWith('#'));
    assert.ok(scene.imageSrc.startsWith('/scenes/') && scene.imageSrc.endsWith('-desktop.webp'));
    assert.ok(scene.mobileImageSrc.startsWith('/scenes/') && scene.mobileImageSrc.endsWith('-mobile.webp'));
    assert.ok(scene.thumbSrc.startsWith('/scenes/') && scene.thumbSrc.endsWith('-thumb.webp'));
    assert.ok(scene.fallbackImageSrc.startsWith('/'));
    assert.ok(scene.atmosphere.glitterColors.length >= 4);
    assert.ok(
      scene.atmosphere.snowOpacityScale > 0 && scene.atmosphere.snowOpacityScale <= 1,
    );
    assert.equal(isSceneId(scene.id), true);

    // Every scene provides bespoke panel and invitation theme tokens
    motifs.add(scene.invitation.motif);
    accents.add(scene.panel.accent);
    assert.ok(scene.invitation.themeLabel.length > 5);
    assert.ok(scene.invitation.confettiColors.length >= 5);

    const vars = getSceneCssVariables(scene);
    assert.equal(vars['--panel-accent'], scene.panel.accent);
    assert.equal(vars['--panel-bg'], scene.panel.cardBg);
    assert.equal(vars['--panel-cta-bg'], scene.panel.ctaBg);
  }
  assert.equal(motifs.size, 4, 'Each scene should have a unique invitation motif');
  assert.equal(accents.size, 4, 'Each scene should have a distinct panel accent color');
  assert.equal(isSceneId('non-existent'), false);
});

test('getSceneById, getNextSceneId, getPrevSceneId and index helpers cycle safely', () => {
  assert.equal(getSceneById('ice-rink-square').name, 'Karlı Şehir Meydanı');
  assert.equal(getSceneById('unknown-id').id, DEFAULT_SCENE_ID);

  assert.equal(getNextSceneId('alpine-castle'), 'nutcracker-workshop');
  assert.equal(getNextSceneId('nutcracker-workshop'), 'ice-rink-square');
  assert.equal(getNextSceneId('ice-rink-square'), 'fireside-tree');
  assert.equal(getNextSceneId('fireside-tree'), 'alpine-castle');

  assert.equal(getPrevSceneId('alpine-castle'), 'fireside-tree');
  assert.equal(getPrevSceneId('fireside-tree'), 'ice-rink-square');
  assert.equal(getPrevSceneId('ice-rink-square'), 'nutcracker-workshop');
  assert.equal(getPrevSceneId('nutcracker-workshop'), 'alpine-castle');

  assert.equal(getSceneIndex('ice-rink-square'), 2);
  assert.equal(getSceneIndex('invalid'), 0);
  assert.equal(getSceneByIndex(-1).id, 'fireside-tree');
  assert.equal(getSceneByIndex(5).id, 'nutcracker-workshop');
});

test('pickNextVisitSceneId always picks a valid scene different from the previous scene', () => {
  for (const prev of SCENE_IDS) {
    const pickedForPrev = new Set<string>();
    for (const r of [0, 0.1, 0.34, 0.67, 0.999]) {
      const next = pickNextVisitSceneId(prev, r);
      assert.equal(isSceneId(next), true);
      assert.notEqual(next, prev, `Should not repeat previous scene ${prev}`);
      pickedForPrev.add(next);
    }
    assert.equal(
      pickedForPrev.size,
      SCENE_IDS.length - 1,
      'Should cover all remaining scenes across random values',
    );
  }

  // First visit (no stored scene or invalid stored scene) selects across all 4 scenes
  assert.equal(pickNextVisitSceneId(null, 0), SCENE_IDS[0]);
  assert.equal(pickNextVisitSceneId('invalid-scene', 0.99), SCENE_IDS[SCENE_IDS.length - 1]);
});

test('SCENE_CASTS covers every scene, all 3 depth layers, and all requested holiday figure categories', () => {
  const allKinds = new Set<FigureKind>();
  const depths: FigureDepth[] = ['far', 'mid', 'near'];

  for (const scene of WINTER_SCENES) {
    const cast = getSceneCast(scene.id);
    assert.equal(cast.sceneId, scene.id);
    assert.ok(cast.actors.length >= 7, `Scene ${scene.id} should have rich animated life`);
    for (const depth of depths) {
      const layerActors = getActorsByDepth(scene.id, depth);
      assert.ok(
        layerActors.length >= 1,
        `Scene ${scene.id} must place at least 1 figure in depth layer '${depth}'`,
      );
    }
    for (const actor of cast.actors) {
      allKinds.add(actor.kind);
    }
  }

  const expectedKinds: FigureKind[] = [
    'santa-sleigh',
    'santa-walker',
    'elf',
    'wooden-soldier',
    'wooden-ballerina',
    'rocking-horse',
    'deer',
    'arctic-fox',
    'fireside-cat',
    'winter-bird',
    'winter-dog',
    'ice-skater',
    'skater-couple',
    'festive-stroller',
  ];

  for (const kind of expectedKinds) {
    assert.ok(allKinds.has(kind), `Missing figure kind: ${kind}`);
  }
});

test('STAGE_LAYER_Z_INDEX interleaves far, mid, and near figure planes with mist and snow', () => {
  assert.ok(STAGE_LAYER_Z_INDEX.backdrop < DEPTH_Z_INDEX.far);
  assert.ok(DEPTH_Z_INDEX.far < STAGE_LAYER_Z_INDEX.mist);
  assert.ok(STAGE_LAYER_Z_INDEX.mist < DEPTH_Z_INDEX.mid);
  assert.ok(DEPTH_Z_INDEX.mid < STAGE_LAYER_Z_INDEX.snowCanvas);
  assert.ok(STAGE_LAYER_Z_INDEX.snowCanvas < DEPTH_Z_INDEX.near);
  assert.ok(DEPTH_Z_INDEX.near < STAGE_LAYER_Z_INDEX.glassOverlay);
});

test('getFigureCssMotion returns valid CSS classes and positive durations for every actor', () => {
  for (const scene of WINTER_SCENES) {
    const cast = SCENE_CASTS[scene.id];
    for (const actor of cast.actors) {
      const cssMotion = getFigureCssMotion(actor);
      assert.ok(cssMotion.trackClass.startsWith('figure-track-'));
      assert.ok(cssMotion.bodyClass.startsWith('figure-body-'));
      assert.ok(cssMotion.trackDurationSec > 0 && Number.isFinite(cssMotion.trackDurationSec));
      assert.ok(cssMotion.bodyDurationSec > 0 && Number.isFinite(cssMotion.bodyDurationSec));
      assert.ok(cssMotion.trackDelaySec <= 0 && cssMotion.bodyDelaySec <= 0);
    }
  }
});

test('evaluateFigurePose produces finite bounded poses across timestamps and viewports', () => {
  const viewports = [
    { w: 375, h: 812 },
    { w: 1440, h: 900 },
  ];
  const timestamps = [0, 1.5, 7.25, 42.8];

  for (const scene of WINTER_SCENES) {
    const cast = SCENE_CASTS[scene.id];
    for (const actor of cast.actors) {
      for (const vp of viewports) {
        for (const t of timestamps) {
          const pose = evaluateFigurePose(actor, t, vp.w, vp.h, 0.5);
          assert.ok(Number.isFinite(pose.x));
          assert.ok(Number.isFinite(pose.y));
          assert.ok(Number.isFinite(pose.scale) && pose.scale > 0);
          assert.ok(Number.isFinite(pose.tiltRad));
          assert.ok(Number.isFinite(pose.spinScaleX) && Math.abs(pose.spinScaleX) >= 0.25);
          assert.ok(pose.facing === 1 || pose.facing === -1);
          assert.ok(pose.alpha >= 0 && pose.alpha <= 1);
        }
      }
    }
  }
});
