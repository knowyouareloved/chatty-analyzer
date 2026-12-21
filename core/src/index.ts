// @rumu/core: the public API the app builds on. Keep this file as the single entry point.
export type { Kind, Message, ChatSource, DateOrder, ParseResult } from './model';
export { parseChat, type ParseOptions } from './parse';
export { readExport, ExportError, type ExportErrorCode, type ExportText, type ReadOptions } from './read';
export { participants, NotTwoPeopleError, type Participant } from './people';
export { computeStats, referenceStats, INIT_GAP_H, type Stats, type StatsOptions, type MonthStats, type JapaneseStats, type Who, type PerPerson } from './stats';
export { findSafetyFlags, SAFETY_FLAG_NAMES, type SafetyFlag } from './safety';
export { buildExcerpts, pivots, type ExcerptOptions, type Pivot } from './excerpts';
export { SECTION_IDS, type NarrativeLang, type SectionId, type Claim, type Paragraph, type Section, type Narrative, type Excerpt, type ExcerptWhy, type NarrativeRequest, type RejectReason, type Rejection, type CheckResult } from './narrative';
export { narrativeJsonSchema } from './schema';
export { buildSentStats, SENT_MONTHS_MAX, SENT_EMOJI_MAX, type SentStats } from './sent';
