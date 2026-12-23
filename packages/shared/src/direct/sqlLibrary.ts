import type { LibraryListQuery } from '../api/apiClient';
import type { LibraryChanges, LibraryPage, LibrarySort, LiveChannel, MasterCard, ProgrammeMatch } from '../api/types';
import type { GuideProgramme } from './xmltv';
import { NORMALIZER_RULES, unpacker, type PackedMaster } from './libraryCodec';
import { KEY_ARTICLES } from './normalizer/parser';
import { appLog, errorMessage } from '../utils/logger';
import { lowSourceOf, masterIdText, savedItem, versionsOf, type Master, type NormalizerItem } from './normalizer/pipeline';
import { sha1Hex } from './normalizer/sha1';
import { nameRow, type NameRow } from './nameRow';
import * as tags from './normalizer/tags';
import { coverQuality, listLanguageScope, type LanguageScope } from '../profiles/contentLanguages';

export type SqlValue = string | number | null;

/**
 * An SQLite database reached through the app's native code (TV/phone: Android's own SQLite, D-121). Only features of
 * SQLite 3.9 (Android 7) are used.
 */
export interface SqlDatabase {
  /** Runs each statement once per row of parameters (once without `rows`), all in one transaction. */
  run(statements: { sql: string; rows?: SqlValue[][] }[]): Promise<void>;
  /** The rows of a query, each an array of its columns' values. */
  query(sql: string, params?: SqlValue[]): Promise<SqlValue[][]>;
  /** How long calls waited behind others since the last ask (TV and phone, DECISIONS.md#d-259). */
  waits?(): DbWaits | undefined;
}

export interface DbWaits {
  calls: number;
  totalMs: number;
  longestMs: number;
}

export type LibraryKind = 'movie' | 'series';

/** What the database holds for one account and kind. */
export interface SqlLibraryKind {
  table: string;
  builtAt: string;
  /** Changes only when the titles do, unlike `builtAt`: what is worked out from them is kept until then (DECISIONS.md#d-260). */
  version: string;
  /** Built with the current title rules (D-133); otherwise shown, but out of date. */
  current: boolean;
  /** Saved before D-133: whole titles packed in `${table}_d`, not the provider's items. */
  packed: boolean;
  count: number;
  sorts: LibrarySort[];
  prefixes: string[];
  /**
   * The orders made so far, each a table of row numbers (`${table}_o<column>`, D-135); null for a library that keeps
   * them as columns (built before D-135).
   */
  orders: string[] | null;
  /** A fingerprint of the provider's list it was built from (D-135): the same list again needs no comparing. */
  fingerprint: string | null;
  /** A fingerprint of the split and merge rules it was grouped with (issue #243); empty without rules. */
  ruleSig: string;
}

/**
 * A split or merge the user made (issue #243, DECISIONS.md#d-185), per account and kind: `split` takes the item `src`
 * (a stream id) out of its title; `merge` sends every item of the group `src` (a group key) to the group `dst`.
 */
export interface TitleRule {
  rule: 'split' | 'merge';
  src: string;
  dst: string;
}

/** Rows written per statement batch (one native call). */
const WRITE_BATCH = 1000;
/** Names per call of `parseNames`. */
const PARSE_BATCH = 2000;
/** How long the last build's tables stay after a new one is in place. */
const RETIRE_MS = 60_000;
/**
 * An update changes the library in place when at most this share of the items is grouped again (D-135); more, and a new
 * library is built beside it.
 */
const IN_PLACE_SHARE = 0.2;
/** The grouping steps that group the changed keys (`_p` to `_g`), before the items are written. */
/** The grouping steps run before choosing to update in place: up to the groups (`_g`). */
const GROUPED_KEYS = 6;
/** The first grouping steps, up to finding the merges whose key changed (issue #311). */
const RENAMED_KEYS = 4;
/** Rows read per query when all of them are needed. */
const READ_BATCH = 5000;
/** Values per `IN (…)` query: older Android SQLite allows 999 parameters. */
const RULE_BATCH = 500;
/** Libraries built with these rules or later keep the provider's items and group them by query (D-133). */
const ITEM_RULES = 6;
/** Names not seen in any update for this long are forgotten. */
const NAME_KEEP_DAYS = 30;
/**
 * Version of what the parser reads from a name (`parseTitle`), apart from the grouping rules (D-017): raise it only when
 * the parser changes, so a change of grouping alone regroups the titles without reading every name again. 8 is the
 * first: the parser did not change from 7 to 8, so names read with 7 are kept. 9: articles of other languages (issue
 * #217).
 */
const NAME_RULES = 9;
/** What the parser read from each name (D-133). The same for every account; read again when `NAME_RULES` changes. */
const NAMES = `title_names_${NAME_RULES}`;
/**
 * Names read with these older rules say the same as with `NAME_RULES` where `same` holds: moved into the names, not read
 * again. From 8, only keys that start or end with an article added in 9 can differ (a trailing ", La" now moves to the
 * front), so a TV does not read 150k names again for a few (issue #228).
 */
const WITHOUT_ADDED_ARTICLES = KEY_ARTICLES.filter((article) => !['the', 'a', 'an'].includes(article))
  .map((article) => `nkey NOT GLOB '${article} *' AND nkey NOT GLOB '* ${article}'`)
  .join(' AND ');
const SAME_NAMES = [
  { table: 'title_names_7', same: WITHOUT_ADDED_ARTICLES },
  { table: 'title_names_8', same: WITHOUT_ADDED_ARTICLES },
];

const META = `CREATE TABLE IF NOT EXISTS library (
  account TEXT NOT NULL, kind TEXT NOT NULL, tbl TEXT NOT NULL, built_at TEXT NOT NULL, rules INTEGER NOT NULL,
  count INTEGER NOT NULL, sorts TEXT NOT NULL, prefixes TEXT NOT NULL, orders TEXT, fp TEXT, ver TEXT, PRIMARY KEY (account, kind))`;

/** Which profile filter (`sig`) each slot `f` of a library's `_v` holds, and when it was made (DECISIONS.md#d-244). */
const VISIBLE_SIGS = `CREATE TABLE IF NOT EXISTS list_visible (tbl TEXT NOT NULL, sig TEXT NOT NULL, f INTEGER NOT NULL,
  made INTEGER NOT NULL, PRIMARY KEY (tbl, sig)) WITHOUT ROWID`;

/**
 * A list's count, kept across starts (DECISIONS.md#d-243): `k` names the library's state and the filter, `v` the state
 * alone, so a changed library's counts go.
 */
const COUNTS = `CREATE TABLE IF NOT EXISTS list_counts (k TEXT PRIMARY KEY, tbl TEXT NOT NULL, v TEXT NOT NULL, n INTEGER NOT NULL)
  WITHOUT ROWID`;

/** The day each account's movie or series names were last marked as seen (D-135): once a day is enough. */
const NAMES_SEEN = `CREATE TABLE IF NOT EXISTS names_seen (list TEXT PRIMARY KEY, day INTEGER NOT NULL) WITHOUT ROWID`;

/** The split and merge rules (issue #243). */
const RULES = `CREATE TABLE IF NOT EXISTS title_rules (account TEXT NOT NULL, kind TEXT NOT NULL, rule TEXT NOT NULL, src TEXT NOT NULL,
  dst TEXT NOT NULL, PRIMARY KEY (account, kind, rule, src)) WITHOUT ROWID`;

const NAMES_TABLE = `CREATE TABLE IF NOT EXISTS ${NAMES} (name TEXT PRIMARY KEY, title TEXT NOT NULL, nkey TEXT NOT NULL, ckey TEXT NOT NULL,
  nyear INTEGER, quality TEXT, source TEXT, audio TEXT NOT NULL, atag TEXT, hdr INTEGER NOT NULL, subs TEXT NOT NULL,
  score INTEGER NOT NULL, qrank INTEGER NOT NULL, langs TEXT NOT NULL, seen INTEGER NOT NULL) WITHOUT ROWID`;

/** The row order of a library's titles: newest first (D-049), the order Home and the lists ask for first. */
const NEWEST_FIRST = 'added IS NULL, added DESC, title, IFNULL(year, -1), id';
/**
 * Newest first as an order table: titles an update adds in place come at the end, so from then on the row order is not
 * newest first (D-135).
 */
const NEWEST = { column: 'n1', by: NEWEST_FIRST };

/**
 * The other list orders (D-049): missing values last, then title, year and id. Each is a table of row numbers in that
 * order, made the first time a list asks for it (D-135); libraries built before D-135 keep a number per title instead.
 */
const ORDERS: Record<string, { column: string; by: string }> = {
  'added|asc': { column: 'a0', by: 'added IS NULL, added, title, IFNULL(year, -1), id' },
  'released|desc': { column: 'r1', by: 'released IS NULL, released DESC, title, IFNULL(year, -1), id' },
  'released|asc': { column: 'r0', by: 'released IS NULL, released, title, IFNULL(year, -1), id' },
  // The provider's rating (D-049); 0 means none.
  'rating|desc': { column: 's1', by: 'IFNULL(rating, 0) <= 0, CASE WHEN rating > 0 THEN rating END DESC, title, IFNULL(year, -1), id' },
  'rating|asc': { column: 's0', by: 'IFNULL(rating, 0) <= 0, CASE WHEN rating > 0 THEN rating END, title, IFNULL(year, -1), id' },
  'title|asc': { column: 't0', by: 'title, IFNULL(year, -1), id' },
  'title|desc': { column: 't1', by: 'title DESC, IFNULL(year, -1), id' },
};

/**
 * A library is the provider's items, grouped into titles by queries (D-133). Its tables:
 * - `${t}_i`: the items, with what the parser read from their names and the title (`g`) each is in.
 * - `${t}`: one row per title (rowid: newest first), with what lists show, filter, search and sort on. `cats`, `langs`
 *   and `hints` are lists like ",10,11,": the title's categories, its audio and subtitle languages, and the categories
 *   of its versions without a language (the category hint, D-063).
 * - `${t}_c`: title by category, for category pages and Kids profiles; `_cm` finds a title's categories.
 * - `${t}_h`: title by the categories of its versions without a language (`hints`), for content languages (D-063).
 * - `${t}_l`: the titles' languages, so a list's count reads this small index, not the titles (DECISIONS.md#d-243).
 * - `${t}_o<column>`: one per order other than newest first, once asked for (D-135); `_on1`, newest first, once the
 *   library was updated in place (D-135).
 * While building: `_r` (the items as downloaded), `_x`, `_k` (what changed), `_p`, `_y`, `_t`, `_g` (grouping), `_a` and
 * `_e` (the new titles and their ids), `_z` (the titles an update in place replaces).
 */
const ITEM_COLUMNS = `sid TEXT NOT NULL, name TEXT NOT NULL, cat TEXT, poster TEXT, rating REAL, added INTEGER, released INTEGER,
  ext TEXT, tmdb TEXT, ryear INTEGER`;

/** The items with what the parser read from their names and their title (`g`): `${t}_i`. */
const GROUPED_COLUMNS = `${ITEM_COLUMNS}, title TEXT NOT NULL, nkey TEXT NOT NULL, ckey TEXT NOT NULL, year INTEGER,
  nyear INTEGER, quality TEXT, source TEXT, audio TEXT NOT NULL, atag TEXT, hdr INTEGER NOT NULL, subs TEXT NOT NULL,
  score INTEGER NOT NULL, qrank INTEGER NOT NULL, langs TEXT NOT NULL, gyear INTEGER, k TEXT, tm TEXT, gk TEXT, sx TEXT, g INTEGER`;
const GROUPED_NAMES = `sid, name, cat, poster, rating, added, released, ext, tmdb, ryear, title, nkey, ckey, year, nyear,
  quality, source, audio, atag, hdr, subs, score, qrank, langs, gyear, k, tm, gk, sx, g`;
/** A downloaded item (`r`) with what the parser read from its name (`n`): the grouped columns up to `langs`. */
const READ_ITEM = `r.sid, r.name, r.cat, r.poster, r.rating, r.added, r.released, r.ext, r.tmdb, r.ryear, n.title, n.nkey,
  n.ckey, IFNULL(n.nyear, r.ryear), n.nyear, n.quality, n.source, n.audio, n.atag, n.hdr, n.subs, n.score, n.qrank, n.langs`;

const TITLE_COLUMNS = `g INTEGER NOT NULL, id TEXT, lower TEXT, title TEXT NOT NULL, nkey TEXT, ckey TEXT, year INTEGER, poster TEXT,
  rating REAL, best TEXT, n INTEGER NOT NULL, added INTEGER, released INTEGER, ncat INTEGER NOT NULL, cats TEXT NOT NULL,
  langs TEXT NOT NULL, hints TEXT NOT NULL, sig TEXT NOT NULL`;
const TITLE_NAMES = 'g, id, lower, title, nkey, ckey, year, poster, rating, best, n, added, released, ncat, cats, langs, hints, sig';

/** The most common value among a title's items; ties go to its best item, then the smallest stream id (D-133). */
const mostCommon = (t: string, column: string) =>
  `(SELECT ${column} FROM ${t}_i x WHERE x.g = i.g AND ${column} IS NOT NULL GROUP BY ${column}
    ORDER BY count(*) DESC, max(score) DESC, min(sid) LIMIT 1)`;

/**
 * A title's (`a`) cinema-copy tag, as `lowSourceOf` (D-141): null unless every item (`x`) that `own` lets through has
 * one; then the least bad.
 */
const lowSource = (t: string, own = '1') => {
  const low = tags.LOW_SOURCES.map((source) => `'${source}'`).join(', ');
  const rank = tags.LOW_SOURCES.map((source, index) => `WHEN '${source}' THEN ${index}`).join(' ');
  return `CASE WHEN EXISTS (SELECT 1 FROM ${t}_i x WHERE x.g = a.g AND ${own} AND (x.source IS NULL OR x.source NOT IN (${low}))) THEN NULL
    ELSE (SELECT source FROM ${t}_i x WHERE x.g = a.g AND ${own} ORDER BY CASE source ${rank} END LIMIT 1) END`;
};

