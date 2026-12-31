import { beforeAll, describe, expect, it } from 'vitest';

import { annotate } from '@/text/annotate';
import { toTokens } from '@/text/tokens';
import type { Token } from '@/text/types';

import { loadNodeTokenizer } from '../../helpers/node-dictionary';

/** 辞書を読み終えるまでの時間の上限（ミリ秒） */
const LOAD_TIMEOUT_MS = 60_000;

// 「土」の読みは語の切れ目と前後の書き方で決めるので、本物の辞書と正規化を通して確かめる
describe('「土」の読み', () => {
  let tokenize: (text: string) => Token[];

  beforeAll(async () => {
    const tokenizer = await loadNodeTokenizer();
    tokenize = (text) => toTokens(tokenizer.tokenize(text));
  }, LOAD_TIMEOUT_MS);

  const readingsOf = (text: string): string[] =>
    annotate(text, tokenize, { level: 'all', userDictionary: new Map() })
      .filter((span) => text.slice(span.start, span.end) === '土')
      .map((span) => span.ruby);

  it.each([
    '土から、緑の芽が一つ、顔を出しています。',
    '土の中に種があります。',
    '土に水をやる。',
    '赤い土を運ぶ。',
    '畑の土は黒い。',
    'お金、土、石を集める。',
    '金、土、石を集める。',
    '水と土と光が必要です。',
    '水、土を混ぜる。',
    '火・水・土・風',
    '砂・土・石',
    '土、日の光、水で育つ。',
    '土・日光・水',
    '土100gを量る。',
    '今日土をほった。',
    '3月10日土を入れかえた。',
    '石や土で道を作った。',
    '（土をのぞく）',
    '花だんの土作り',
  ])('土そのものを指す「%s」のとき、つち になる', (text) => {
    expect(readingsOf(text)).toEqual(['つち']);
  });

  it.each([
    '月・火・水・木・金・土',
    '月火水木金土',
    '日 月 火 水 木 金 土',
    '月　火　水　木　金　土　日',
    '日月火水木金土第2月曜は休みです。',
    '12月5日(土)',
    '12月5日（土）',
    '12月5日 土',
    '（金・土）',
    '土・日・祝日',
    '土、日は休みです。',
    '土，日は休みです。',
    '土と日は休みです。',
    '土・祝',
    '金、土に開きます。',
    '金と土に開きます。',
    '月・水・土',
    '月・水・土、午後は休み',
    '火・土はごみの日です。',
    '月～土',
    '月〜土 9:00',
    '月から土まで',
    '毎週土に集まります。',
    '第2土は休みです。',
    '第2・第4土',
    '土は休みです。',
    '土は9時からです。',
    '土 午前',
    '土の午後は休みです。',
    '練習は土のみです。',
  ])('曜日を指す「%s」のとき、ど になる', (text) => {
    expect(readingsOf(text)).toEqual(['ど']);
  });

  it.each(['土', '土7', '土 7 14 21 28', '土 9:00~12:00', '金9:00~17:00土9:00~12:00'])(
    '予定表の欄「%s」のとき、ど になる',
    (text) => {
      expect(readingsOf(text)).toEqual(['ど']);
    },
  );

  it.each(['培養土を使う。', '土質を調べる。'])(
    '熟語の一部の「%s」のとき、ど のままになる',
    (text) => {
      expect(readingsOf(text)).toEqual(['ど']);
    },
  );
});
