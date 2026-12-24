import { describe, expect, it } from 'vitest';

import type { Glyph, TextBlock } from '@/pdf/types';
import type { RubySpan } from '@/text/annotate';
import { lineRects, pickLocalJapaneseVoice, toReadAloudChunks } from '@/viewer/read-aloud-text';

/**
 * 1行の縦書きのかたまりを作る。字は上から下へ、1字 10×10。
 * @param text 文
 * @param rubies もとからあるルビ
 * @returns かたまり
 */
function blockOf(text: string, rubies: TextBlock['rubies'] = []): TextBlock {
  const glyphs: Glyph[] = Array.from(text, (ch, i) => ({
    ch,
    norm: ch,
    rect: { x1: 0, y1: -10 * (i + 1), x2: 10, y2: 0 - 10 * i },
    size: 10,
    hasRuby: false,
    fontName: 'f',
  }));
  return {
    text,
    glyphs,
    glyphIndexOfChar: glyphs.map((_, i) => i),
    direction: 'vertical',
    confidence: 1,
    rubies,
    rect: { x1: 0, y1: -10 * glyphs.length, x2: 10, y2: 0 },
  };
}

const span = (start: number, end: number, ruby: string): RubySpan => ({
  start,
  end,
  ruby,
  isAlways: false,
  word: { surface: '', reading: ruby, isUserFixed: false, before: '', after: '' },
});

describe('toReadAloudChunks', () => {
  it('句点があるとき、文ごとに分けて、漢字をルビの読みに置きかえる', () => {
    const chunks = toReadAloudChunks(
      [blockOf('雨だ。「傘。」')],
      [[span(0, 1, 'あめ'), span(4, 5, 'かさ')]],
    );
    expect(chunks.map((c) => c.spoken)).toEqual(['あめだ。', '「かさ。」']);
    expect(chunks.map((c) => c.glyphs.map((g) => g.ch).join(''))).toEqual(['雨だ。', '「傘。」']);
  });

  it('PDF にもとからルビがあるとき、その読みを使う', () => {
    const block = blockOf('宇宙へ', [{ start: 0, end: 2, reading: 'そら' }]);
    const chunks = toReadAloudChunks([block], [[span(0, 1, 'う'), span(1, 2, 'ちゅう')]]);
    expect(chunks.map((c) => c.spoken)).toEqual(['そらへ']);
  });

  it('記号だけの文のとき、読み上げない', () => {
    expect(toReadAloudChunks([blockOf('――')], [[]])).toEqual([]);
  });
});

describe('lineRects', () => {
  it('縦書きで行が変わるとき、行ごとの縦の帯になる', () => {
    const column = blockOf('あい').glyphs;
    const nextColumn = blockOf('う').glyphs.map((g) => ({
      ...g,
      rect: { x1: -20, y1: -10, x2: -10, y2: 0 },
    }));
    expect(lineRects([...column, ...nextColumn], true)).toEqual([
      { x1: 0, y1: -20, x2: 10, y2: 0 },
      { x1: -20, y1: -10, x2: -10, y2: 0 },
    ]);
  });
});

describe('pickLocalJapaneseVoice', () => {
  const voice = (lang: string, localService: boolean): SpeechSynthesisVoice => ({
    lang,
    localService,
    default: false,
    name: lang,
    voiceURI: lang,
  });

  it('端末の中の日本語の声がないとき、外で読み上げる声は選ばない', () => {
    expect(pickLocalJapaneseVoice([voice('ja-JP', false), voice('en-US', true)])).toBeUndefined();
  });

  it('端末の中の日本語の声があるとき、その声を選ぶ', () => {
    expect(pickLocalJapaneseVoice([voice('ja-JP', false), voice('ja_JP', true)])?.lang).toBe(
      'ja_JP',
    );
  });
});
