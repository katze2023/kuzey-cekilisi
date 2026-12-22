import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DISALLOWED_SINGLE_LINE_ERROR,
  UNSAFE_PAYLOAD_ERROR,
  assertNoUnsafePayload,
  assertSafeSingleLine,
  containsUnsafePayload,
  hasDisallowedSingleLineChars,
  sanitizePlainText,
} from './sanitize';

describe('sanitizePlainText', () => {
  it('strips NULL bytes, ASCII control chars, and Unicode Bidi spoofing characters', () => {
    const raw =
      'Merhaba\u0000\u0001\u0007\u0008\u000B\u000C\u000E\u001F\u007F \u202EDünya\u202C \u2066Kış\u2069!';
    assert.equal(sanitizePlainText(raw, 100, false), 'Merhaba Dünya Kış!');
  });

  it('converts newlines to spaces and strips < and > when allowNewlines is false', () => {
    const raw = '  Ayşe\r\n<Yılmaz>\n2027  ';
    assert.equal(sanitizePlainText(raw, 50, false), 'Ayşe Yılmaz 2027');
  });

  it('preserves newlines (normalized to LF) when allowNewlines is true', () => {
    const raw = '  Mutlu yıllar!\r\nYeni yılda sağlık ve huzur.\rSevgilerle.  ';
    assert.equal(
      sanitizePlainText(raw, 1000, true),
      'Mutlu yıllar!\nYeni yılda sağlık ve huzur.\nSevgilerle.',
    );
  });

  it('still strips NULL/control/bidi chars while preserving newlines when allowNewlines is true', () => {
    const raw = 'Satır 1\u0000\u202E\nSatır 2\u0007\u2066!';
    assert.equal(sanitizePlainText(raw, 200, true), 'Satır 1\nSatır 2!');
  });

  it('trims whitespace and truncates cleanly to maxLength', () => {
    const raw = '   Kuzey Çekilişi 2027 Uzun Başlık   ';
    const result = sanitizePlainText(raw, 14, false);
    assert.equal(result, 'Kuzey Çekilişi');
    assert.ok(result.length <= 14);
  });
});

describe('containsUnsafePayload', () => {
  it('detects script, iframe, svg, img, javascript:, vbscript:, data:, and inline event handlers', () => {
    const maliciousVectors = [
      '<script>alert(1)</script>',
      '<SCRIPT src="https://evil.test/x.js">',
      '<iframe src="https://evil.test"></iframe>',
      '<svg onload=alert(1)>',
      '<img src=x onerror=alert(1)>',
      'javascript:alert(document.cookie)',
      'JAVASCRIPT : void(0)',
      'foojavascript:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html,<script>alert(1)</script>',
      'mydata:image/svg+xml;base64,PHN2Zz4=',
      'foo onerror=alert(1)',
      'onclick = fetch("https://evil.test")',
      '<scr\u0000ipt>alert(1)</script>',
      'java\u202Escript:alert(1)',
    ];

    for (const vector of maliciousVectors) {
      assert.equal(
        containsUnsafePayload(vector),
        true,
        `Expected unsafe payload to be detected: ${JSON.stringify(vector)}`,
      );
    }
  });

  it('allows ordinary Turkish holiday letters, names, budgets, clues, and <3', () => {
    const safeInputs = [
      'Ayşe Yılmaz',
      '2027 Yılbaşı Çekilişi — Ekip A',
      '500 TL - 750 TL',
      'Kahve çekirdeği, bilim kurgu romanları (özellikle Dune!), sıcak kışlık atkı :)',
      'Yeni yılın sağlık, huzur ve bol kahkahayla geçsin! <3\nHarika bir 2027 dilerim.',
      'Seni çok seviyorum <3',
      'Bütçe < 500 TL olursa sevinirim',
      '10 üzerinden 10 bir yıl olsun!',
      'Sonuçta önemli olan düşünmek.',
    ];

    for (const safe of safeInputs) {
      assert.equal(
        containsUnsafePayload(safe),
        false,
        `Expected safe input not to be flagged: ${JSON.stringify(safe)}`,
      );
    }
  });

  it('assertNoUnsafePayload throws the exact Turkish error message', () => {
    assert.throws(
      () => assertNoUnsafePayload('Temiz başlık', '<img src=x onerror=alert(1)>'),
      (err: unknown) => err instanceof Error && err.message === UNSAFE_PAYLOAD_ERROR,
    );
  });

  it('hasDisallowedSingleLineChars and assertSafeSingleLine reject <, >, and newlines on single-line fields', () => {
    assert.equal(hasDisallowedSingleLineChars('Ayşe Yılmaz'), false);
    assert.equal(hasDisallowedSingleLineChars('500 TL - 750 TL'), false);
    assert.equal(hasDisallowedSingleLineChars('Ayşe <3'), true);
    assert.equal(hasDisallowedSingleLineChars('Ayşe > Yılmaz'), true);
    assert.equal(hasDisallowedSingleLineChars('Satır 1\nSatır 2'), true);
    assert.equal(hasDisallowedSingleLineChars('Satır 1\rSatır 2'), true);

    assert.doesNotThrow(() => assertSafeSingleLine('Ayşe Yılmaz', '500 TL'));
    assert.throws(
      () => assertSafeSingleLine('Temiz', 'Başlık < 2027'),
      (err: unknown) => err instanceof Error && err.message === DISALLOWED_SINGLE_LINE_ERROR,
    );
  });
});
