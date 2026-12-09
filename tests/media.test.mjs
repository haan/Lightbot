import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMedia } from '../src/lightbot/lightbot.view.canvas.ui.media.js';

function audioFixture() {
  const media = createMedia();
  const audio = {
    src: '', muted: true, paused: true, currentTime: 0, loads: 0,
    load() { this.loads++; this.currentTime = 0; },
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  media.audioEl = audio;
  media.syncAudioButtonState = () => {};
  return { media, audio };
}

test('muted navigation never assigns or loads music; enabling selects the latest screen', () => {
  const { media, audio } = audioFixture();
  media.playMenuAudio();
  media.playGameAudio();
  media.playMenuAudio();
  media.playGameAudio();
  assert.equal(audio.src, '');
  assert.equal(audio.loads, 0);
  assert.equal(audio.paused, true);
  media.toggleAudioOn();
  assert.equal(audio.src, media.audio.game);
  assert.equal(audio.loads, 1);
  assert.equal(audio.muted, false);
  assert.equal(audio.paused, false);
});

test('same-track navigation and unmuting resume; muted track changes load only on enable', () => {
  const { media, audio } = audioFixture();
  media.playMenuAudio();
  media.toggleAudioOn();
  audio.currentTime = 12;
  media.playMenuAudio();
  assert.equal(audio.loads, 1);
  assert.equal(audio.currentTime, 12);
  media.toggleAudioOff();
  assert.equal(audio.paused, true);
  assert.equal(audio.muted, true);
  media.toggleAudioOn();
  assert.equal(audio.loads, 1);
  assert.equal(audio.currentTime, 12);

  media.toggleAudioOff();
  media.playGameAudio();
  assert.equal(audio.src, media.audio.menu);
  assert.equal(audio.loads, 1);
  assert.equal(audio.paused, true);
  media.toggleAudioOn();
  assert.equal(audio.src, media.audio.game);
  assert.equal(audio.loads, 2);
  assert.equal(audio.currentTime, 0);
  media.playMenuAudio();
  assert.equal(audio.src, media.audio.menu);
  assert.equal(audio.loads, 3);
  assert.equal(audio.paused, false);
});

test('immutable music URLs contain the content hash of the shipped files', () => {
  for (const [track, path] of Object.entries(createMedia().audio)) {
    const bytes = readFileSync(new URL('../public/' + path, import.meta.url));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    assert.equal(path, `media/audio/${track}.${hash}.mp3`);
  }
});