const sqlText = (value: string) => `'${value.replace(/'/g, "''")}'`;

/**
 * A title's (`a`) cover tags, best quality and cinema copy (D-141), from its items in the list's languages: the
 * profile's (DECISIONS.md#d-235); from all of them when none is.
 */
const coverColumns = (t: string, codes: string[], hinted: string[]) => {
  if (codes.length === 0) return `a.best, ${lowSource(t)}`;
  const own = `(${[
    ...codes.map((code) => `instr(x.langs, ${sqlText(`,${code},`)}) > 0`),
    ...(hinted.length ? [`(x.langs = '' AND x.cat IN (${hinted.map(sqlText).join(', ')}))`] : []),
  ].join(' OR ')})`;
  const has = `EXISTS (SELECT 1 FROM ${t}_i x WHERE x.g = a.g AND ${own})`;
  return `CASE WHEN ${has} THEN (SELECT quality FROM ${t}_i x WHERE x.g = a.g AND ${own} AND quality IS NOT NULL
      ORDER BY qrank DESC, score DESC, sid LIMIT 1) ELSE a.best END,
    CASE WHEN ${has} THEN ${lowSource(t, own)} ELSE ${lowSource(t)} END`;
};

/** The columns an item is compared on with the last library's (D-135): what the provider sent, as saved. */
const SAME_ITEM = ['name', 'cat', 'poster', 'rating', 'added', 'released', 'ext', 'tmdb', 'ryear']
  .map((c) => `x.${c} IS r.${c}`)
  .join(' AND ');

/** The columns of `ITEM_COLUMNS`, from an item of the last library (`x`). */
const OLD_ITEM = 'x.sid, x.name, x.cat, x.poster, x.rating, x.added, x.released, x.ext, x.tmdb, x.ryear';

/**
 * When native code saved only the new and changed items (DECISIONS.md#d-262): puts the unchanged ones it paired
 * (`${t}_x`) back beside them, at their places in the new list, those `where` lets through. Grouping then finds the same
 * rows as when everything was saved.
 */
const bringBack = (t: string, o: string, where = '') =>
  `INSERT OR IGNORE INTO ${t}_r (rowid, sid, name, cat, poster, rating, added, released, ext, tmdb, ryear)
    SELECT m.rid, ${OLD_ITEM} FROM ${o}_i x JOIN ${t}_x m ON m.oid = x.rowid${where}`;

/**
 * What changed against the last library `o` (D-135): `${t}_x` pairs each new item with an old one that is the same
 * (each old and each new item at most once, so repeated stream ids count), and `${t}_k` holds the compact keys of every
 * item that is not paired, old or new. Only titles with those keys can come out different.
 */
const comparing = (t: string, o: string, paired: boolean): string[][] => [
  ...(paired
    ? // Native code paired them while downloading: `_x`, and the old items no new one matched (`_n`, D-262).
      []
    : [
        [`CREATE INDEX IF NOT EXISTS ${o}_is ON ${o}_i(sid)`],
        [
          // Left by a reply that was not a list.
          `DROP TABLE IF EXISTS ${t}_x`,
          `CREATE TABLE ${t}_x (rid INTEGER PRIMARY KEY, oid INTEGER NOT NULL UNIQUE)`,
          `INSERT OR IGNORE INTO ${t}_x (rid, oid) SELECT r.rowid, x.rowid FROM ${t}_r r JOIN ${o}_i x ON x.sid = r.sid WHERE ${SAME_ITEM}`,
        ],
      ]),
  [
    `CREATE TABLE ${t}_k (ckey TEXT PRIMARY KEY) WITHOUT ROWID`,
    `INSERT OR IGNORE INTO ${t}_k (ckey) SELECT n.ckey FROM ${t}_r r JOIN ${NAMES} n ON n.name = r.name
      WHERE NOT EXISTS (SELECT 1 FROM ${t}_x WHERE rid = r.rowid)`,
    paired
      ? `INSERT OR IGNORE INTO ${t}_k (ckey) SELECT ckey FROM ${o}_i WHERE rowid IN (SELECT oid FROM ${t}_n)`
      : `INSERT OR IGNORE INTO ${t}_k (ckey) SELECT ckey FROM ${o}_i x WHERE NOT EXISTS (SELECT 1 FROM ${t}_x WHERE oid = x.rowid)`,
  ],
];

/**
 * Grouping (D-133), one step per call so no call holds the database (on desktop: the main process) for long:
 * 1. Same compact key (the key without spaces) and year. A year-less item takes its key's year when the key has
 *    exactly one.
 * 2. Items with a TMDB id group by it and the year instead (D-133), so two works of one name and year stay apart
 *    (D-133); an item without one takes its key's id when the key has exactly one.
 * The same rules as `groupTitles` (the library in memory).
 *
 * The rules are worked out in a narrow table (`_p`), and the items are written once with their title (`g`). With the
 * last library `o` (D-135), only the items whose compact key changed are grouped again: an item's group depends only on
 * the items with its key. The others keep their group and title number; a title whose group gained or lost an item
 * gets a new number above `base` (the last library's highest) and is built again, like every new title.
 */
const grouping = (t: string, o: string | null, base: number): string[][] => [
  [
    `CREATE TABLE ${t}_p (pid INTEGER PRIMARY KEY, sid TEXT NOT NULL, ckey TEXT NOT NULL, year INTEGER, tmdb TEXT, gyear INTEGER,
      k TEXT, tm TEXT, gk TEXT, sx TEXT)`,
    `INSERT INTO ${t}_p (pid, sid, ckey, year, tmdb) SELECT r.rowid, r.sid, n.ckey, IFNULL(n.nyear, r.ryear), r.tmdb
      FROM ${t}_r r JOIN ${NAMES} n ON n.name = r.name${o ? ` WHERE n.ckey IN (SELECT ckey FROM ${t}_k)` : ''}`,
  ],
  [
    `CREATE TABLE ${t}_y (ckey TEXT PRIMARY KEY, y INTEGER NOT NULL) WITHOUT ROWID`,
    `INSERT INTO ${t}_y (ckey, y) SELECT ckey, min(year) FROM ${t}_p WHERE year IS NOT NULL GROUP BY ckey
      HAVING count(DISTINCT year) = 1`,
    `UPDATE ${t}_p SET gyear = IFNULL(year, (SELECT y FROM ${t}_y WHERE ckey = ${t}_p.ckey))`,
    `UPDATE ${t}_p SET k = ckey || '|' || IFNULL(gyear, '')`,
  ],
  [
    // Each key's smallest TMDB id and how many it has.
    `CREATE TABLE ${t}_t (k TEXT PRIMARY KEY, lo TEXT NOT NULL, n INTEGER NOT NULL) WITHOUT ROWID`,
    `INSERT INTO ${t}_t (k, lo, n) SELECT k, min(tmdb), count(DISTINCT tmdb) FROM ${t}_p WHERE tmdb IS NOT NULL GROUP BY k`,
    `UPDATE ${t}_p SET tm = IFNULL(tmdb, (SELECT lo FROM ${t}_t WHERE k = ${t}_p.k AND n = 1))`,
    `UPDATE ${t}_p SET gk = CASE WHEN tm IS NULL THEN 'k' || k ELSE 't' || tm || '|' || IFNULL(gyear, '') END`,
    // What the item adds to its title's id (D-133, as titleGroups): another TMDB id than its key's smallest, or "-"
    // without one in a key with several.
    `UPDATE ${t}_p SET sx = CASE WHEN tm IS NULL THEN CASE WHEN EXISTS (SELECT 1 FROM ${t}_t WHERE k = ${t}_p.k) THEN '-' ELSE '' END
      WHEN tm > (SELECT lo FROM ${t}_t WHERE k = ${t}_p.k) THEN tm ELSE '' END`,
  ],
  // Merges whose group key the provider changed (issue #311): found here, before the rules apply.
  o ? renamedKeys(t, o) : [`DROP TABLE IF EXISTS ${t}_m`],
  [
    ...(o ? followRenames(t) : []),
    // The user's rules (`_u`, issue #243): a split item gets a group (and title id) of its own, then a merged group
    // goes into the other one.
    `UPDATE ${t}_p SET gk = 's' || sid, sx = 's' || sid WHERE sid IN (SELECT src FROM ${t}_u WHERE rule = 'split')`,
    `UPDATE ${t}_p SET gk = (SELECT dst FROM ${t}_u WHERE rule = 'merge' AND src = ${t}_p.gk)
      WHERE gk IN (SELECT src FROM ${t}_u WHERE rule = 'merge')`,
  ],
  [
    `CREATE TABLE ${t}_g (g INTEGER PRIMARY KEY, gk TEXT NOT NULL UNIQUE)`,
    `INSERT INTO ${t}_g (gk) SELECT gk FROM ${t}_p GROUP BY gk ORDER BY min(pid)`,
    // Groups that lose an item to a changed key are built again too, with what they keep.
    ...(o ? [`INSERT OR IGNORE INTO ${t}_g (gk) SELECT gk FROM ${o}_i WHERE ckey IN (SELECT ckey FROM ${t}_k)`] : []),
  ],
  [
    `CREATE TABLE ${t}_i (${GROUPED_COLUMNS})`,
    // An item that is not grouped again is paired with its old self (`_x`), which says its group.
    `INSERT INTO ${t}_i (${GROUPED_NAMES})
      SELECT ${READ_ITEM}, ${
        o
          ? `IFNULL(p.gyear, x.gyear), IFNULL(p.k, x.k), IFNULL(p.tm, x.tm), IFNULL(p.gk, x.gk), IFNULL(p.sx, x.sx),
        IFNULL((SELECT g FROM ${t}_g WHERE gk = IFNULL(p.gk, x.gk)) + ${base}, x.g)`
          : `p.gyear, p.k, p.tm, p.gk, p.sx, (SELECT g FROM ${t}_g WHERE gk = p.gk)`
      }
      FROM ${t}_r r JOIN ${NAMES} n ON n.name = r.name LEFT JOIN ${t}_p p ON p.pid = r.rowid${
        o ? ` LEFT JOIN ${t}_x m ON p.pid IS NULL AND m.rid = r.rowid LEFT JOIN ${o}_i x ON x.rowid = m.oid` : ''
      }
      ORDER BY r.rowid`,
    ...['_r', '_p', '_y', '_t', '_g', '_u', ...(o ? ['_x', '_k', '_m'] : [])].map((suffix) => `DROP TABLE ${t}${suffix}`),
    `DROP TABLE IF EXISTS ${t}_n`,
  ],
  [`CREATE INDEX ${t}_ig ON ${t}_i(g)`, `CREATE INDEX ${t}_is ON ${t}_i(sid)`],
  ...newTitles(t, base),
];

/** An item's group key before the user's rules (as `gk` in `grouping`), from its `tm`, `k` and `gyear`. */
const autoKey = (x: string) => `CASE WHEN ${x}.tm IS NULL THEN 'k' || ${x}.k ELSE 't' || ${x}.tm || '|' || IFNULL(${x}.gyear, '') END`;

/**
 * Merge rules are keyed by group (D-185); when the provider gives a merged title a TMDB id or another year, its key
 * changes and the merge would stop applying (issue #311). `${t}_m` maps each old key a merge names that no item has
 * any more to the key most of its items (same stream ids) have now. Split items keep theirs (`'s' || sid`).
 */
const renamedKeys = (t: string, o: string): string[] => [
  `CREATE TABLE ${t}_m (src TEXT PRIMARY KEY, dst TEXT NOT NULL) WITHOUT ROWID`,
  `INSERT OR IGNORE INTO ${t}_m (src, dst)
    SELECT ok, nk FROM (
      SELECT ${autoKey('x')} AS ok, p.gk AS nk, count(*) AS n FROM ${o}_i x JOIN ${t}_p p ON p.sid = x.sid
      WHERE x.ckey IN (SELECT ckey FROM ${t}_k)
        AND x.sid NOT IN (SELECT src FROM ${t}_u WHERE rule = 'split') AND p.sid NOT IN (SELECT src FROM ${t}_u WHERE rule = 'split')
      GROUP BY ok, nk)
    WHERE ok <> nk
      AND ok IN (SELECT src FROM ${t}_u WHERE rule = 'merge' UNION SELECT dst FROM ${t}_u WHERE rule = 'merge')
      AND ok NOT IN (SELECT gk FROM ${t}_p)
      AND NOT EXISTS (SELECT 1 FROM ${o}_i y WHERE y.ckey NOT IN (SELECT ckey FROM ${t}_k) AND ${autoKey('y')} = ok)
    ORDER BY n DESC, nk`,
];

/**
 * The merges follow their titles' new keys (`${t}_m`, issue #311). A merge whose two titles now share a key is no
 * longer needed; one that would now chain goes where the other went, so rules never chain (D-185).
 */
const followRenames = (t: string): string[] => [
  // Two merges that now start from one key: the first stays (the other's src is still in `_m` and goes).
  `UPDATE OR IGNORE ${t}_u SET src = (SELECT dst FROM ${t}_m WHERE src = ${t}_u.src) WHERE rule = 'merge' AND src IN (SELECT src FROM ${t}_m)`,
  `DELETE FROM ${t}_u WHERE rule = 'merge' AND src IN (SELECT src FROM ${t}_m)`,
  `UPDATE ${t}_u SET dst = (SELECT dst FROM ${t}_m WHERE src = ${t}_u.dst) WHERE rule = 'merge' AND dst IN (SELECT src FROM ${t}_m)`,
  `UPDATE ${t}_u SET dst = (SELECT v.dst FROM ${t}_u v WHERE v.rule = 'merge' AND v.src = ${t}_u.dst)
    WHERE rule = 'merge' AND dst IN (SELECT src FROM ${t}_u WHERE rule = 'merge')`,
  `DELETE FROM ${t}_u WHERE rule = 'merge' AND src = dst`,
];

