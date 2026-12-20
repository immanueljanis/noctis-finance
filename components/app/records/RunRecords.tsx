import { formatUtcTime } from "@/components/app/admin/format";
import { Badge, Panel, TxLink } from "@/components/app/ui";
import run from "@/deployments/testnet-run.json";
import { flowLabel, rejectionName, runCounts } from "@/lib/proof-format";
import { ClippedTable } from "./DeploymentRecord";

type RunRecord = (typeof run.records)[number];

const COUNTS = runCounts(run.records);

/** The records in run order, split where the flow changes, so each flow labels its own rows once. */
const GROUPS = run.records.reduce<{ flow: string; rows: RunRecord[] }[]>((groups, record) => {
  const last = groups.at(-1);
  if (last && last.flow === record.flow) last.rows.push(record);
  else groups.push({ flow: record.flow, rows: [record] });
  return groups;
}, []);

function Result({ record }: { record: RunRecord }) {
  if (record.rejectedWith) {
    return <span title={record.rejectedWith}>Rejected: {rejectionName(record.rejectedWith)}</span>;
  }
  return (
    <span className="inline-flex items-center gap-[12px]">
      {record.tx && <TxLink hash={record.tx} />}
      {record.note && <span className="text-black">{record.note}</span>}
    </span>
  );
}

/** Every step of the full end-to-end run on ME testnet, each sent transaction linked to the explorer. */
export function RunRecords() {
  return (
    <Panel
      eyebrow="Run records"
      title="Full test run"
      description={
        <>
          One script ran every flow against the live contracts on {formatUtcTime(run.ranAt)}. A rejected step is a
          check that passed: the contract refused a bad request, as it must.
        </>
      }
      aside={
        <div className="flex flex-wrap items-center gap-[8px]">
          <Badge tone="accent">{COUNTS.txs} txs</Badge>
          <Badge tone="neutral">{COUNTS.rejections} expected rejections</Badge>
        </div>
      }
    >
      <ClippedTable>
        <thead>
          <tr>
            <th>Flow</th>
            <th>Step</th>
            <th>Result</th>
          </tr>
        </thead>
        {GROUPS.map((group, g) => (
          <tbody key={`${group.flow}-${g}`}>
            {group.rows.map((record, i) => (
              <tr key={`${group.flow}-${i}`}>
                {i === 0 && (
                  <th scope="rowgroup" rowSpan={group.rows.length} className="pt-[11px] align-top text-black!">
                    {flowLabel(group.flow)}
                  </th>
                )}
                <td className="pl-[10px]! text-black">{record.step}</td>
                <td>
                  <Result record={record} />
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </ClippedTable>
    </Panel>
  );
}
