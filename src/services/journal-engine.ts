import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  accountingEvents,
  accountingPeriods,
  auditLogs,
  integrationLogs,
  journalEntries,
  journalLines,
} from '../db/schema.ts';
import { round2, toCents } from './accounting-engine.ts';

export interface JournalLineInput {
  accountCode: string;
  accountName: string;
  costCenter?: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface PostAccountingEventInput {
  companyId: string;
  bookCode: 'PSAK' | 'IFRS' | 'FISCAL' | string;
  sourceModule: string;
  sourceRecordId: string;
  eventType: string;
  periodCode: string;
  postingDate: string;
  description: string;
  idempotencyKey: string;
  userId?: string;
  userEmail: string;
  lines: JournalLineInput[];
  adapter?: 'GL' | 'AP' | 'PROCUREMENT' | 'COST_ACCOUNTING' | 'BUDGET' | 'TAX';
}

export async function postBalancedJournalEvent(input: PostAccountingEventInput) {
  if (!input.lines.length) {
    throw new Error('Journal posting rejected: at least 2 journal lines are required.');
  }

  let debitCents = 0;
  let creditCents = 0;
  for (const line of input.lines) {
    debitCents += toCents(line.debit);
    creditCents += toCents(line.credit);
  }

  if (debitCents !== creditCents || debitCents <= 0) {
    throw new Error(
      `Journal posting rejected: unbalanced entry (Debit ${debitCents} cents != Credit ${creditCents} cents).`
    );
  }

  const totalDebit = round2(debitCents / 100);
  const totalCredit = round2(creditCents / 100);

  return await db.transaction(async (tx) => {
    // 1. Check period lock
    const periodRows = await tx
      .select()
      .from(accountingPeriods)
      .where(
        and(
          eq(accountingPeriods.companyId, input.companyId),
          eq(accountingPeriods.periodCode, input.periodCode)
        )
      )
      .limit(1);

    if (periodRows[0] && periodRows[0].status === 'LOCKED') {
      throw new Error(`Accounting period ${input.periodCode} is LOCKED. Posting prohibited.`);
    }

    // 2. Check idempotency to prevent duplicate journal posting
    const existingEvent = await tx
      .select()
      .from(accountingEvents)
      .where(eq(accountingEvents.idempotencyKey, input.idempotencyKey))
      .limit(1);

    if (existingEvent[0]) {
      const existingEntry = await tx
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.eventId, existingEvent[0].id))
        .limit(1);
      return { duplicatePrevented: true, event: existingEvent[0], entry: existingEntry[0] };
    }

    // 3. Insert Accounting Event
    const [event] = await tx
      .insert(accountingEvents)
      .values({
        companyId: input.companyId,
        bookCode: input.bookCode,
        sourceModule: input.sourceModule,
        sourceRecordId: input.sourceRecordId,
        eventType: input.eventType,
        periodCode: input.periodCode,
        postingDate: input.postingDate,
        approvalStatus: 'APPROVED',
        postingStatus: 'POSTED',
        idempotencyKey: input.idempotencyKey,
      })
      .returning();

    const journalNumber = `JRN-${input.bookCode}-${input.periodCode.replace('-', '')}-${event.id.slice(0, 6).toUpperCase()}`;

    // 4. Insert Immutable Journal Entry
    const [entry] = await tx
      .insert(journalEntries)
      .values({
        eventId: event.id,
        companyId: input.companyId,
        journalNumber,
        bookCode: input.bookCode,
        periodCode: input.periodCode,
        postingDate: input.postingDate,
        description: input.description,
        totalDebit: totalDebit.toFixed(2),
        totalCredit: totalCredit.toFixed(2),
        isImmutable: true,
      })
      .returning();

    // 5. Insert Journal Lines
    await tx.insert(journalLines).values(
      input.lines.map((l, idx) => ({
        journalEntryId: entry.id,
        lineNumber: idx + 1,
        accountCode: l.accountCode,
        accountName: l.accountName,
        costCenter: l.costCenter || 'CC-100',
        debit: round2(l.debit).toFixed(2),
        credit: round2(l.credit).toFixed(2),
        memo: l.memo || input.description,
      }))
    );

    // 6. Financial Integration Adapter Log
    await tx.insert(integrationLogs).values({
      companyId: input.companyId,
      adapter: input.adapter || 'GL',
      direction: 'OUTBOUND',
      referenceNumber: journalNumber,
      status: 'SYNCED',
      payloadSummary: `${input.eventType} (${input.bookCode}) Dr/Cr Rp${totalDebit.toLocaleString('id-ID')}`,
    });

    // 7. Immutable Audit Trail
    await tx.insert(auditLogs).values({
      userId: input.userId || null,
      userEmail: input.userEmail,
      companyId: input.companyId,
      action: 'JOURNAL_POSTED',
      entity: 'journal_entries',
      recordId: entry.id,
      afterValue: {
        journalNumber,
        bookCode: input.bookCode,
        periodCode: input.periodCode,
        totalDebit,
        totalCredit,
      },
      reason: input.description,
    });

    return { duplicatePrevented: false, event, entry };
  });
}