/** What each new title (`g` above `base`) shows: its most common spelling and year, its best version's poster and quality (D-133). */
const newTitles = (t: string, base: number): string[][] => [
  [
    `CREATE TABLE ${t}_a (${TITLE_COLUMNS})`,
    `INSERT INTO ${t}_a (g, title, year, poster, rating, best, n, added, released, ncat, cats, langs, hints, sig)
      SELECT g, ${mostCommon(t, 'title')}, ${mostCommon(t, 'year')},
        (SELECT poster FROM ${t}_i x WHERE x.g = i.g AND poster IS NOT NULL ORDER BY score DESC, sid LIMIT 1),
        max(rating),
        (SELECT quality FROM ${t}_i x WHERE x.g = i.g AND quality IS NOT NULL ORDER BY qrank DESC, score DESC, sid LIMIT 1),
        count(*), max(added), min(released), count(DISTINCT cat),
        IFNULL(',' || group_concat(DISTINCT cat) || ',', ''),
        IFNULL(',' || group_concat(DISTINCT CASE WHEN langs <> '' THEN substr(langs, 2, length(langs) - 2) END) || ',', ''),
        IFNULL(',' || group_concat(DISTINCT CASE WHEN langs = '' THEN cat END) || ',', ''),
        count(*) || '|' || sum(length(name)) || '|' || total(rating) || '|' || IFNULL(max(added), '') || '|' ||
          count(DISTINCT cat) || '|' || sum(length(IFNULL(poster, '')))
      FROM ${t}_i i WHERE g > ${base} GROUP BY g`,
    `UPDATE ${t}_a SET nkey = (SELECT nkey FROM ${t}_i x WHERE x.g = ${t}_a.g AND x.title = ${t}_a.title LIMIT 1),
      ckey = (SELECT ckey FROM ${t}_i x WHERE x.g = ${t}_a.g AND x.title = ${t}_a.title LIMIT 1),
      released = IFNULL(released, year * 10000)`,
    `CREATE UNIQUE INDEX ${t}_ag ON ${t}_a(g)`,
    `CREATE TABLE ${t}_e (g INTEGER PRIMARY KEY, id TEXT NOT NULL, lower TEXT NOT NULL)`,
  ],
];

/**
 * After the ids (`_e`): the titles newest first (the row order), the last library's unchanged titles copied as they
 * were, and the categories. The other orders are made when a list first asks for them (D-135).
 */
const finishing = (t: string, o: string | null, base: number): string[][] => {
  const built = TITLE_NAMES.split(', ')
    .map((column) => (column === 'id' || column === 'lower' ? `e.${column}` : `a.${column}`))
    .join(', ');
  return [
    [
      `CREATE TABLE ${t} (${TITLE_COLUMNS})`,
      `INSERT INTO ${t} (${TITLE_NAMES}) SELECT ${TITLE_NAMES} FROM (${
        o ? `SELECT ${TITLE_NAMES} FROM ${o} WHERE g IN (SELECT g FROM ${t}_i WHERE g <= ${base}) UNION ALL ` : ''
      }SELECT ${built} FROM ${t}_a a JOIN ${t}_e e ON e.g = a.g) ORDER BY ${NEWEST_FIRST}`,
      `DROP TABLE ${t}_a`,
      `DROP TABLE ${t}_e`,
      `CREATE UNIQUE INDEX ${t}_g ON ${t}(g)`,
      `CREATE INDEX ${t}_id ON ${t}(id)`,
    ],
    [
      `CREATE TABLE ${t}_c (cat TEXT NOT NULL, m INTEGER NOT NULL, PRIMARY KEY (cat, m)) WITHOUT ROWID`,
      `INSERT INTO ${t}_c (cat, m) SELECT DISTINCT i.cat, a.rowid FROM ${t}_i i JOIN ${t} a ON a.g = i.g WHERE i.cat IS NOT NULL`,
      ...filterTables(t),
    ],
  ];
};

/**
 * An update in place (D-135), when few items changed: the titles of the groups that changed are worked out beside the
 * library (`_z`: their old numbers; `_i`: their items, new or kept; `_a`, `_e`: their titles), then `applying` swaps
 * them in. The rest of the library is not copied.
 */
const inPlace = (t: string, o: string, base: number): string[][] => [
  [
    `CREATE TABLE ${t}_z (g INTEGER PRIMARY KEY)`,
    `INSERT INTO ${t}_z (g) SELECT DISTINCT g FROM ${o}_i WHERE gk IN (SELECT gk FROM ${t}_g)`,
  ],
  [
    // `rid`: the item's place in the new list.
    `CREATE TABLE ${t}_i (${GROUPED_COLUMNS}, rid INTEGER NOT NULL)`,
    // The changed items, and the items whose key did not change but whose group did (it gained or lost an item): those
    // keep what they were, in their group's new number. In the order of the new list, as a whole build has them.
    `INSERT INTO ${t}_i (${GROUPED_NAMES}, rid)
      SELECT ${READ_ITEM}, p.gyear, p.k, p.tm, p.gk, p.sx, (SELECT g FROM ${t}_g WHERE gk = p.gk) + ${base}, r.rowid AS rid
        FROM ${t}_p p JOIN ${t}_r r ON r.rowid = p.pid JOIN ${NAMES} n ON n.name = r.name
      UNION ALL
      SELECT ${GROUPED_NAMES.replace(/\bg$/, '')} (SELECT g FROM ${t}_g WHERE gk = x.gk) + ${base}, m.rid
        FROM ${o}_i x JOIN ${t}_x m ON m.oid = x.rowid WHERE x.g IN (SELECT g FROM ${t}_z) AND x.ckey NOT IN (SELECT ckey FROM ${t}_k)
      ORDER BY rid`,
    `CREATE INDEX ${t}_ig ON ${t}_i(g)`,
  ],
  ...newTitles(t, base),
];

/**
 * Swaps the changed titles into the library `o` in one step (D-135): their old titles, items and categories go, the new
 * ones come in (at the end: newest first becomes an order table, `_on1`), and every order is made again.
 */
const applying = (t: string, o: string, orders: { column: string; by: string }[]): string[] => {
  const built = TITLE_NAMES.split(', ')
    .map((column) => (column === 'id' || column === 'lower' ? `e.${column}` : `a.${column}`))
    .join(', ');
  return [
    `DELETE FROM ${o}_c WHERE m IN (SELECT rowid FROM ${o} WHERE g IN (SELECT g FROM ${t}_z))`,
    `DELETE FROM ${o}_h WHERE m IN (SELECT rowid FROM ${o} WHERE g IN (SELECT g FROM ${t}_z))`,
    `DELETE FROM ${o} WHERE g IN (SELECT g FROM ${t}_z)`,
    `DELETE FROM ${o}_i WHERE g IN (SELECT g FROM ${t}_z)`,
    `INSERT INTO ${o}_i (${GROUPED_NAMES}) SELECT ${GROUPED_NAMES} FROM ${t}_i ORDER BY rowid`,
    `INSERT INTO ${o} (${TITLE_NAMES}) SELECT ${TITLE_NAMES} FROM (SELECT ${built} FROM ${t}_a a JOIN ${t}_e e ON e.g = a.g)
      ORDER BY ${NEWEST_FIRST}`,
    `INSERT INTO ${o}_c (cat, m) SELECT DISTINCT i.cat, a.rowid FROM ${t}_i i JOIN ${o} a ON a.g = i.g WHERE i.cat IS NOT NULL`,
    `INSERT INTO ${o}_h (cat, m) SELECT DISTINCT i.cat, a.rowid FROM ${t}_i i JOIN ${o} a ON a.g = i.g
      WHERE i.cat IS NOT NULL AND i.langs = ''`,
    ...orders.flatMap(({ column, by }) => orderTable(o, column, by)),
  ];
};

/**
 * The narrow lookups a list filters with (DECISIONS.md#d-243): `_h`, and indexes on `_c` and the titles. Lists read
 * these instead of the wide titles and items tables, which a TV reads from storage on every count.
 */
const filterTables = (t: string): string[] => [
  `CREATE TABLE IF NOT EXISTS ${t}_h (cat TEXT NOT NULL, m INTEGER NOT NULL, PRIMARY KEY (cat, m)) WITHOUT ROWID`,
  `INSERT OR IGNORE INTO ${t}_h (cat, m) SELECT DISTINCT i.cat, a.rowid FROM ${t}_i i JOIN ${t} a ON a.g = i.g
    WHERE i.cat IS NOT NULL AND i.langs = ''`,
  `CREATE INDEX IF NOT EXISTS ${t}_cm ON ${t}_c(m)`,
  `CREATE INDEX IF NOT EXISTS ${t}_l ON ${t}(langs)`,
];

/** An order's table of row numbers (D-135), made (again) from the titles as they are. */
const orderTable = (t: string, column: string, by: string): string[] => [
  `DROP TABLE IF EXISTS ${t}_o${column}`,
  `CREATE TABLE ${t}_o${column} (m INTEGER NOT NULL)`,
  `INSERT INTO ${t}_o${column} (m) SELECT rowid FROM ${t} ORDER BY ${by}`,
  `CREATE UNIQUE INDEX ${t}_o${column}m ON ${t}_o${column}(m)`,
];

/**
 * A library's items hashed as native code compares them (`_i` row id and key), so an update does not read every item to
 * hash it again (DECISIONS.md#d-265). Native code fills it and `ListReader.kt` names it too. A change to the hash format
 * needs a new name here and there.
 */
const HASHES = '_sum2';

/** Tables a library can have: its own, while building, and its orders (old libraries kept them as columns). */
const drops = (t: string) =>
  [
    '',
    '_d',
    '_c',
    '_h',
    '_v',
    '_s',
    '_o',
    '_r',
    '_i',
    '_y',
    '_t',
    '_g',
    '_a',
    '_p',
    '_x',
    '_k',
    '_e',
    '_z',
    '_u',
    '_m',
    '_n',
    HASHES,
    ...[NEWEST, ...Object.values(ORDERS)].map(({ column }) => `_o${column}`),
  ].map((suffix) => `DROP TABLE IF EXISTS ${t}${suffix}`);

const placeholders = (count: number) => Array.from({ length: count }, () => '?').join(', ');
/** Ids per `IN (…)` lookup: well under SQLite's limit on parameters. */
const LOOKUP_CHUNK = 400;
/** ",a,b," : `instr(list, ",a,")` finds a whole entry. */
const codesOf = (value: SqlValue | undefined) => (value ? String(value).split(',') : []);
const textOrNull = (value: SqlValue | undefined) => (value === null || value === undefined ? null : String(value));
const numberOrNull = (value: SqlValue | undefined) => (value === null || value === undefined ? null : Number(value));

/** Upper-case three-letter codes from `ENG,GER`; empty for "all languages" (D-063). */
export const languageCodes = (languages: string | null | undefined) => [
  ...new Set(
    (languages ?? '')
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter((code) => /^[A-Z]{3}$/.test(code)),
  ),
];

/** A title's card; its quality tags from its versions in the list's languages (DECISIONS.md#d-235). */
export const toCard = (master: Master, scope: LanguageScope | null = null): MasterCard => ({
  id: master.id,
  title: master.title,
  year: master.year,
  posterUrl: master.posterUrl,
  rating: master.rating,
  ...(scope
    ? coverQuality(master.variants, scope)
    : { bestQuality: master.bestQuality, lowSource: lowSourceOf(master.variants.map((variant) => variant.source)) }),
  variantCount: master.variants.length,
});

/**
 * A fingerprint of a list's items as they are saved, in order (D-135): a 64-bit hash of every field and how many items
 * were saved (desktop and browser; TV and phone make theirs in native code).
 */
export function listFingerprint(items: NormalizerItem[]): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  let count = 0;
  for (const item of items) {
    const saved = savedItem(item);
    if (!saved) continue;
    count++;
    const text = JSON.stringify([
      saved.streamId,
      saved.name,
      saved.categoryId,
      saved.posterUrl,
      saved.rating,
      saved.addedAt,
      saved.released,
      saved.containerExtension,
      saved.tmdbId,
      saved.releaseYear,
    ]);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (h: number) => (h >>> 0).toString(16).padStart(8, '0');
  return `j1:${hex(h2)}${hex(h1)}:${count}`;
}

/** Table names from the clock, never the same twice in a run (the library and the channels share them). */
let lastTable = 0;
const newTable = () => {
  lastTable = Math.max(lastTable + 1, Date.now());
  return `lib${lastTable}`;
};

export interface LibraryBuildOptions {
  /** SHA-1 hex of each text, all at once (TV/phone: native code, D-093); otherwise hashed here. */
  hashIds?(texts: string[]): Promise<string[]>;
  /** How far the build is, from 0 to 1, over all its steps (D-135). */
  onProgress?(fraction: number): void;
  /** Milliseconds per step, for the Log (D-093). */
  onTimings?(timings: LibraryBuildTimings): void;
  /** Milliseconds of parsing between breaks for the screen. */
  sliceMs?: number;
  /**
   * TV and phone (issue #228, DECISIONS.md#d-188): `nameRow` of each name, run outside the JavaScript thread. A failure
   * or a wrong count reads the rest here.
   */
  parseNames?(names: string[]): Promise<NameRow[]>;
  /**
   * Compact keys to group again although their items did not change, because the rules changed for them (issue #243):
   * the last library is then a starting point although it was grouped with other rules.
   */
  changedKeys?: string[];
}

export interface LibraryBuildTimings {
  /** The same list as the last library's (its fingerprint, D-135): nothing was read or compared. */
  sameList: boolean;
  /** Few items changed: the last library was updated in place (D-135). */
  inPlace: boolean;
  /** Saving the provider's items (0 when native code saved them while downloading, D-135). */
  items: number;
  /** Reading the names not seen before, and how many. */
  names: number;
  newNames: number;
  /** Parts of `names` (DECISIONS.md#d-259): finding the new ones, reading and saving them, marking all as seen. */
  namesFound: number;
  namesRead: number;
  namesSeen: number;
  /** Comparing with the last library, and how many compact keys changed (null: nothing to compare with, D-135). */
  compare: number;
  changedKeys: number | null;
  /** The grouping queries. */
  grouping: number;
  /** The new titles' ids, and how many titles were built (the others were kept). */
  ids: number;
  builtTitles: number;
  /** The titles in their row order, indexes and categories. */
  titles: number;
  /** Merges followed their titles' new group keys (issue #311): the account's rules changed. */
  rulesFollowed?: boolean;
}

