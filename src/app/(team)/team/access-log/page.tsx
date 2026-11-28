import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { ACCESS_LABELS, listAccessLog } from "@/lib/services/access";
import { eq } from "drizzle-orm";
import { medicalRequest } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Access log" };
export const dynamic = "force-dynamic";

const th = "px-[12px] py-[10px] text-left text-[12px] leading-[18px] font-medium text-muted";
const td = "px-[12px] py-[10px] text-[13px] leading-[19px] text-ink";

/** Admin: who opened which patient's case and files. */
export default async function AccessLogPage({ searchParams }: { searchParams: Promise<{ case?: string }> }) {
  await requireStaff(["admin"]);
  const { case: caseParam } = await searchParams;
  const number = caseParam && /^\d{1,9}$/.test(caseParam) ? Number(caseParam) : null;
  let requestId: string | undefined;
  if (number !== null) {
    const [found] = await db.select({ id: medicalRequest.id }).from(medicalRequest).where(eq(medicalRequest.number, number)).limit(1);
    requestId = found?.id ?? "00000000-0000-0000-0000-000000000000";
  }
  const entries = await listAccessLog(db, { requestId, limit: 300 });
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Access log</h1>
        <p className="text-[15px] leading-[22px] text-body">Every time a staff member opened a patient&apos;s case, report or scans. The newest 300 are shown.</p>
      </div>
      <form className="flex flex-wrap items-center gap-[10px]">
        <label htmlFor="case" className="text-[14px] text-ink">
          Case #
        </label>
        <input id="case" name="case" defaultValue={caseParam} inputMode="numeric" className="h-[40px] w-[140px] rounded-[8px] border border-line bg-white px-[10px] text-[14px]" />
        <button type="submit" className="h-[40px] rounded-[8px] border border-line bg-white px-[14px] text-[13px] font-medium text-action hover:bg-subtle">
          Filter
        </button>
        {caseParam && (
          <Link href="/team/access-log" className="text-[13px] text-action hover:underline">
            Show all
          </Link>
        )}
      </form>
      <div className="overflow-x-auto rounded-[12px] border border-line bg-white">
        <table className="w-full min-w-[640px]">
          <thead className="border-b border-line">
            <tr>
              <th className={th}>When</th>
              <th className={th}>Who</th>
              <th className={th}>Role</th>
              <th className={th}>What</th>
              <th className={th}>Case</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className={`${td} text-body`}>
                  Nothing yet.
                </td>
              </tr>
            )}
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-line last:border-0">
                <td className={`${td} whitespace-nowrap`}>{formatDateTime(e.createdAt)}</td>
                <td className={td}>{e.userName}</td>
                <td className={td}>{e.role.replace("_", " ")}</td>
                <td className={td}>{ACCESS_LABELS[e.action] ?? e.action}</td>
                <td className={td}>
                  {e.caseNumber && e.requestId ? (
                    <Link href={`/team/requests/${e.requestId}`} className="text-action hover:underline">
                      #{e.caseNumber}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
