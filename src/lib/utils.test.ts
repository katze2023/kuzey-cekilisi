import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTurkishGenitive,
  formatTurkishPossessiveTreeTitle,
  formatTurkishTreeActionLabel,
  getTurkishGenitiveSuffix,
  getTurkishSuffix,
  isAiStudioDevOrigin,
  resolveShareableOrigin,
} from './utils';

test('getTurkishSuffix computes the exact Turkish genitive suffix across all 8 vowel harmony and consonant/vowel combinations', () => {
  // Back unrounded (a, ı)
  assert.equal(getTurkishSuffix('Burak'), "'ın");
  assert.equal(getTurkishSuffix('Anıl'), "'ın");
  assert.equal(getTurkishSuffix('Fatih Kaya'), "'nın");
  assert.equal(getTurkishSuffix('Aslı'), "'nın");

  // Front unrounded (e, i)
  assert.equal(getTurkishSuffix('Fatih'), "'in");
  assert.equal(getTurkishSuffix('Emir'), "'in");
  assert.equal(getTurkishSuffix('Ayşe'), "'nin");
  assert.equal(getTurkishSuffix('Ali'), "'nin");

  // Back rounded (o, u)
  assert.equal(getTurkishSuffix('Uğur'), "'un");
  assert.equal(getTurkishSuffix('Şenol'), "'un");
  assert.equal(getTurkishSuffix('Arzu'), "'nun");
  assert.equal(getTurkishSuffix('Leo'), "'nun");

  // Front rounded (ö, ü)
  assert.equal(getTurkishSuffix('Özgür'), "'ün");
  assert.equal(getTurkishSuffix('Gül'), "'ün");
  assert.equal(getTurkishSuffix('Öykü'), "'nün");

  // Optional bare suffix (withApostrophe = false)
  assert.equal(getTurkishSuffix('Fatih', false), 'in');
  assert.equal(getTurkishSuffix('Fatih Kaya', false), 'nın');
  assert.equal(getTurkishSuffix('Uğur', false), 'un');
  assert.equal(getTurkishSuffix('Öykü', false), 'nün');
});

test('getTurkishSuffix handles uppercase Turkish characters (İ, I, Ö, Ü) and trailing digits', () => {
  assert.equal(getTurkishSuffix('FATİH'), "'in");
  assert.equal(getTurkishSuffix('FATİH KAYA'), "'nın");
  assert.equal(getTurkishSuffix('ANIL'), "'ın");
  assert.equal(getTurkishSuffix('ÖZGÜR'), "'ün");
  assert.equal(getTurkishSuffix('ÖYKÜ'), "'nün");
  assert.equal(getTurkishSuffix('fatih2'), "'nin"); // 2 -> iki -> 'nin
  assert.equal(getTurkishSuffix('fatih3'), "'ün"); // 3 -> üç -> 'ün
  assert.equal(getTurkishGenitiveSuffix(''), 'in');
  assert.equal(appendTurkishGenitive('Fatih Kaya'), "Fatih Kaya'nın");
  assert.equal(formatTurkishPossessiveTreeTitle('Fatih Kaya'), "Fatih Kaya'nın Yılbaşı Ağacı");
  assert.equal(formatTurkishTreeActionLabel('Fatih Kaya'), "🎄 Fatih Kaya'nın Ağacına Mektup Bırak");
});

test('resolveShareableOrigin and isAiStudioDevOrigin rewrite ais-dev origins to ais-pre', () => {
  assert.equal(isAiStudioDevOrigin('https://ais-dev-abc123.run.app'), true);
  assert.equal(isAiStudioDevOrigin('https://ais-pre-abc123.run.app'), false);
  assert.equal(isAiStudioDevOrigin('https://example.com'), false);

  assert.equal(
    resolveShareableOrigin('https://ais-dev-abc123.run.app'),
    'https://ais-pre-abc123.run.app',
  );
  assert.equal(
    resolveShareableOrigin('https://example.com'),
    'https://example.com',
  );
});
