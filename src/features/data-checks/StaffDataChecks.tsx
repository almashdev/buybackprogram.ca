import '@almash/kit/data-checks/data-checks.css';
import { readIssues, type DataIssue } from '@almash/kit/data-checks';
import { DataCheckPopup } from '@almash/kit/data-checks/popup';
import { ActForm } from '@/features/portal/Act';

// Data checks (REQ-029, kit data-checks): a warning is put off (Remind me later) or marked correct with the reason; a
// blocking one has to be fixed. The reminder emails the seller what to fix, once a day at most.
export type CheckSubject = 'seller' | 'sale';
export const subjectOf = (key: string): CheckSubject => (key.startsWith('sale_') ? 'sale' : 'seller');

export function AnswerForms({ issue, subjectId }: { issue: DataIssue; subjectId: string }) {
  return (
    <>
      <ActForm call="staff_do" name="data_check_answer" hidden={{ key: issue.key, subject_id: subjectId, answer: 'later' }} label="Remind me later" done="Put off for now." inline />
      <ActForm call="staff_do" name="data_check_answer" hidden={{ key: issue.key, subject_id: subjectId, answer: 'correct' }} label="It is correct" done="Marked correct." inline>
        <label className="pl" htmlFor={`dc-${issue.key}-${subjectId}`}>Why it is correct</label><input id={`dc-${issue.key}-${subjectId}`} name="reason" className="pi" required minLength={5} maxLength={300} />
      </ActForm>
    </>
  );
}

export const RemindForm = ({ subject, id }: { subject: CheckSubject; id: string }) =>
  <ActForm call="staff_do" name="data_check_remind" hidden={{ id, subject }} label="Email the seller what to fix" done="Reminder sent." inline />;

/** The pop-up on a sale's staff page: the sale's checks and its seller's. `may`: Sales, Finance and Admin answer them; Intake only reads. */
export function SaleDataChecks({ issues, may, who, saleId, sellerId }: { issues: unknown; may: boolean; who: string; saleId: string; sellerId: string | null }) {
  const list = readIssues(issues);
  if (!list.length) return null;
  const ids: Record<CheckSubject, string | null> = { sale: saleId, seller: sellerId };
  const answers = Object.fromEntries(list.flatMap((i) => { const id = may ? ids[subjectOf(i.key)] : null; return id ? [[i.key, <AnswerForms key={i.key} issue={i} subjectId={id} />]] : []; }));
  return <DataCheckPopup issues={list} who={who} answers={answers}>{may && sellerId ? <RemindForm subject="sale" id={saleId} /> : null}</DataCheckPopup>;
}
