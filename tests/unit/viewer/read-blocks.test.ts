import { describe, expect, it, vi } from 'vitest';

import type { RubySpan } from '@/text/annotate';
import { readBlocks, type ReadTexts } from '@/viewer/read-blocks';

import { blockOf, rowGlyphs, SIZE } from './make-glyphs';

/**
 * 文の頭の字にルビを1つ付ける（どの文で問い合わせたか分かるよう、ルビは文そのものにする）。
 * @param text 文
 * @returns ルビを付ける所
 */
function spanAtHead(text: string): RubySpan[] {
  return [
    {
      start: 0,
      end: 1,
      ruby: text,
      isAlways: false,
      word: { surface: text, reading: text, isUserFixed: false, before: '', after: '' },
    },
  ];
}

describe('readBlocks', () => {
  it('字の間が大きく空いた所で区切って問い合わせ、ルビの位置をかたまりの文の位置に戻す', async () => {
    const form = blockOf(
      [...rowGlyphs('令和', 0, 0), ...rowGlyphs('年', 4 * SIZE, 0)],
      'horizontal',
    );
    const plain = blockOf(rowGlyphs('今日', 0, 40), 'horizontal');
    const readTexts = vi.fn<ReadTexts>((texts) =>
      Promise.resolve({ ok: true, value: texts.map(spanAtHead) }),
    );

    const result = await readBlocks([form, plain], readTexts, 'all', new Map());

    expect(readTexts).toHaveBeenCalledWith(['令和', '年', '今日'], 'all', new Map());
    expect(result.ok && result.value.map((spans) => spans.map((span) => span.start))).toEqual([
      [0, 2],
      [0],
    ]);
    expect(result.ok && result.value[0]?.map((span) => span.ruby)).toEqual(['令和', '年']);
  });

  it('問い合わせに失敗したときは、その失敗をそのまま返す', async () => {
    const readTexts: ReadTexts = () =>
      Promise.resolve({ ok: false, error: 'dictionary-unavailable' });

    const result = await readBlocks(
      [blockOf(rowGlyphs('今日', 0, 0), 'horizontal')],
      readTexts,
      'all',
      new Map(),
    );

    expect(result).toEqual({ ok: false, error: 'dictionary-unavailable' });
  });
});
