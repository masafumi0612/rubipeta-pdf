// 1字の「土」が、曜日（ど）か、地面の土（つち）かを、前後の書き方から決める
import type { Token } from './types';

/** 読みを決める字 */
const TARGET = '土';
const WEEKDAY_READING = 'ど';
const SOIL_READING = 'つち';

/** 曜日を並べるときの区切り（正規化したあとの字）。表の欄をつないだ文では空白になる */
const SEPARATOR = String.raw`[\s、,・/~〜\-]`;
/** 区切りのうち、語を1つずつ並べるもの */
const LIST_SEPARATOR = String.raw`[、,・/]`;
/** 時間や休みの書き方の頭。曜日のすぐ後に続く */
const SCHEDULE_HEAD = '午前|午後|朝|昼|夕|夜|祝|休|定休|第|毎|隔';

/** 前の書き方が、これだけで曜日と分かるもの */
const WEEKDAY_BEFORE: readonly RegExp[] = [
  // 第2土・毎週土
  /(?:第\s*[1-5一二三四五]|毎週|隔週)\s*$/u,
  // 月火水木金土・月 火 水 木 金 土・月・水・土（曜日が2つ以上並ぶ）
  new RegExp(
    `(?:^|[^\\p{Script=Han}お])(?:日${SEPARATOR}*)?(?:[月火水木金]${SEPARATOR}*){2,}$`,
    'u',
  ),
  // 月〜土・月から土・平日と土・金と土（水と土 は、水と地面の土のことが多いので入れない）
  /(?:^|[^\p{Script=Han}お])(?:[月火水木金]\s*(?:[~〜-]|から)|(?:平日|[月金])(?:と|や|か|および|または)?)\s*$/u,
];
/** 前に曜日の字が1つだけ、区切りをはさんで並ぶもの（火・土）。水、土を のように、物の名前のこともある */
const ONE_WEEKDAY_BEFORE = new RegExp(`(?:^|[^\\p{Script=Han}お])[月火水木金]${SEPARATOR}+$`, 'u');
/** 前が日付（12月5日 土） */
const DATE_BEFORE = /\d\s*日\s*$/u;
/** 前が開くかっこ */
const OPEN_BEFORE = /[([]\s*$/u;

/** 後ろの書き方が、これだけで曜日と分かるもの */
const WEEKDAY_AFTER: readonly RegExp[] = [
  // 土・日・土と日・土・祝（土、日の光 と 土・日光 は当てない）
  new RegExp(
    `^(?:${SEPARATOR}+|と|や|か|および|または)(?:日(?!の光|の当)|祝日?)(?!\\p{Script=Han})`,
    'u',
  ),
  // 土 9:00・土 9時・土 9〜12時（土 100g は当てない）
  /^は?\s*\d{1,2}\s*(?:[:時~〜]|-\s*\d)/u,
  // 土は休み・土の午後・土 午前
  new RegExp(`^(?:は、?お?|の|${SEPARATOR}+)(?:${SCHEDULE_HEAD})`, 'u'),
  // 土のみ営業
  /^のみ(?!込)/u,
  // 予定表の欄（土 7 14 21 28）
  /^[\d\s]+$/u,
];
/** 後ろに、曜日でない物の名前が並ぶ（金、土、石） */
const THING_AFTER = new RegExp(
  `^\\s*${LIST_SEPARATOR}\\s*(?!日(?!光)|(?:${SCHEDULE_HEAD}))\\p{Script=Han}`,
  'u',
);
/** 後ろが、物の名前に付くことの多い助詞（水、土を混ぜる） */
const THING_PARTICLE_AFTER = /^[をがで]/u;
/** 後ろが閉じるかっこ */
const CLOSE_AFTER = /^\s*[)\]]/u;
/** 後ろで文が切れるか、仮名でない字が続く */
const BREAK_AFTER = /^(?:$|[^\p{Script=Hiragana}])/u;
/** 後ろの「土」と熟語を作らない名詞の種類。時を表す語（今日土を）と、数に付く語（10日土を） */
const NOT_COMPOUND_HEADS: ReadonlySet<string> = new Set(['副詞可能', '接尾']);
/** 漢字だけの書き方 */
const ALL_KANJI = /^\p{Script=Han}+$/u;

/**
 * 1字の語の「土」の読みを、前後の書き方から決める。
 * kuromoji は1字の「土」をいつも「ど」と読むので、曜日と分かる書き方のほかは「つち」にする。
 * @param tokens 語の並び
 * @param index 読みを決める語の位置
 * @returns 読み（平仮名）。「土」でない語と、熟語の一部（培養土・土質）で kuromoji の読みのままでよいときは undefined
 */
export function readSoilOrSaturday(tokens: readonly Token[], index: number): string | undefined {
  if (tokens[index]?.surface !== TARGET) {
    return undefined;
  }
  const before = joinSurfaces(tokens.slice(0, index));
  const after = joinSurfaces(tokens.slice(index + 1));
  if (isWeekday(before, after)) {
    return WEEKDAY_READING;
  }
  return isPartOfCompound(tokens[index - 1], tokens[index + 1]) ? undefined : SOIL_READING;
}

/**
 * 語の書き方をつなぐ。
 * @param tokens 語の並び
 * @returns つないだ書き方
 */
function joinSurfaces(tokens: readonly Token[]): string {
  return tokens.map((token) => token.surface).join('');
}

/**
 * 前後の書き方が、曜日の「土」のものか。
 * @param before 「土」より前の文
 * @param after 「土」より後ろの文
 * @returns 曜日なら true
 */
function isWeekday(before: string, after: string): boolean {
  // 予定表の見出しの欄。文の一部でない「土」は、曜日のことが多い
  if (before.trim() === '' && after.trim() === '') {
    return true;
  }
  if (WEEKDAY_AFTER.some((pattern) => pattern.test(after))) {
    return true;
  }
  if (THING_AFTER.test(after)) {
    return false;
  }
  return (
    WEEKDAY_BEFORE.some((pattern) => pattern.test(before)) ||
    (ONE_WEEKDAY_BEFORE.test(before) && !THING_PARTICLE_AFTER.test(after)) ||
    (DATE_BEFORE.test(before) && BREAK_AFTER.test(after)) ||
    (OPEN_BEFORE.test(before) && CLOSE_AFTER.test(after))
  );
}

/**
 * 「土」が、kuromoji の辞書にない熟語の一部か（培養土・土質）。
 * @param previous 前の語
 * @param next 後ろの語
 * @returns 熟語の一部なら true
 */
function isPartOfCompound(previous: Token | undefined, next: Token | undefined): boolean {
  return (
    (isKanjiNoun(previous) && !NOT_COMPOUND_HEADS.has(previous?.posDetails[0] ?? '')) ||
    (isKanjiNoun(next) && next?.surface.length === 1)
  );
}

/**
 * 漢字だけの名詞か。
 * @param token 語。並びの外なら undefined
 * @returns 漢字だけの名詞なら true
 */
function isKanjiNoun(token: Token | undefined): boolean {
  return token?.pos === '名詞' && ALL_KANJI.test(token.surface);
}
