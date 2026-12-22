import { HourlyChart } from '../charts/HourlyChart';
import { MonthlyChart } from '../charts/MonthlyChart';
import { ShareMonthChart, ShareSection, StartsMonthChart, StartsSection } from '../report/Balance';
import { QuietSection, WeekSection } from '../report/Rhythm';
import { ReportPage } from '../report/ReportPage';
import { LedgerSection, WarmthSection } from '../report/Warmth';
import { CallsSection, EmojiSection, LongestSection, WordsSection } from '../report/Words';
import type { ReportPart } from '../router';
import type { ChatRecord } from '../storage';

/** One screen of the full report (PRODUCT.md 8.1). Every number is read from the stored Stats. */
export function Report({ chat, part }: { chat: ChatRecord; part: ReportPart }) {
  return (
    <ReportPage chat={chat} part={part}>
      {({ stats }) => {
        switch (part) {
          case 'balance':
            return (
              <>
                <ShareSection stats={stats} />
                <ShareMonthChart stats={stats} />
                <StartsSection stats={stats} />
                <StartsMonthChart stats={stats} />
              </>
            );
          case 'rhythm':
            return (
              <>
                <HourlyChart stats={stats} textOnly />
                <WeekSection stats={stats} />
                <MonthlyChart stats={stats} textOnly />
                <QuietSection stats={stats} />
              </>
            );
          case 'warmth':
            return (
              <>
                <WarmthSection stats={stats} />
                <LedgerSection stats={stats} />
              </>
            );
          case 'words':
            return (
              <>
                <WordsSection stats={stats} />
                <EmojiSection stats={stats} />
                <LongestSection stats={stats} />
                <CallsSection stats={stats} />
              </>
            );
        }
      }}
    </ReportPage>
  );
}
