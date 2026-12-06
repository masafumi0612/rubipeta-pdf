import { describe, expect, it } from 'vitest';

import { analysisCuts } from '@/pdf/analysis-cuts';

import { blockOf, columnGlyphs, rowGlyphs, SIZE } from '../viewer/make-glyphs';

describe('analysisCuts', () => {
  it('記入欄の「令和　　年　　期」のとき、詰まった「令和」の後ろだけで区切る', () => {
    const glyphs = [
      ...rowGlyphs('令和', 0, 0),
      ...rowGlyphs('年', 4 * SIZE, 0),
      ...rowGlyphs('期', 7 * SIZE, 0),
    ];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([2]);
  });

  it('縦書きで「令和」の下が空いているとき、「令和」の後ろで区切る', () => {
    const glyphs = [...columnGlyphs('令和', 0, 100), ...columnGlyphs('年', 0, 100 - 4 * SIZE)];

    expect(analysisCuts(blockOf(glyphs, 'vertical'))).toEqual([2]);
  });

  it('「氏　名」のように1字ずつ離して書いた言葉は、区切らない', () => {
    const glyphs = [...rowGlyphs('氏', 0, 0), ...rowGlyphs('名', 2 * SIZE, 0)];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([]);
  });

  it('「住　所　東京都」のとき、離して書いた「住所」は区切らず、詰まった「東京都」の前で区切る', () => {
    const glyphs = [
      ...rowGlyphs('住', 0, 0),
      ...rowGlyphs('所', 2 * SIZE, 0),
      ...rowGlyphs('東京都', 4 * SIZE, 0),
    ];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([2]);
  });

  it('すきまが字の半分ほどのときは、区切らない', () => {
    const glyphs = [...rowGlyphs('令和', 0, 0), ...rowGlyphs('年度', 2.5 * SIZE, 0)];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([]);
  });

  it('詰まって続く文は、区切らない', () => {
    expect(analysisCuts(blockOf(rowGlyphs('今日は晴れです', 0, 0), 'horizontal'))).toEqual([]);
  });

  it('次の行に移ったところは、すきまと見なさず区切らない', () => {
    const glyphs = [...rowGlyphs('読書の', 0, 20), ...rowGlyphs('秋です', 0, 0)];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([]);
  });

  it('字が2つの番号で表される字のとき、区切る位置は UTF-16 の番号で数える', () => {
    const glyphs = [...rowGlyphs('𠮟る', 0, 0), ...rowGlyphs('年', 4 * SIZE, 0)];

    expect(analysisCuts(blockOf(glyphs, 'horizontal'))).toEqual([3]);
  });
});