/** How a title came out of the user's split and merge rules (issue #243). */
export interface TitleRegrouping {
  merged: boolean;
  splitOff: boolean;
}

/** Items native code already saved in a library's items table (`createItems`, D-135). */
export interface SavedItems {
  table: string;
  /** A fingerprint of the list (D-135); null when native code does not make one. */
  fingerprint?: string | null;
  /**
   * Only the new and changed items are in the table (DECISIONS.md#d-262): what they were saved against, and how many
   * entries the whole list had.
   */
  delta?: DeltaBase & { saved: number };
}

/** The last library native code pairs a new list with (`prepareDelta`, D-262). */
export interface DeltaBase {
  table: string;
  version: string;
}

/** Never the same twice, also for a change that keeps the library's date (a split or merge). */
const newVersion = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Share of the progress bar each part of a build takes (D-135): reading new names, then the queries. */
const PROGRESS_ITEMS = 0.1;
const PROGRESS_NAMES = 0.4;

/**
 * The library in SQLite (D-121): lists, categories, languages, hidden categories and search are queries, so a start
 * reads nothing but a few rows, and a list reads only its page. Since D-133 the provider's items are saved as they come
 * and grouped into titles by queries; only names not seen before are read (parsed) here. Since D-135 an update groups
 * again only what changed, and stops early when nothing did. The same answers as the in-memory library
 * (`directApiClient`), except that titles order by their UTF-8 bytes, not UTF-16 units (they differ only between
 * characters outside the BMP and U+E000–U+FFFF).
 */
