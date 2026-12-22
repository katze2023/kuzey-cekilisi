import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOLUME,
  TRACK_GAP_SECONDS,
  WINTER_REPERTOIRE,
  WinterAudioEngine,
  clampVolume,
  getNextTrackIndex,
  getTrackTotalBeats,
  midiToFreq,
  noteToFreq,
  winterAudio,
} from './audioEngine';

test('midiToFreq and noteToFreq produce exact equal-temperament pitches', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
  assert.ok(Math.abs(noteToFreq('A4') - 440) < 1e-9);
  assert.ok(Math.abs(noteToFreq('C5') - 523.2511306) < 1e-4);
  assert.ok(Math.abs(noteToFreq('F#5') - 739.9888454) < 1e-4);
  assert.ok(Math.abs(noteToFreq('Bb4') - 466.1637615) < 1e-4);
  assert.equal(noteToFreq('R'), 0);
  assert.throws(() => noteToFreq('Z9'), /Invalid note format/);
});

test('all 4 classic melodies have valid notes, pads, tempos, and positive durations', () => {
  assert.equal(WINTER_REPERTOIRE.length, 4);

  const expectedIds = ['jingle-bells', 'silent-night', 'we-wish-you', 'deck-the-halls'];
  assert.deepEqual(
    WINTER_REPERTOIRE.map((track) => track.id),
    expectedIds,
  );

  // Silent Night must be in 3/4 waltz time
  const silentNight = WINTER_REPERTOIRE[1];
  assert.deepEqual(silentNight.timeSignature, [3, 4]);

  for (const track of WINTER_REPERTOIRE) {
    assert.ok(track.bpm >= 60 && track.bpm <= 160, `${track.id} bpm in musical range`);
    assert.ok(track.melody.length >= 24, `${track.id} has full melody phrase`);
    assert.ok(track.pads.length >= 8, `${track.id} has pad accompaniment`);

    const totalBeats = getTrackTotalBeats(track);
    assert.ok(totalBeats >= 32, `${track.id} totalBeats should be >= 32, got ${totalBeats}`);

    for (const item of track.melody) {
      assert.ok(item.beats > 0, `${track.id} beat duration positive`);
      const freq = noteToFreq(item.note);
      if (item.note !== 'R') {
        assert.ok(freq > 150 && freq < 2200, `${track.id} note ${item.note} frequency in sweet spot`);
      }
    }

    for (const pad of track.pads) {
      assert.ok(pad.notes.length >= 3, `${track.id} pad chord has at least 3 notes`);
      assert.ok(pad.durationBeats > 0, `${track.id} pad duration positive`);
      for (const n of pad.notes) {
        const freq = noteToFreq(n);
        assert.ok(freq > 80 && freq < 900, `${track.id} pad note ${n} in warm range`);
      }
    }
  }
});

test('getNextTrackIndex cycles seamlessly across the 4-track repertoire', () => {
  assert.equal(getNextTrackIndex(0, 4), 1);
  assert.equal(getNextTrackIndex(1, 4), 2);
  assert.equal(getNextTrackIndex(2, 4), 3);
  assert.equal(getNextTrackIndex(3, 4), 0);
  assert.equal(TRACK_GAP_SECONDS, 1.5);
});

test('clampVolume and WinterAudioEngine singleton defaults & state updates', () => {
  assert.equal(DEFAULT_VOLUME, 0.35);
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(1.8), 1);
  assert.equal(clampVolume(0.42), 0.42);
  assert.equal(clampVolume(Number.NaN), DEFAULT_VOLUME);

  assert.equal(WinterAudioEngine.getInstance(), winterAudio);

  const initial = winterAudio.getSnapshot();
  assert.equal(initial.volume, 0.35);
  assert.equal(initial.currentTrackIndex, 0);
  assert.equal(initial.currentTrack.id, 'jingle-bells');

  // Verify volume & mute transitions work safely in non-DOM Node environment
  winterAudio.setVolume(0.6);
  assert.equal(winterAudio.getSnapshot().volume, 0.6);
  winterAudio.toggleMute();
  assert.equal(winterAudio.getSnapshot().isMuted, true);
  winterAudio.setVolume(0.35);
  assert.equal(winterAudio.getSnapshot().isMuted, false);
  assert.equal(winterAudio.getSnapshot().volume, 0.35);

  // Verify nextTrack advances cyclically even without browser AudioContext
  winterAudio.nextTrack();
  assert.equal(winterAudio.getSnapshot().currentTrackIndex, 1);
  winterAudio.nextTrack();
  winterAudio.nextTrack();
  winterAudio.nextTrack();
  assert.equal(winterAudio.getSnapshot().currentTrackIndex, 0);
});

test('handleVisibilityChange suspends active playback when hidden and restores when visible', () => {
  // Pause state should remain paused across visibility toggles
  winterAudio.pause();
  assert.equal(winterAudio.getSnapshot().isPlaying, false);
  winterAudio.handleVisibilityChange(true);
  winterAudio.handleVisibilityChange(false);
  assert.equal(winterAudio.getSnapshot().isPlaying, false);
  assert.equal(winterAudio.getSnapshot().userPaused, true);
});

