import { ShareMonthChart, ShareSection, StartsMonthChart, StartsSection } from '../report/Balance';
import { ReportPage } from '../report/ReportPage';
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
          default:
            return null;
        }
      }}
    </ReportPage>
  );
}
