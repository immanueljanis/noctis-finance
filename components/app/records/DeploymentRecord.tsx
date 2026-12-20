import type { ComponentProps } from "react";
import { AddressName, Badge, Panel, Table, TxLink } from "@/components/app/ui";
import record from "@/deployments/testnet.json";

const storeTx = (codeId: number) => record.runRecords.find((r) => r.codeId === codeId)?.tx;
const instantiateTx = (contract: string) => record.runRecords.find((r) => r.contract === contract)?.tx;

const CONTRACTS = [
  { name: "tUSDT", codeId: record.codeIds.tusdt, address: record.contracts.tusdt },
  { name: "Noctis", codeId: record.codeIds.noctis, address: record.contracts.noctis },
];

const ACCOUNTS = [
  { role: "Deployer · admin · treasury", address: record.deployer },
  { role: "Demo merchant", address: record.merchant },
  { role: "Relayer (fee granter)", address: record.relayer },
  { role: "Keeper", address: record.keeper },
];

/**
 * A table in a positioned, clipped box. The explorer links carry an absolute `sr-only`
 * span; without this box it escapes the table scroll strip and widens a phone page.
 */
export function ClippedTable({ className = "", ...rest }: ComponentProps<typeof Table>) {
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <Table {...rest} />
    </div>
  );
}

export function DeploymentRecord() {
  return (
    <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
      <Panel
        eyebrow="Contracts and deploy"
        title="Contracts"
        className="lg:col-span-7"
        aside={<Badge tone="neutral">{record.chainId}</Badge>}
      >
        <ClippedTable>
          <thead>
            <tr>
              <th>Contract</th>
              <th>Code id</th>
              <th>Address</th>
              <th className="text-right">Store / instantiate</th>
            </tr>
          </thead>
          <tbody>
            {CONTRACTS.map((c) => {
              const stored = storeTx(c.codeId);
              const made = instantiateTx(c.address);
              return (
                <tr key={c.name}>
                  <td className="font-medium text-black">{c.name}</td>
                  <td>{c.codeId}</td>
                  <td>
                    <AddressName address={c.address} head={10} tail={6} />
                  </td>
                  <td className="text-right">
                    <span className="inline-flex gap-[10px]">
                      {stored && <TxLink hash={stored} />}
                      {made && <TxLink hash={made} />}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </ClippedTable>
        <ClippedTable className="mt-[18px]">
          <thead>
            <tr>
              <th>Account</th>
              <th className="text-right">Address</th>
            </tr>
          </thead>
          <tbody>
            {ACCOUNTS.map((a) => (
              <tr key={a.role}>
                <td className="text-black">{a.role}</td>
                <td className="text-right">
                  <AddressName address={a.address} head={10} tail={6} />
                </td>
              </tr>
            ))}
          </tbody>
        </ClippedTable>
      </Panel>

      <Panel
        eyebrow="Contracts and deploy"
        title="Deploy transactions"
        className="lg:col-span-5"
        aside={<Badge tone="neutral">{record.deployedAt.slice(0, 10)}</Badge>}
      >
        <ClippedTable>
          <thead>
            <tr>
              <th>Step</th>
              <th className="text-right">Height</th>
              <th className="text-right">Gas</th>
              <th className="text-right">Tx</th>
            </tr>
          </thead>
          <tbody>
            {record.runRecords.map((r) => (
              <tr key={r.tx}>
                <td className="text-black">{r.step}</td>
                <td className="text-right">{r.height.toLocaleString("en-US")}</td>
                <td className="text-right text-app-muted">{r.gasUsed.toLocaleString("en-US")}</td>
                <td className="text-right">
                  <TxLink hash={r.tx} />
                </td>
              </tr>
            ))}
          </tbody>
        </ClippedTable>
      </Panel>
    </div>
  );
}
