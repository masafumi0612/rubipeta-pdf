import { beforeAll, describe, expect, it } from 'vitest';

import { annotate } from '@/text/annotate';
import { toTokens } from '@/text/tokens';
import type { Token } from '@/text/types';

import { loadNodeTokenizer } from '../../helpers/node-dictionary';

// 曜日の「土」は前後の書き方と品詞で決めるので、本物の辞書と正規化を通して確かめる
describe('「土」の読み', () => {
  let tokenize: (text: string) => Token[];

  beforeAll(async () => {
    const tokenizer = await loadNodeTokenizer();
    tokenize = (text) => toTokens(tokenizer.tokenize(text));
  }, 60_000);

  const readingsOfTsuchi = (text: string): string[] =>
    annotate(text, tokenize, { level: 'all', userDictionary: new Map() })
      .filter((span) => text.slice(span.start, span.end) === '土')
      .map((span) => span.ruby);

  it.each([
    '土から、緑の芽が一つ、顔を出しています。',
    '土の中に種があります。',
    '土に水をやる。',
    '赤い土を運ぶ。',
    'お金、土、石を集める。',
  ])('土そのものを指す「%s」のとき、つち になる', (text) => {
    expect(readingsOfTsuchi(text)).toEqual(['つち']);
  });

  it.each([
    '月・火・水・木・金・土',
    '月火水木金土',
    '12月5日(土)',
    '12月5日（土）',
    '土・日・祝日',
    '土、日は休みです。',
    '土，日は休みです。',
    '金、土に開きます。',
    '月・水・土',
    '火・土はごみの日です。',
    '火・木・土',
    '毎週土に集まります。',
  ])('曜日を指す「%s」のとき、ど になる', (text) => {
    expect(readingsOfTsuchi(text)).toEqual(['ど']);
  });
});