export function createSqlLibrary(db: SqlDatabase, pause: () => Promise<void>) {
  let ready: Promise<void> | null = null;
  /**
   * Creates the table of contents and the names once, and drops the tables of builds that never finished (the app was
   * closed) and the names read with older rules (those that say the same are kept for the next build: `keepSameNames`).
   */
  const prepare = () =>
    (ready ??= (async () => {
      await db.run([{ sql: META }, { sql: NAMES_TABLE }, { sql: NAMES_SEEN }, { sql: RULES }, { sql: COUNTS }, { sql: VISIBLE_SIGS }]);
      // Counts and profile sets of libraries that are gone (D-243, D-244).
      await db.run([
        { sql: 'DELETE FROM list_counts WHERE tbl NOT IN (SELECT tbl FROM library)' },
        { sql: 'DELETE FROM list_visible WHERE tbl NOT IN (SELECT tbl FROM library)' },
      ]);
      // The orders column came with D-135 (libraries from before keep their orders as columns: null), fp with D-135.
      const columns = (await db.query('PRAGMA table_info(library)')).map((row) => String(row[1]));
      if (!columns.includes('orders')) await db.run([{ sql: 'ALTER TABLE library ADD COLUMN orders TEXT' }]);
      if (!columns.includes('fp')) await db.run([{ sql: 'ALTER TABLE library ADD COLUMN fp TEXT' }]);
      if (!columns.includes('ver')) await db.run([{ sql: 'ALTER TABLE library ADD COLUMN ver TEXT' }]);
      if (!columns.includes('rsig')) await db.run([{ sql: "ALTER TABLE library ADD COLUMN rsig TEXT NOT NULL DEFAULT ''" }]);
      const used = new Set((await db.query('SELECT tbl FROM library')).map((row) => String(row[0])));
      const orphans = (await db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'lib[0-9]*'"))
        .map((row) => String(row[0]))
        .filter((name) => !used.has(name.replace(/_[a-z0-9]+$/, '')));
      const oldNames = (await db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'title_names_*'"))
        .map((row) => String(row[0]))
        .filter((name) => name !== NAMES && !SAME_NAMES.some((same) => same.table === name));
      if (orphans.length || oldNames.length)
        await db.run([...orphans, ...oldNames].map((name) => ({ sql: `DROP TABLE IF EXISTS ${name}` })));
    })().catch((error: unknown) => {
      ready = null;
      throw error;
    }));

  /**
   * A filter's total is the same for every page and order: counted once per library and filter, also when two lists ask
   * at once (Home's first rows), and kept in `list_counts` for the next start (DECISIONS.md#d-243).
   */
  const totals = new Map<string, Promise<number>>();
  const countOf = (saved: SqlLibraryKind, key: string, sql: string, params: SqlValue[], counted: (ms: number | null) => void) => {
    let total = totals.get(key);
    if (total) {
      counted(null);
      return total;
    }
    const state = `${saved.version}|${saved.ruleSig}|${saved.count}`;
    const id = sha1Hex(`${state}|${key}`);
    const started = Date.now();
    total = (async () => {
      const kept = await db.query('SELECT n FROM list_counts WHERE k = ?', [id]).catch(() => []);
      if (kept.length) {
        counted(null);
        return Number(kept[0]![0]);
      }
      const count = Number((await db.query(sql, params))[0]?.[0] ?? 0);
      counted(Date.now() - started);
      void db
        .run([
          { sql: 'DELETE FROM list_counts WHERE tbl = ? AND v <> ?', rows: [[saved.table, state]] },
          { sql: 'INSERT OR REPLACE INTO list_counts (k, tbl, v, n) VALUES (?, ?, ?, ?)', rows: [[id, saved.table, state, count]] },
        ])
        .catch(() => undefined);
      return count;
    })();
    if (totals.size > 200) totals.clear();
    totals.set(key, total);
    total.catch(() => totals.delete(key));
    return total;
  };
  /**
   * The titles a profile's lists may show (hidden categories, content languages) in `${t}_v`, for the library as it is
   * (DECISIONS.md#d-244): worked out once, not again by each list (about 3 s each on a TV), and kept for the next start.
   * One profile's set at a time per library; another profile's filter works it out again.
   */
  const visible = new Map<string, Promise<number>>();
  /** Filters (slots) kept per library: Home, search (which ignores hidden categories) and another profile or two. */
  const VISIBLE_SLOTS = 4;
  /** Builds of `_v`, one at a time per library, so two never pick the same slot. */
  const visibleBuilds = new Map<string, Promise<unknown>>();
  const visibleTitles = (saved: SqlLibraryKind, clause: string, params: SqlValue[]): Promise<number> => {
    const t = saved.table;
    const sig = sha1Hex(JSON.stringify([saved.version, saved.ruleSig, saved.count, clause, params]));
    const key = `${t}|${sig}`;
    let slot = visible.get(key);
    if (slot) return slot;
    slot = (async () => {
      await visibleBuilds.get(t)?.catch(() => undefined);
      await db.run([
        { sql: `CREATE TABLE IF NOT EXISTS ${t}_v (f INTEGER NOT NULL, m INTEGER NOT NULL, PRIMARY KEY (f, m)) WITHOUT ROWID` },
        { sql: VISIBLE_SIGS },
      ]);
      const slots = await db.query('SELECT sig, f, made FROM list_visible WHERE tbl = ? ORDER BY made', [t]);
      const kept = slots.find(([s]) => s === sig);
      if (kept) return Number(kept[1]);
      // A free slot, else the one made longest ago.
      const used = new Set(slots.map(([, f]) => Number(f)));
      const f = [...Array(VISIBLE_SLOTS).keys()].find((n) => !used.has(n)) ?? Number(slots[0]![1]);
      const started = Date.now();
      await db.run([
        { sql: 'DELETE FROM list_visible WHERE tbl = ? AND f = ?', rows: [[t, f]] },
        { sql: `DELETE FROM ${t}_v WHERE f = ?`, rows: [[f]] },
        { sql: `INSERT INTO ${t}_v (f, m) SELECT ${f}, a.rowid FROM ${t} a WHERE ${clause}`, rows: [params] },
        { sql: 'INSERT INTO list_visible (tbl, sig, f, made) VALUES (?, ?, ?, ?)', rows: [[t, sig, f, Date.now()]] },
      ]);
      for (const [other] of slots.filter(([, n]) => Number(n) === f)) visible.delete(`${t}|${String(other)}`);
      appLog.info('library', `titles for the profile's lists worked out in ${Date.now() - started} ms`);
      return f;
    })();
    visibleBuilds.set(t, slot);
    visible.set(key, slot);
    slot.catch(() => visible.delete(key));
    return slot;
  };
  /** Orders being made, per library table and column (D-135). */
  const makingOrders = new Map<string, Promise<void>>();

  /** Runs each step as one call, with a break for the screen after each; `done` after each step. */
  const steps = async (list: string[][], done?: (step: number) => void) => {
    for (const [index, step] of list.entries()) {
      await db.run(step.map((sql) => ({ sql })));
      done?.(index + 1);
      await pause();
    }
  };

  const tableExists = async (name: string) =>
    (await db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [name])).length > 0;

  const withFilters = new Map<string, Promise<void>>();
  /** A library built before DECISIONS.md#d-243 gets its filter lookups once, before its first list or update. */
  const filtersOf = (t: string) => {
    let ready = withFilters.get(t);
    if (!ready) {
      ready = (async () => {
        if (await tableExists(`${t}_h`)) return;
        const started = Date.now();
        await db.run(filterTables(t).map((sql) => ({ sql })));
        // Once per library after the app updated: the Log shows what it cost (D-243).
        appLog.info('library', `lookups for lists made in ${Date.now() - started} ms`);
      })();
      withFilters.set(t, ready);
      ready.catch(() => withFilters.delete(t));
    }
    return ready;
  };

  const KIND_COLUMNS = 'kind, tbl, built_at, rules, count, sorts, prefixes, orders, fp, rsig, ver';
  const kindOf = ([, table, builtAt, rules, count, sorts, prefixes, orders, fp, rsig, ver]: SqlValue[]): SqlLibraryKind => ({
    table: String(table),
    builtAt: String(builtAt),
    // Libraries from before D-260 have no version yet: their date, kept by the next update that changes nothing.
    version: String(ver ?? builtAt),
    current: Number(rules) === NORMALIZER_RULES,
    packed: Number(rules) < ITEM_RULES,
    count: Number(count),
    sorts: JSON.parse(String(sorts)) as LibrarySort[],
    prefixes: JSON.parse(String(prefixes)) as string[],
    orders: orders === null || orders === undefined ? null : (JSON.parse(String(orders)) as string[]),
    fingerprint: textOrNull(fp),
    ruleSig: textOrNull(rsig) ?? '',
  });

  /** The account's rules for a kind (issue #243), in a fixed order. */
  const rulesOf = async (account: string, kind: LibraryKind): Promise<TitleRule[]> =>
    (await db.query('SELECT rule, src, dst FROM title_rules WHERE account = ? AND kind = ? ORDER BY rule, src', [account, kind])).map(
      ([rule, src, dst]) => ({ rule: rule === 'split' ? 'split' : 'merge', src: String(src), dst: String(dst) }),
    );
  const signature = (rules: TitleRule[]) => (rules.length ? sha1Hex(JSON.stringify(rules)).slice(0, 16) : '');

  /**
   * After `renamedKeys` (issue #311): true when a merge's target key changed and the ckeys of the items merged into it
   * were not grouped again yet; those are added to `${t}_k`.
   */
  const renamedMerges = async (t: string, o: string) => {
    if (!Number((await db.query(`SELECT COUNT(*) FROM ${t}_m`))[0]?.[0] ?? 0)) return false;
    const before = Number((await db.query(`SELECT COUNT(*) FROM ${t}_k`))[0]?.[0] ?? 0);
    await db.run([
      {
        sql: `INSERT OR IGNORE INTO ${t}_k (ckey) SELECT DISTINCT ckey FROM ${o}_i WHERE gk IN (SELECT src FROM ${t}_m)`,
      },
    ]);
    return Number((await db.query(`SELECT COUNT(*) FROM ${t}_k`))[0]?.[0] ?? 0) > before;
  };

  /** The rules of a build (`${t}_u`) after merges followed their titles' new keys, in `rulesOf`'s order; null without. */
  const followedRules = async (t: string): Promise<TitleRule[] | null> => {
    if (!(await tableExists(`${t}_m`))) return null;
    if (!Number((await db.query(`SELECT COUNT(*) FROM ${t}_m`))[0]?.[0] ?? 0)) return null;
    return (await db.query(`SELECT rule, src, dst FROM ${t}_u ORDER BY rule, src`)).map(([rule, src, dst]) => ({
      rule: rule === 'split' ? 'split' : 'merge',
      src: String(src),
      dst: String(dst),
    }));
  };

  /** Libraries being built: tables of replaced ones are not dropped meanwhile (D-135). */
  const building = new Set<string>();
  const retiring: string[] = [];
  let sweeping = false;
  /**
   * Drops the tables of a replaced library, channel list or guide once the lists still reading them are done (D-135):
   * one table per call, and none while a library is being built, so an update does not wait for a big drop to finish.
   * A start drops what is left if the app is closed before. What an update worked out goes at once (`afterMs` 0, D-135):
   * the update is done without waiting for it.
   */
  const retire = (t: string, afterMs = RETIRE_MS) =>
    setTimeout(() => {
      retiring.push(t);
      void sweep();
    }, afterMs);
  const sweep = async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      while (retiring.length) {
        if (building.size) {
          setTimeout(() => void sweep(), RETIRE_MS);
          return;
        }
        const t = retiring[0]!;
        try {
          const table = (
            await db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND (name = ? OR name GLOB ?) LIMIT 1", [t, `${t}_*`])
          )[0]?.[0];
          if (table === undefined || table === null) retiring.shift();
          else await db.run([{ sql: `DROP TABLE IF EXISTS ${String(table)}` }]);
        } catch {
          retiring.shift(); // The database is closed or busy: the next start drops what is left.
        }
        await pause();
      }
    } finally {
      sweeping = false;
    }
  };

  /** A new library's name, with its items table (`${t}_r`) ready for the provider's items (D-135). */
  const createItems = async (): Promise<string> => {
    await prepare();
    const t = newTable();
    building.add(t);
    await db.run([{ sql: `CREATE TABLE ${t}_r (${ITEM_COLUMNS})` }]);
    return t;
  };

  /** Saves the provider's items in `${t}_r`, in batches with a break for the screen after each. */
  const saveItems = async (t: string, items: NormalizerItem[], progress: (fraction: number) => void) => {
    for (let start = 0; start < items.length; start += WRITE_BATCH) {
      const rows: SqlValue[][] = [];
      for (const item of items.slice(start, start + WRITE_BATCH)) {
        const saved = savedItem(item);
        if (!saved) continue;
        rows.push([
          saved.streamId,
          saved.name,
          saved.categoryId,
          saved.posterUrl,
          saved.rating,
          saved.addedAt,
          saved.released,
          saved.containerExtension,
          saved.tmdbId,
          saved.releaseYear,
        ]);
      }
      if (rows.length)
        await db.run([
          {
            sql: `INSERT INTO ${t}_r (sid, name, cat, poster, rating, added, released, ext, tmdb, ryear) VALUES (${placeholders(10)})`,
            rows,
          },
        ]);
      progress(Math.min(1, (start + WRITE_BATCH) / items.length));
      await pause();
    }
  };

  /**
   * Makes an order's table of row numbers (D-135), once; lists use it from then on. One order at a time, so each
   * writes the full list of made orders into the table of contents.
   */
  let ordersQueue: Promise<void> = Promise.resolve();
  const makeOrder = (saved: SqlLibraryKind, column: string, by: string) => {
    const t = saved.table;
    const key = `${t}|${column}`;
    let making = makingOrders.get(key);
    if (!making) {
      making = ordersQueue
        .then(async () => {
          if (saved.orders?.includes(column)) return;
          const orders = [...(saved.orders ?? []), column];
          await db.run([
            // A table left from a try that did not reach the table of contents is made again.
            ...orderTable(t, column, by).map((sql) => ({ sql })),
            { sql: 'UPDATE library SET orders = ? WHERE tbl = ?', rows: [[JSON.stringify(orders), t]] },
          ]);
          saved.orders = orders;
        })
        .catch(() => {
          // The library was replaced meanwhile, or the database is busy: a later list asks again.
          makingOrders.delete(key);
        });
      ordersQueue = making;
      makingOrders.set(key, making);
    }
    return making;
  };

  return {
    /** What the database holds for the account (no titles are read). */
    async open(account: string): Promise<Partial<Record<LibraryKind, SqlLibraryKind>>> {
      await prepare();
      const rows = await db.query(`SELECT ${KIND_COLUMNS} FROM library WHERE account = ? AND kind IN ('movie', 'series')`, [account]);
      const result: Partial<Record<LibraryKind, SqlLibraryKind>> = {};
      for (const row of rows) result[row[0] as LibraryKind] = kindOf(row);
      return result;
    },

    createItems,

    /**
     * Before native code saves a list into `t`: when the last library can be a starting point, makes the tables it
     * pairs the list with (`${t}_x`, `${t}_n`) and says which library; null when the whole list has to be saved.
     */
    async prepareDelta(t: string, account: string, kind: LibraryKind): Promise<DeltaBase | null> {
      const old = (await db.query(`SELECT ${KIND_COLUMNS} FROM library WHERE account = ? AND kind = ?`, [account, kind]))[0];
      const last = old ? kindOf(old) : null;
      if (!last || !last.current || last.packed) return null;
      if (last.ruleSig !== signature(await rulesOf(account, kind)) || !(await tableExists(`${last.table}_i`))) return null;
      const o = last.table;
      await db.run(
        [
          // For finding the items of changed titles without reading them all.
          `CREATE INDEX IF NOT EXISTS ${o}_ick ON ${o}_i(ckey)`,
          `CREATE INDEX IF NOT EXISTS ${o}_igk ON ${o}_i(gk)`,
          // The items' hashes (D-265). An item's hash goes with it, in the same transaction, whatever removes or changes
          // it, also an app from before this table: SQLite can give a removed item's row id to a new one.
          `CREATE TABLE IF NOT EXISTS ${o}${HASHES} (rid INTEGER PRIMARY KEY, k INTEGER NOT NULL)`,
          `CREATE TRIGGER IF NOT EXISTS ${o}${HASHES}_delete AFTER DELETE ON ${o}_i
            BEGIN DELETE FROM ${o}${HASHES} WHERE rid = old.rowid; END`,
          `CREATE TRIGGER IF NOT EXISTS ${o}${HASHES}_update AFTER UPDATE ON ${o}_i
            BEGIN DELETE FROM ${o}${HASHES} WHERE rid IN (old.rowid, new.rowid); END`,
          `CREATE TABLE ${t}_x (rid INTEGER PRIMARY KEY, oid INTEGER NOT NULL UNIQUE)`,
          `CREATE TABLE ${t}_n (oid INTEGER PRIMARY KEY)`,
        ].map((sql) => ({ sql })),
      );
      return { table: o, version: last.version };
    },

    /** Drops a library that was not finished (its items failed to download). */
    async discard(t: string): Promise<void> {
      await db.run(drops(t).map((sql) => ({ sql }))).catch(() => undefined);
      building.delete(t);
    },

    retire,

    /**
     * Saves the provider's items of a kind (or takes the ones native code saved, `SavedItems`) and groups them into
     * titles (D-133), beside the current library, then switches to it in one step: a start in between still finds the
     * last complete library. Only names not seen before are read, and only titles whose items changed are built again
     * (D-135); when nothing changed, the current library stays and only its date moves; when few items changed, those
     * titles are swapped into the current library in one step instead of copying it (D-135). Also says what changed
     * against the last library (D-119).
     */
    async build(
      account: string,
      kind: LibraryKind,
      builtAt: string,
      source: NormalizerItem[] | SavedItems,
      options: LibraryBuildOptions = {},
    ): Promise<{ saved: SqlLibraryKind; changes: LibraryChanges | null }> {
      await prepare();
      const timings: LibraryBuildTimings = {
        sameList: false,
        inPlace: false,
        items: 0,
        names: 0,
        newNames: 0,
        namesFound: 0,
        namesRead: 0,
        namesSeen: 0,
        compare: 0,
        changedKeys: null,
        grouping: 0,
        ids: 0,
        builtTitles: 0,
        titles: 0,
      };
      let stepStarted = Date.now();
      const took = (step: 'items' | 'names' | 'compare' | 'grouping' | 'ids' | 'titles') => {
        timings[step] = Date.now() - stepStarted;
        stepStarted = Date.now();
      };
      const progress = (from: number, to: number) => (fraction: number) => options.onProgress?.(from + (to - from) * fraction);
      const old = (await db.query(`SELECT ${KIND_COLUMNS} FROM library WHERE account = ? AND kind = ?`, [account, kind]))[0];
      const last = old ? kindOf(old) : null;
      const rules = await rulesOf(account, kind);
      let ruleSig = signature(rules);
      const sameRules = last?.ruleSig === ruleSig;
      // The same list as the last library's (D-135): nothing to read or compare; the library stays, its date moves.
      const fingerprint = Array.isArray(source) ? listFingerprint(source) : (source.fingerprint ?? null);
      if (
        fingerprint &&
        sameRules &&
        !options.changedKeys &&
        last?.fingerprint === fingerprint &&
        last.current &&
        !last.packed &&
        (await tableExists(`${last.table}_i`))
      ) {
        if (!Array.isArray(source)) {
          building.delete(source.table);
          retire(source.table, 0);
        }
        await markSeen(account, kind, `${last.table}_i`);
        await db.run([
          {
            sql: 'UPDATE library SET ver = IFNULL(ver, built_at), built_at = ? WHERE account = ? AND kind = ?',
            rows: [[builtAt, account, kind]],
          },
        ]);
        timings.sameList = true;
        timings.changedKeys = 0;
        options.onProgress?.(1);
        options.onTimings?.(timings);
        return { saved: { ...last, builtAt }, changes: { added: 0, changed: 0, removed: 0 } };
      }
      const t = Array.isArray(source) ? await createItems() : source.table;
      let count: number;
      let base = 0;
      try {
        if (Array.isArray(source)) await saveItems(t, source, progress(0, PROGRESS_ITEMS));
        took('items');
        const delta = Array.isArray(source) ? undefined : source.delta;
        await readNewNames(t, account, kind, options, timings, progress(PROGRESS_ITEMS, PROGRESS_NAMES), delta?.table);
        took('names');
        // The last library is a starting point when its items were saved with the same title rules (D-135), and grouped
        // with the same split and merge rules, or the keys those changed for are grouped again (issue #243).
        const previous =
          last && last.current && !last.packed && (sameRules || options.changedKeys) && (await tableExists(`${last.table}_i`))
            ? last.table
            : null;
        // Items paired with a library that changed since cannot be trusted: the next update saves everything.
        if (delta && (previous !== delta.table || last!.version !== delta.version))
          throw new Error('The library changed while the list was downloading.');
        await db.run([
          { sql: `CREATE TABLE ${t}_u (rule TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, PRIMARY KEY (rule, src)) WITHOUT ROWID` },
          ...(rules.length
            ? [{ sql: `INSERT INTO ${t}_u (rule, src, dst) VALUES (?, ?, ?)`, rows: rules.map(({ rule, src, dst }) => [rule, src, dst]) }]
            : []),
        ]);
        if (previous) {
          await steps(comparing(t, previous, !!delta));
          if (options.changedKeys?.length)
            await db.run([{ sql: `INSERT OR IGNORE INTO ${t}_k (ckey) VALUES (?)`, rows: options.changedKeys.map((key) => [key]) }]);
          timings.changedKeys = Number((await db.query(`SELECT COUNT(*) FROM ${t}_k`))[0]?.[0] ?? 0);
          took('compare');
          if (timings.changedKeys === 0) {
            await db.run([
              {
                sql: 'UPDATE library SET ver = IFNULL(ver, built_at), built_at = ?, fp = ?, rsig = ? WHERE account = ? AND kind = ?',
                rows: [[builtAt, fingerprint, ruleSig, account, kind]],
              },
            ]);
            retire(t, 0);
            options.onProgress?.(1);
            options.onTimings?.(timings);
            return { saved: { ...last!, builtAt, fingerprint, ruleSig }, changes: { added: 0, changed: 0, removed: 0 } };
          }
          base = Number((await db.query(`SELECT IFNULL(MAX(g), 0) FROM ${previous}_i`))[0]?.[0] ?? 0);
          if (delta) await db.run([{ sql: bringBack(t, previous, ' WHERE x.ckey IN (SELECT ckey FROM ' + t + '_k)') }]);
        }
        const groupSteps = grouping(t, previous, base);
        // Every query step moves the bar the same; the ids count as one more step.
        const queryProgress = progress(PROGRESS_NAMES, 1);
        let total = groupSteps.length + 1 + finishing(t, previous, base).length;
        // The changed keys are grouped first; then the rest of the build either beside the library or in place.
        await steps(groupSteps.slice(0, RENAMED_KEYS), (step) => queryProgress(step / total));
        if (previous && (await renamedMerges(t, previous))) {
          // A merge's target got a new key (issue #311): the titles merged into it go along, so their keys are grouped
          // again too, and the keys looked for again with them.
          await db.run([`DROP TABLE ${t}_p`, `DROP TABLE ${t}_y`, `DROP TABLE ${t}_t`, `DROP TABLE ${t}_m`].map((sql) => ({ sql })));
          if (delta) await db.run([{ sql: bringBack(t, previous, ` WHERE x.ckey IN (SELECT ckey FROM ${t}_k)`) }]);
          await steps(groupSteps.slice(0, RENAMED_KEYS));
          timings.changedKeys = Number((await db.query(`SELECT COUNT(*) FROM ${t}_k`))[0]?.[0] ?? 0);
        }
        await steps(groupSteps.slice(RENAMED_KEYS, GROUPED_KEYS), (step) => queryProgress((RENAMED_KEYS + step) / total));
        if (previous) {
          // The merges that followed their titles' new keys are this device's rules from now on.
          const followed = await followedRules(t);
          if (followed && signature(followed) !== ruleSig) {
            await db.run([
              { sql: 'DELETE FROM title_rules WHERE account = ? AND kind = ?', rows: [[account, kind]] },
              ...(followed.length
                ? [
                    {
                      sql: 'INSERT INTO title_rules (account, kind, rule, src, dst) VALUES (?, ?, ?, ?, ?)',
                      rows: followed.map(({ rule, src, dst }) => [account, kind, rule, src, dst]),
                    },
                  ]
                : []),
            ]);
            ruleSig = signature(followed);
            timings.rulesFollowed = true;
          }
        }
        if (previous && last!.orders !== null) {
          const [[regrouped], [items]] = await Promise.all([
            db.query(`SELECT COUNT(*) FROM ${t}_p`).then((rows) => rows.map(Number)),
            delta ? [delta.saved] : db.query(`SELECT COUNT(*) FROM ${t}_r`).then((rows) => rows.map(Number)),
          ]);
          timings.inPlace = (regrouped ?? 0) <= (items ?? 0) * IN_PLACE_SHARE;
        }
        // A whole new library is built from every item.
        if (delta && !timings.inPlace) await db.run([{ sql: bringBack(t, previous!) }]);
        const rest = timings.inPlace ? inPlace(t, previous!, base) : groupSteps.slice(GROUPED_KEYS);
        const finishSteps = timings.inPlace ? [] : finishing(t, previous, base);
        total = GROUPED_KEYS + rest.length + 1 + Math.max(1, finishSteps.length);
        await steps(rest, (step) => queryProgress((GROUPED_KEYS + step) / total));
        took('grouping');
        timings.builtTitles = await titleIds(t, account, kind, options.hashIds);
        queryProgress((GROUPED_KEYS + rest.length + 1) / total);
        took('ids');
        if (timings.inPlace) {
          const updated = await updateInPlace(t, last!, account, kind, builtAt, timings.builtTitles, fingerprint, ruleSig);
          took('titles');
          options.onProgress?.(1);
          options.onTimings?.(timings);
          return updated;
        }
        await steps(finishSteps, (step) => queryProgress((GROUPED_KEYS + rest.length + 1 + step) / total));
        count = Number((await db.query(`SELECT COUNT(*) FROM ${t}`))[0]?.[0] ?? 0);
        took('titles');
      } catch (error) {
        await db.run(drops(t).map((sql) => ({ sql }))).catch(() => undefined);
        throw error;
      } finally {
        building.delete(t);
      }
      options.onTimings?.(timings);
      const changes = last ? await changesSince(last.table, last.packed, t, count).catch(() => null) : null;
      const sorts = await sortsOf(t);
      const version = newVersion();
      await db.run([
        { sql: 'DELETE FROM library WHERE account = ? AND kind = ?', rows: [[account, kind]] },
        {
          sql: "INSERT INTO library (account, kind, tbl, built_at, rules, count, sorts, prefixes, orders, fp, rsig, ver) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?, ?, ?)",
          rows: [[account, kind, t, builtAt, NORMALIZER_RULES, count, JSON.stringify(sorts), fingerprint, ruleSig, version]],
        },
      ]);
      // Lists still reading the old tables finish first; a start drops them if the app is closed before.
      if (last) retire(last.table);
      return {
        saved: { table: t, builtAt, version, current: true, packed: false, count, sorts, prefixes: [], orders: [], fingerprint, ruleSig },
        changes,
      };
    },

    /** The provider items (stream ids) of those of `ids` that are titles of this library (issue #216). */
    async itemsOf(saved: SqlLibraryKind, ids: string[]): Promise<Map<string, string[]>> {
      const result = new Map<string, string[]>();
      if (saved.packed) return result;
      const t = saved.table;
      for (let start = 0; start < ids.length; start += LOOKUP_CHUNK) {
        const chunk = ids.slice(start, start + LOOKUP_CHUNK);
        const rows = await db.query(
          `SELECT a.id, i.sid FROM ${t} a JOIN ${t}_i i ON i.g = a.g WHERE a.id IN (${placeholders(chunk.length)})`,
          chunk,
        );
        for (const [id, sid] of rows) result.set(String(id), [...(result.get(String(id)) ?? []), String(sid)]);
      }
      return result;
    },

    /** The title that holds each of these provider items (stream ids), when one does (issue #216). */
    async holdersOf(saved: SqlLibraryKind, streamIds: string[]): Promise<Map<string, string>> {
      const result = new Map<string, string>();
      if (saved.packed) return result;
      const t = saved.table;
      for (let start = 0; start < streamIds.length; start += LOOKUP_CHUNK) {
        const chunk = streamIds.slice(start, start + LOOKUP_CHUNK);
        const rows = await db.query(
          `SELECT i.sid, a.id FROM ${t}_i i JOIN ${t} a ON a.g = i.g WHERE i.sid IN (${placeholders(chunk.length)})`,
          chunk,
        );
        for (const [sid, id] of rows) if (id !== null) result.set(String(sid), String(id));
      }
      return result;
    },

    /**
     * How a title came out of the user's rules (issue #243): `merged`, other titles were merged into it; `splitOff`, it
     * is a version split off another title. Null for a library without its items (before D-133).
     */
    async regroupedOf(account: string, kind: LibraryKind, saved: SqlLibraryKind, id: string): Promise<TitleRegrouping | null> {
      if (saved.packed) return null;
      const gk = (
        await db.query(`SELECT i.gk FROM ${saved.table} a JOIN ${saved.table}_i i ON i.g = a.g WHERE a.id = ? LIMIT 1`, [id])
      )[0]?.[0];
      if (gk === undefined || gk === null) return null;
      const merged = await db.query("SELECT 1 FROM title_rules WHERE account = ? AND kind = ? AND rule = 'merge' AND dst = ? LIMIT 1", [
        account,
        kind,
        String(gk),
      ]);
      return { merged: merged.length > 0, splitOff: String(gk).startsWith('s') };
    },

    /**
     * Changes the rules (issue #243, DECISIONS.md#d-185) and says which compact keys to group again (`build` with
     * `changedKeys`, see `regroup`): those of every item of the titles involved. Empty when nothing changed.
     * - `split`: the version `streamId` of title `id` becomes a title of its own.
     * - `merge`: title `fromId` goes into title `id`, and so does whatever was merged into it.
     * - `undo`: the titles merged into `id` come apart again; a version split off goes back.
     */
    async changeRules(
      account: string,
      kind: LibraryKind,
      saved: SqlLibraryKind,
      change:
        | { action: 'split'; id: string; streamId: string }
        | { action: 'merge'; id: string; fromId: string }
        | { action: 'undo'; id: string },
    ): Promise<string[]> {
      if (saved.packed) return [];
      const t = saved.table;
      const ids = change.action === 'merge' ? [change.id, change.fromId] : [change.id];
      const items = await db.query(
        `SELECT a.id, i.gk, i.ckey, i.sid FROM ${t} a JOIN ${t}_i i ON i.g = a.g WHERE a.id IN (${placeholders(ids.length)})`,
        ids,
      );
      const groupOf = (id: string) => items.find((row) => String(row[0]) === id)?.[1];
      const gk = groupOf(change.id);
      if (gk === undefined || gk === null) return [];
      const keys = [...new Set(items.map((row) => String(row[2])))];
      const scope = [account, kind];
      if (change.action === 'split') {
        if (!items.some((row) => String(row[3]) === change.streamId) || items.length < 2) return [];
        await db.run([
          {
            sql: "INSERT OR REPLACE INTO title_rules (account, kind, rule, src, dst) VALUES (?, ?, 'split', ?, '')",
            rows: [[...scope, change.streamId]],
          },
        ]);
        return keys;
      }
      if (change.action === 'merge') {
        const from = groupOf(change.fromId);
        if (from === undefined || from === null || from === gk) return [];
        await db.run([
          {
            sql: "UPDATE title_rules SET dst = ? WHERE account = ? AND kind = ? AND rule = 'merge' AND dst = ?",
            rows: [[String(gk), ...scope, String(from)]],
          },
          {
            sql: "INSERT OR REPLACE INTO title_rules (account, kind, rule, src, dst) VALUES (?, ?, 'merge', ?, ?)",
            rows: [[...scope, String(from), String(gk)]],
          },
        ]);
        return keys;
      }
      await db.run([
        { sql: "DELETE FROM title_rules WHERE account = ? AND kind = ? AND rule = 'merge' AND dst = ?", rows: [[...scope, String(gk)]] },
        ...(String(gk).startsWith('s')
          ? [
              {
                sql: "DELETE FROM title_rules WHERE account = ? AND kind = ? AND rule = 'split' AND src = ?",
                rows: [[...scope, String(gk).slice(1)]],
              },
            ]
          : []),
      ]);
      return keys;
    },

    /** The account's split and merge rules of a kind (issue #243), in a fixed order. */
    rules: rulesOf,

    /**
     * Sets the rules of a kind to `rules`, as another device or a backup had them (issue #267, DECISIONS.md#d-223), and
     * says which compact keys to group again (`regroup`): those of the items whose rule came, went or changed. Empty
     * when nothing changed.
     */
    async replaceRules(account: string, kind: LibraryKind, saved: SqlLibraryKind | null, rules: TitleRule[]): Promise<string[]> {
      const before = await rulesOf(account, kind);
      const id = (rule: TitleRule) => `${rule.rule}|${rule.src}|${rule.dst}`;
      const kept = new Set(before.map(id));
      const wanted = new Set(rules.map(id));
      const changed = [...before.filter((rule) => !wanted.has(id(rule))), ...rules.filter((rule) => !kept.has(id(rule)))];
      if (!changed.length) return [];
      const scope = [account, kind];
      await db.run([
        { sql: 'DELETE FROM title_rules WHERE account = ? AND kind = ?', rows: [scope] },
        ...(rules.length
          ? [
              {
                sql: 'INSERT OR REPLACE INTO title_rules (account, kind, rule, src, dst) VALUES (?, ?, ?, ?, ?)',
                rows: rules.map(({ rule, src, dst }) => [...scope, rule, src, dst]),
              },
            ]
          : []),
      ]);
      if (!saved || saved.packed) return [];
      // A merge moved its items to `dst` (their group key there now); a split gave its item the group `'s' || sid`.
      const groups = [...new Set(changed.flatMap((rule) => (rule.rule === 'merge' ? [rule.src, rule.dst] : [`s${rule.src}`])))];
      const sids = [...new Set(changed.filter((rule) => rule.rule === 'split').map((rule) => rule.src))];
      const keys = new Set<string>();
      for (let i = 0; i < groups.length; i += RULE_BATCH)
        for (const [ckey] of await db.query(
          `SELECT DISTINCT ckey FROM ${saved.table}_i WHERE gk IN (${placeholders(Math.min(RULE_BATCH, groups.length - i))})`,
          groups.slice(i, i + RULE_BATCH),
        ))
          keys.add(String(ckey));
      for (let i = 0; i < sids.length; i += RULE_BATCH)
        for (const [ckey] of await db.query(
          `SELECT DISTINCT ckey FROM ${saved.table}_i WHERE sid IN (${placeholders(Math.min(RULE_BATCH, sids.length - i))})`,
          sids.slice(i, i + RULE_BATCH),
        ))
          keys.add(String(ckey));
      return [...keys];
    },

    /**
     * Groups the library again after its rules changed (issue #243), from the items it holds (nothing is downloaded):
     * only the titles with `keys` are built again. The library keeps its list fingerprint, so the next update of the
     * same list still stops early.
     */
    async regroup(
      account: string,
      kind: LibraryKind,
      builtAt: string,
      keys: string[],
      options: Omit<LibraryBuildOptions, 'changedKeys'> = {},
    ): Promise<{ saved: SqlLibraryKind; changes: LibraryChanges | null } | null> {
      const last = (await this.open(account))[kind];
      if (!last || last.packed || !last.current) return null;
      const t = await createItems();
      try {
        await db.run([
          {
            sql: `INSERT INTO ${t}_r (sid, name, cat, poster, rating, added, released, ext, tmdb, ryear)
              SELECT sid, name, cat, poster, rating, added, released, ext, tmdb, ryear FROM ${last.table}_i ORDER BY rowid`,
          },
        ]);
      } catch (error) {
        await db.run(drops(t).map((sql) => ({ sql }))).catch(() => undefined);
        building.delete(t);
        throw error;
      }
      return this.build(account, kind, builtAt, { table: t, fingerprint: last.fingerprint }, { ...options, changedKeys: keys });
    },

    /** One page of a list: the same filters and orders as the in-memory library. */
    async list(saved: SqlLibraryKind, query: LibraryListQuery): Promise<LibraryPage> {
      const t = saved.table;
      if (!saved.packed) await filtersOf(t);
      const where: string[] = [];
      const params: SqlValue[] = [];
      const search = query.search?.trim().toLowerCase();
      if (query.categoryId) {
        where.push(`a.rowid IN (SELECT m FROM ${t}_c WHERE cat = ?)`);
        params.push(query.categoryId);
      }
      if (query.categoryIds) {
        if (query.categoryIds.length === 0) return { total: 0, items: [], sorts: saved.sorts };
        where.push(`a.rowid IN (SELECT m FROM ${t}_c WHERE cat IN (${placeholders(query.categoryIds.length)}))`);
        params.push(...query.categoryIds);
      }
      // Hidden categories (D-110): a title goes only when every one of its categories is hidden; search ignores them.
      // Long lists of categories are looked up in `_c` and `_h`, once per query, not searched for in every title's text
      // (DECISIONS.md#d-242), and never in the wide titles or items tables, which a TV reads from storage (D-243).
      // The profile's part (hidden categories, content languages): the same for all its lists.
      const mine: string[] = [];
      const mineParams: SqlValue[] = [];
      const hidden = [...new Set(search ? [] : (query.hiddenCategoryIds ?? []))];
      if (hidden.length && saved.packed) {
        mine.push(`(a.ncat = 0 OR a.ncat > ${hidden.map(() => '(instr(a.cats, ?) > 0)').join(' + ')})`);
        mineParams.push(...hidden.map((id) => `,${id},`));
      } else if (hidden.length) {
        mine.push(`a.rowid NOT IN (SELECT c.m FROM ${t}_c c WHERE c.cat IN (${placeholders(hidden.length)}) GROUP BY c.m
          HAVING count(*) >= (SELECT count(*) FROM ${t}_c d WHERE d.m = c.m))`);
        mineParams.push(...hidden);
      }
      const codes = languageCodes(query.language);
      const hinted = [...new Set(query.languageCategoryIds ?? [])];
      if (codes.length) {
        const own = codes.map(() => 'instr(a.langs, ?) > 0');
        mineParams.push(...codes.map((code) => `,${code},`));
        if (hinted.length && saved.packed) {
          own.push(...hinted.map(() => 'instr(a.hints, ?) > 0'));
          mineParams.push(...hinted.map((id) => `,${id},`));
        } else if (hinted.length) {
          // `hints`: the categories of the title's versions without a language (D-063), as `_h` has them.
          own.push(`a.rowid IN (SELECT h.m FROM ${t}_h h WHERE h.cat IN (${placeholders(hinted.length)}))`);
          mineParams.push(...hinted);
        }
        mine.push(`(${own.join(' OR ')})`);
      }
      let profile = '';
      if (mine.length && !saved.packed) {
        // Worked out once into `_v` and read by every list after (DECISIONS.md#d-244).
        const clause = mine.join(' AND ');
        const slot = await visibleTitles(saved, clause, mineParams);
        profile = JSON.stringify([clause, mineParams]);
        // One lookup per title read: a page stops at its last title (a list `IN` would read the whole set first).
        where.push(`EXISTS (SELECT 1 FROM ${t}_v v WHERE v.f = ${slot} AND v.m = a.rowid)`);
      } else {
        where.push(...mine);
        params.push(...mineParams);
      }
      if (search) {
        where.push('(instr(a.nkey, ?) > 0 OR instr(a.lower, ?) > 0)');
        params.push(search, search);
      }
      const sort = query.sort ?? 'added';
      const order = query.order ?? (sort === 'title' ? 'asc' : 'desc');
      const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
      // Newest first is the row order. Another order: its table of row numbers when made (D-135), else sorted here
      // while it is made; libraries from before D-135 keep it as a column.
      const wanted = ORDERS[`${sort}|${order}`];
      let from = `${t} a`;
      let orderBy = 'a.rowid';
      // Libraries from before D-135 have no rating column (D-049): they sort while they read.
      if (wanted && saved.orders === null) orderBy = sort === 'rating' ? wanted.by : `a.${wanted.column}`;
      else if (wanted && saved.orders?.includes(wanted.column)) {
        from = `${t}_o${wanted.column} o JOIN ${t} a ON a.rowid = o.m`;
        orderBy = 'o.rowid';
      } else if (wanted) {
        orderBy = wanted.by;
        void makeOrder(saved, wanted.column, wanted.by);
      } else if (saved.orders?.includes(NEWEST.column)) {
        from = `${t}_o${NEWEST.column} o JOIN ${t} a ON a.rowid = o.m`;
        orderBy = 'o.rowid';
      }
      const offset = Math.max(0, query.offset ?? 0);
      const limit = Math.min(500, Math.max(1, query.limit ?? 100));
      const totalKey = `${t}|${profile}|${filter}|${JSON.stringify(params)}`;
      const hintedIds = [...new Set(query.languageCategoryIds ?? [])];
      const columns = saved.packed ? 'a.rowid' : `a.id, a.title, a.year, a.poster, a.rating, a.n, ${coverColumns(t, codes, hintedIds)}`;
      // Each part's time, for the Log when a list is slow (D-093, D-243).
      const asked = Date.now();
      let pageMs = 0;
      let countMs: number | null = null;
      const [rows, total] = await Promise.all([
        db
          .query(`SELECT ${columns} FROM ${from}${filter} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, limit, offset])
          .then((found) => ((pageMs = Date.now() - asked), found)),
        where.length === 0 ? saved.count : countOf(saved, totalKey, `SELECT COUNT(*) FROM ${t} a${filter}`, params, (ms) => (countMs = ms)),
      ]);
      if (pageMs >= 300 || (countMs ?? 0) >= 300)
        appLog.info('library', `list parts: page ${pageMs} ms, count ${countMs === null ? 'kept' : `${countMs} ms`}`);
      const items = saved.packed
        ? (
            await readPacked(
              saved,
              rows.map((row) => Number(row[0])),
            )
          ).map((master) => toCard(master, listLanguageScope(codes, hintedIds)))
        : rows.map(([id, title, year, poster, rating, n, best, low]): MasterCard => ({
            id: String(id),
            title: String(title),
            year: numberOrNull(year),
            posterUrl: textOrNull(poster),
            rating: numberOrNull(rating),
            bestQuality: textOrNull(best),
            lowSource: textOrNull(low),
            variantCount: Number(n),
          }));
      return { total, items, sorts: saved.sorts };
    },

    async get(saved: SqlLibraryKind, id: string): Promise<Master | null> {
      const t = saved.table;
      if (saved.packed) {
        const rows = await db.query(`SELECT data FROM ${t}_d WHERE m = (SELECT rowid FROM ${t} WHERE id = ?)`, [id]);
        const data = rows[0]?.[0];
        return typeof data === 'string' ? unpacker(saved.prefixes)(JSON.parse(data) as PackedMaster) : null;
      }
      const head = (await db.query(`SELECT g, title, nkey, year, poster, rating, best, added, released FROM ${t} WHERE id = ?`, [id]))[0];
      if (!head) return null;
      const [g = null, title, nkey, year, poster, rating, best, addedAt, released] = head;
      const items = await db.query(
        `SELECT sid, name, cat, poster, rating, ext, title, nkey, nyear, quality, source, audio, atag, hdr, subs FROM ${t}_i WHERE g = ?`,
        [g],
      );
      return {
        id,
        title: String(title),
        normalizedKey: String(nkey),
        year: numberOrNull(year),
        posterUrl: textOrNull(poster),
        rating: numberOrNull(rating),
        bestQuality: textOrNull(best),
        addedAt: numberOrNull(addedAt),
        releaseKey: numberOrNull(released),
        variants: versionsOf(
          items.map(([sid, name, cat, itemPoster, itemRating, ext, clean, key, nyear, quality, source, audio, atag, hdr, subs]) => ({
            item: {
              id: String(sid),
              name: String(name),
              categoryId: textOrNull(cat),
              posterUrl: textOrNull(itemPoster),
              rating: numberOrNull(itemRating),
              containerExtension: textOrNull(ext),
            },
            title: {
              raw: String(name),
              cleanTitle: String(clean),
              key: String(key),
              year: numberOrNull(nyear),
              quality: textOrNull(quality),
              source: textOrNull(source),
              audioLanguages: codesOf(audio),
              audioTag: textOrNull(atag),
              isHdr: Number(hdr) === 1,
              subtitleLanguages: codesOf(subs),
            },
          })),
        ),
      };
    },
  };

  /**
   * Swaps the titles worked out in `t` into the last library in one step (D-135), says what changed against it, and drops
   * what was worked out in the background (D-135).
   */
  async function updateInPlace(
    t: string,
    last: SqlLibraryKind,
    account: string,
    kind: LibraryKind,
    builtAt: string,
    built: number,
    fingerprint: string | null,
    ruleSig: string,
  ): Promise<{ saved: SqlLibraryKind; changes: LibraryChanges }> {
    const o = last.table;
    await filtersOf(o);
    const number = async (sql: string) => Number((await db.query(sql))[0]?.[0] ?? 0);
    const gone = await number(`SELECT COUNT(*) FROM ${o} WHERE g IN (SELECT g FROM ${t}_z)`);
    const known = await number(`SELECT COUNT(*) FROM ${t}_e WHERE id IN (SELECT id FROM ${o})`);
    const changed = await number(
      `SELECT COUNT(*) FROM ${t}_a a JOIN ${t}_e e ON e.g = a.g JOIN ${o} b ON b.id = e.id WHERE a.sig <> b.sig`,
    );
    // Every order made so far is made again; newest first becomes one (the new titles come at the end).
    const made = new Set(
      (await db.query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB '${o}_o?*'`)).map((row) =>
        String(row[0]).slice(`${o}_o`.length),
      ),
    );
    const orders = [NEWEST, ...Object.values(ORDERS).filter(({ column }) => made.has(column))];
    const count = last.count - gone + built;
    const version = newVersion();
    await db.run([
      ...applying(t, o, orders).map((sql) => ({ sql })),
      {
        sql: 'UPDATE library SET built_at = ?, ver = ?, count = ?, orders = ?, fp = ?, rsig = ? WHERE account = ? AND kind = ?',
        rows: [[builtAt, version, count, JSON.stringify(orders.map(({ column }) => column)), fingerprint, ruleSig, account, kind]],
      },
    ]);
    for (const key of totals.keys()) if (key.startsWith(`${o}|`)) totals.delete(key);
    const sorts = await sortsOf(o);
    await db.run([{ sql: 'UPDATE library SET sorts = ? WHERE account = ? AND kind = ?', rows: [[JSON.stringify(sorts), account, kind]] }]);
    retire(t, 0);
    return {
      saved: { ...last, builtAt, version, count, sorts, orders: orders.map(({ column }) => column), fingerprint, ruleSig },
      changes: { added: built - known, changed, removed: Math.max(0, gone - known) },
    };
  }

  /** The orders a library's lists offer: by date added only when some title has one, likewise by release date. */
  async function sortsOf(t: string): Promise<LibrarySort[]> {
    const has = async (column: string) => (await db.query(`SELECT 1 FROM ${t} WHERE ${column} IS NOT NULL LIMIT 1`)).length > 0;
    const sorts: LibrarySort[] = [];
    if (await has('added')) sorts.push('added');
    sorts.push('title');
    if (await has('released')) sorts.push('released');
    if ((await db.query(`SELECT 1 FROM ${t} WHERE rating > 0 LIMIT 1`)).length > 0) sorts.push('rating');
    return sorts;
  }

  /** Moves names read with older rules that say the same (`SAME_NAMES`) into the names, so they are not read again (D-017). */
  async function keepSameNames() {
    const tables = SAME_NAMES.map((same) => same.table);
    for (const [table] of await db.query(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${tables.map(() => '?').join(', ')})`,
      tables,
    )) {
      const same = SAME_NAMES.find((names) => names.table === String(table))!.same;
      await db.run([
        { sql: `INSERT OR IGNORE INTO ${NAMES} SELECT * FROM ${String(table)} WHERE ${same}` },
        { sql: `DROP TABLE ${String(table)}` },
      ]);
    }
  }

  /** Reads the names no library had before (in slices, so the screen keeps running) and keeps what they say. */
  async function readNewNames(
    t: string,
    account: string,
    kind: LibraryKind,
    options: LibraryBuildOptions,
    timings: LibraryBuildTimings,
    progress: (fraction: number) => void,
    paired?: string,
  ) {
    await keepSameNames();
    let part = Date.now();
    const today = Math.floor(Date.now() / 86_400_000);
    const names = (
      await db.query(`SELECT DISTINCT name FROM ${t}_r WHERE NOT EXISTS (SELECT 1 FROM ${NAMES} n WHERE n.name = ${t}_r.name)`)
    ).map((row) => String(row[0]));
    timings.newNames = names.length;
    timings.namesFound = Date.now() - part;
    part = Date.now();
    const sliceMs = options.sliceMs ?? 250;
    let rows: SqlValue[][] = [];
    let sliceStarted = Date.now();
    // TV and phone: batches go to the system WebView, off the JavaScript thread (issue #228); here when it fails.
    let parseElsewhere = options.parseNames;
    const save = async () => {
      await db.run([
        {
          sql: `INSERT OR REPLACE INTO ${NAMES} (name, title, nkey, ckey, nyear, quality, source, audio, atag, hdr, subs, score, qrank,
            langs, seen) VALUES (${placeholders(15)})`,
          rows,
        },
      ]);
      rows = [];
    };
    for (let index = 0; index < names.length;) {
      if (parseElsewhere) {
        const batch = names.slice(index, index + PARSE_BATCH);
        const parsed = await parseElsewhere(batch).catch((error: unknown) => {
          appLog.warn('library', `names read here instead: ${errorMessage(error)}`);
          return null;
        });
        if (parsed && parsed.length === batch.length) {
          parsed.forEach((row, i) => rows.push([batch[i]!, ...row, today]));
          index += batch.length;
          await save();
          progress(index / names.length);
          await pause();
          continue;
        }
        if (parsed) appLog.warn('library', `names read here instead: ${parsed.length} answers for ${batch.length} names`);
        parseElsewhere = undefined;
      }
      const name = names[index]!;
      rows.push([name, ...nameRow(name), today]);
      index++;
      const last = index === names.length;
      if (rows.length >= WRITE_BATCH || last) await save();
      if (last || Date.now() - sliceStarted >= sliceMs) {
        progress(index / names.length);
        await pause();
        sliceStarted = Date.now();
      }
    }
    timings.namesRead = Date.now() - part;
    part = Date.now();
    // With only the changed items saved (D-262), the others' names are in the last library.
    await markSeen(account, kind, `${t}_r`, paired && `${paired}_i`);
    timings.namesSeen = Date.now() - part;
  }

  /**
   * Names seen today stay; names no update has seen for a while go. Once a day per account and kind (D-135): `table`
   * holds the list's names.
   */
  async function markSeen(account: string, kind: LibraryKind, table: string, also?: string) {
    const today = Math.floor(Date.now() / 86_400_000);
    const list = `${account}|${kind}`;
    if (Number((await db.query('SELECT day FROM names_seen WHERE list = ?', [list]))[0]?.[0] ?? -1) === today) return;
    await db.run([
      {
        sql: `UPDATE ${NAMES} SET seen = ? WHERE seen < ? AND name IN
          (SELECT name FROM ${table}${also ? ` UNION ALL SELECT name FROM ${also}` : ''})`,
        rows: [[today, today]],
      },
      { sql: `DELETE FROM ${NAMES} WHERE seen < ?`, rows: [[today - NAME_KEEP_DAYS]] },
      { sql: 'INSERT OR REPLACE INTO names_seen (list, day) VALUES (?, ?)', rows: [[list, today]] },
    ]);
  }

  /**
   * Each new title's id (the same as a title built in memory) and lower-case title, into `_e` (a narrow table: no title
   * row is written twice); how many titles were new.
   */
  async function titleIds(t: string, account: string, kind: LibraryKind, hashIds: LibraryBuildOptions['hashIds']) {
    let count = 0;
    for (let after = 0; ;) {
      const rows = await db.query(
        `SELECT g, ckey, year, title, (SELECT max(sx) FROM ${t}_i x WHERE x.g = a.g) FROM ${t}_a a WHERE g > ? ORDER BY g LIMIT ?`,
        [after, READ_BATCH],
      );
      if (rows.length === 0) return count;
      const texts = rows.map(([, ckey, year, , suffix]) =>
        masterIdText(account, kind, String(ckey), numberOrNull(year), suffix ? String(suffix) : ''),
      );
      const hashed = hashIds ? await hashIds(texts) : texts.map(sha1Hex);
      await db.run([
        {
          sql: `INSERT INTO ${t}_e (g, id, lower) VALUES (?, ?, ?)`,
          rows: rows.map(([g, , , title], index) => [g ?? null, hashed[index]!.slice(0, 20), String(title).toLowerCase()]),
        },
      ]);
      count += rows.length;
      await pause();
      if (rows.length < READ_BATCH) return count;
      after = Number(rows[rows.length - 1]![0]);
    }
  }

  /**
   * Titles added, changed and removed against the last library (D-119). Changed: a title with the same id whose
   * versions, names, rating, categories or posters are not the same. A library saved before D-133 only tells added and
   * removed.
   */
  async function changesSince(old: string, packed: boolean, t: string, count: number): Promise<LibraryChanges> {
    const before = Number((await db.query(`SELECT COUNT(*) FROM ${old}`))[0]?.[0] ?? 0);
    const kept = Number((await db.query(`SELECT COUNT(*) FROM ${t} WHERE id IN (SELECT id FROM ${old})`))[0]?.[0] ?? 0);
    const changed = packed
      ? 0
      : Number((await db.query(`SELECT COUNT(*) FROM ${t} a JOIN ${old} b ON b.id = a.id WHERE a.sig <> b.sig`))[0]?.[0] ?? 0);
    return { added: count - kept, changed, removed: Math.max(0, before - kept) };
  }

  /** Titles saved before D-133 with these row numbers, in this order. */
  async function readPacked(saved: SqlLibraryKind, rowids: number[]): Promise<Master[]> {
    if (rowids.length === 0) return [];
    const rows = await db.query(`SELECT m, data FROM ${saved.table}_d WHERE m IN (${placeholders(rowids.length)})`, rowids);
    const unpack = unpacker(saved.prefixes);
    const byRow = new Map(rows.map(([m, data]) => [Number(m), data]));
    return rowids.flatMap((m) => {
      const data = byRow.get(m);
      return typeof data === 'string' ? [unpack(JSON.parse(data) as PackedMaster)] : [];
    });
  }
}

export type SqlLibrary = ReturnType<typeof createSqlLibrary>;

/** An account's live channels in the database (D-121). */
export interface SqlLiveChannels {
  table: string;
  builtAt: string;
  count: number;
}

export interface LiveChannelQuery {
  categoryId?: string | null;
  /** Only these categories (Kids profiles). */
  categoryIds?: string[] | null;
  /** Leaves out channels in these categories (hidden by the profile, D-110). */
  hiddenCategoryIds?: string[] | null;
  /** Only these channel ids (favourites, the guide of one channel). */
  ids?: string[] | null;
  /** Part of the name, any case. */
  search?: string | null;
  offset?: number;
  /** Without a limit: every matching channel. */
  limit?: number;
}

/** Channels saved per statement batch (one native call). */
const CHANNEL_BATCH = 2000;

/**
 * Live channels in SQLite (D-121): providers list 20,000+ channels, and the guide, a category and a search each want a
 * few of them. The whole list is downloaded now and then (daily, and with "Update library") and saved here in the
 * provider's order; each screen then asks for its page. Tables are named like the library's (`lib…`), listed in the
 * same table of contents (kind "live"), so an unfinished save is dropped at the next start the same way.
 */
export function createSqlLiveChannels(db: SqlDatabase, library: SqlLibrary, pause: () => Promise<void>) {
  const totals = new Map<string, number>();
  return {
    async open(account: string): Promise<SqlLiveChannels | null> {
      await library.open(account); // Creates the table of contents and drops unfinished saves.
      const row = (await db.query("SELECT tbl, built_at, count FROM library WHERE account = ? AND kind = 'live'", [account]))[0];
      return row ? { table: String(row[0]), builtAt: String(row[1]), count: Number(row[2]) } : null;
    },

    /** Saves the whole list beside the current one, then switches to it in one step. */
    async save(account: string, builtAt: string, channels: LiveChannel[]): Promise<SqlLiveChannels> {
      await library.open(account);
      const t = newTable();
      try {
        await db.run([
          {
            sql: `CREATE TABLE ${t} (id TEXT NOT NULL, name TEXT NOT NULL, lower TEXT NOT NULL, cat TEXT, num INTEGER, logo TEXT,
              epg TEXT, catchup INTEGER NOT NULL)`,
          },
        ]);
        for (let start = 0; start < channels.length; start += CHANNEL_BATCH) {
          const rows = channels
            .slice(start, start + CHANNEL_BATCH)
            .map((channel, index): SqlValue[] => [
              start + index + 1,
              channel.id,
              channel.name,
              channel.name.toLowerCase(),
              channel.categoryId,
              channel.number,
              channel.logoUrl,
              channel.epgChannelId,
              catchupColumn(channel),
            ]);
          await db.run([
            { sql: `INSERT INTO ${t} (rowid, id, name, lower, cat, num, logo, epg, catchup) VALUES (${placeholders(9)})`, rows },
          ]);
          await pause();
        }
        await db.run([{ sql: `CREATE INDEX ${t}_cat ON ${t}(cat)` }, { sql: `CREATE INDEX ${t}_epg ON ${t}(lower(epg))` }]);
      } catch (error) {
        await db.run([{ sql: `DROP TABLE IF EXISTS ${t}` }]).catch(() => undefined);
        throw error;
      }
      const old = (await db.query("SELECT tbl FROM library WHERE account = ? AND kind = 'live'", [account]))[0]?.[0];
      await db.run([
        { sql: "DELETE FROM library WHERE account = ? AND kind = 'live'", rows: [[account]] },
        {
          sql: "INSERT INTO library (account, kind, tbl, built_at, rules, count, sorts, prefixes) VALUES (?, 'live', ?, ?, 0, ?, '[]', '[]')",
          rows: [[account, t, builtAt, channels.length]],
        },
      ]);
      if (old) library.retire(String(old));
      return { table: t, builtAt, count: channels.length };
    },

    /** Matching channels in the provider's order, and how many match in all. */
    async list(saved: SqlLiveChannels, query: LiveChannelQuery): Promise<{ total: number; channels: LiveChannel[] }> {
      const t = saved.table;
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (query.categoryId) {
        where.push('cat = ?');
        params.push(query.categoryId);
      }
      if (query.categoryIds) {
        if (query.categoryIds.length === 0) return { total: 0, channels: [] };
        where.push(`cat IN (${placeholders(query.categoryIds.length)})`);
        params.push(...query.categoryIds);
      }
      if (query.hiddenCategoryIds?.length) {
        where.push(`(cat IS NULL OR cat NOT IN (${placeholders(query.hiddenCategoryIds.length)}))`);
        params.push(...query.hiddenCategoryIds);
      }
      if (query.ids) {
        if (query.ids.length === 0) return { total: 0, channels: [] };
        where.push(`id IN (${placeholders(query.ids.length)})`);
        params.push(...query.ids);
      }
      const search = query.search?.trim().toLowerCase();
      if (search) {
        where.push('instr(lower, ?) > 0');
        params.push(search);
      }
      const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
      const offset = Math.max(0, query.offset ?? 0);
      const limit = query.limit === undefined ? -1 : Math.max(1, query.limit);
      const totalKey = `${t}|${filter}|${JSON.stringify(params)}`;
      const [rows, total] = await Promise.all([
        db.query(`SELECT id, name, cat, num, logo, epg, catchup FROM ${t}${filter} ORDER BY rowid LIMIT ? OFFSET ?`, [
          ...params,
          limit,
          offset,
        ]),
        where.length === 0
          ? saved.count
          : (totals.get(totalKey) ??
            db.query(`SELECT COUNT(*) FROM ${t}${filter}`, params).then((counted) => {
              const count = Number(counted[0]?.[0] ?? 0);
              if (totals.size > 200) totals.clear();
              totals.set(totalKey, count);
              return count;
            })),
      ]);
      const channels = rows.map(([id, name, categoryId, number, logoUrl, epgChannelId, catchup]): LiveChannel => ({
        id: String(id),
        name: String(name),
        categoryId: categoryId === null ? null : String(categoryId),
        number: number === null ? null : Number(number),
        logoUrl: logoUrl === null ? null : String(logoUrl),
        epgChannelId: epgChannelId === null ? null : String(epgChannelId),
        ...catchupFields(catchup),
      }));
      return { total, channels };
    },

    /** How many channels each category holds, in one query (the Live TV sidebar's counts). */
    async counts(saved: SqlLiveChannels): Promise<Record<string, number>> {
      const rows = await db.query(`SELECT cat, COUNT(*) FROM ${saved.table} WHERE cat IS NOT NULL GROUP BY cat`, []);
      return Object.fromEntries(rows.map(([cat, count]) => [String(cat), Number(count)]));
    },
  };
}

export type SqlLive = ReturnType<typeof createSqlLiveChannels>;

/** An account's TV guide in the database (issue #119, D-130). */
export interface SqlGuide {
  table: string;
  builtAt: string;
  count: number;
}

/**
 * The provider's full TV guide in SQLite (issue #119, D-130): the programmes of the next two days (issue #248), saved as they are read
 * from the (large) XMLTV reply, in a table beside the current one that replaces it in one step, like the channel list
 * (kind "guide" in the same table of contents). Search finds programmes by title and the channels that show them.
 */
export function createSqlGuide(db: SqlDatabase, library: SqlLibrary) {
  return {
    async open(account: string): Promise<SqlGuide | null> {
      await library.open(account);
      const row = (await db.query("SELECT tbl, built_at, count FROM library WHERE account = ? AND kind = 'guide'", [account]))[0];
      return row ? { table: String(row[0]), builtAt: String(row[1]), count: Number(row[2]) } : null;
    },

    /** A new guide: `add` its programmes in batches, then `finish` switches to it (or `abort` drops it). */
    async begin(account: string) {
      await library.open(account);
      const t = newTable();
      await db.run([
        {
          sql: `CREATE TABLE ${t} (ch TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL, title TEXT NOT NULL, lower TEXT NOT NULL)`,
        },
      ]);
      let count = 0;
      return {
        async add(programmes: GuideProgramme[]) {
          if (!programmes.length) return;
          count += programmes.length;
          await db.run([
            {
              sql: `INSERT INTO ${t} (ch, start, stop, title, lower) VALUES (${placeholders(5)})`,
              rows: programmes.map((p): SqlValue[] => [p.channel.toLowerCase(), p.start, p.stop, p.title, p.title.toLowerCase()]),
            },
          ]);
        },
        async finish(builtAt: string): Promise<SqlGuide> {
          await db.run([{ sql: `CREATE INDEX ${t}_ch ON ${t}(ch)` }]);
          const old = (await db.query("SELECT tbl FROM library WHERE account = ? AND kind = 'guide'", [account]))[0]?.[0];
          await db.run([
            { sql: "DELETE FROM library WHERE account = ? AND kind = 'guide'", rows: [[account]] },
            {
              sql: "INSERT INTO library (account, kind, tbl, built_at, rules, count, sorts, prefixes) VALUES (?, 'guide', ?, ?, 0, ?, '[]', '[]')",
              rows: [[account, t, builtAt, count]],
            },
          ]);
          if (old) library.retire(String(old));
          return { table: t, builtAt, count };
        },
        async abort() {
          await db.run([{ sql: `DROP TABLE IF EXISTS ${t}` }]).catch(() => undefined);
        },
      };
    },

    /** Programmes of the guide ids `channels` (lower case) that overlap [from, to), by channel and start (issue #229). */
    async programmes(saved: SqlGuide, channels: string[], from: number, to: number): Promise<GuideProgramme[]> {
      if (!channels.length) return [];
      const rows = await db.query(
        `SELECT ch, start, stop, title FROM ${saved.table} WHERE ch IN (${placeholders(channels.length)}) AND stop > ? AND start < ? ORDER BY ch, start`,
        [...channels, from, to],
      );
      return rows.map(([channel, start, stop, title]) => ({
        channel: String(channel),
        start: Number(start),
        stop: Number(stop),
        title: String(title),
      }));
    },

    /**
     * Programmes whose title contains `search` (any case) that have not ended at `now`, on the saved channels that
     * show them: on now first, then by start time.
     */
    async search(saved: SqlGuide, live: SqlLiveChannels, search: string, now: number, limit: number): Promise<ProgrammeMatch[]> {
      const needle = search.trim().toLowerCase();
      if (!needle) return [];
      const g = saved.table;
      const l = live.table;
      const rows = await db.query(
        `SELECT g.title, g.start, g.stop, l.id, l.name, l.cat, l.num, l.logo, l.epg, l.catchup
         FROM ${g} g JOIN ${l} l ON lower(l.epg) = g.ch
         WHERE instr(g.lower, ?) > 0 AND g.stop > ?
         ORDER BY (g.start > ?), g.start, l.rowid LIMIT ?`,
        [needle, now, now, Math.max(1, limit)],
      );
      return rows.map(([title, start, stop, id, name, categoryId, number, logoUrl, epgChannelId, catchup]) => ({
        channel: {
          id: String(id),
          name: String(name),
          categoryId: categoryId === null ? null : String(categoryId),
          number: number === null ? null : Number(number),
          logoUrl: logoUrl === null ? null : String(logoUrl),
          epgChannelId: epgChannelId === null ? null : String(epgChannelId),
          ...catchupFields(catchup),
        },
        programme: {
          title: String(title),
          start: new Date(Number(start)).toISOString(),
          end: new Date(Number(stop)).toISOString(),
          description: null,
        },
      }));
    },
  };
}

export type SqlGuideStore = ReturnType<typeof createSqlGuide>;

/**
 * The `catchup` column of saved channels: 0 without recordings, the days the provider keeps them, or -1 when it does
 * not say (issue #247). Lists saved before stored 1 for "has recordings", read as one day until the next refresh.
 */
function catchupColumn(channel: LiveChannel): number {
  return channel.hasCatchup ? (channel.catchupDays ?? -1) : 0;
}

function catchupFields(value: SqlValue | undefined): Pick<LiveChannel, 'hasCatchup' | 'catchupDays'> {
  const days = Number(value);
  return { hasCatchup: days !== 0, catchupDays: days > 0 ? days : null };
}
