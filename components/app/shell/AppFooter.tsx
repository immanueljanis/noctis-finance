import Link from "next/link";
import { AddressLink } from "@/components/app/ui/TxLink";

const NOCTIS_CONTRACT = "me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh";
const TUSDT_CONTRACT = "me16a68pskywpvqx34ngsg4peum40d0xq3x0zm0y2ujmgjwfd7wsq6q49rt53";

export function AppFooter() {
  return (
    <footer className="arche-rails mx-auto w-full max-w-[1440px] px-[30px] phone:px-[15px]">
      <div className="arche-mono flex flex-wrap items-center gap-x-[24px] gap-y-[8px] border-t border-dashed border-arche-line py-[20px] text-[12px] text-app-muted">
        <span className="font-medium text-black">Noctis Finance</span>
        <span>ME Testnet · mechain_400-1</span>
        <Link href="/proof" className="app-link">
          Proof
        </Link>
        <AddressLink address={NOCTIS_CONTRACT}>Noctis Contract</AddressLink>
        <AddressLink address={TUSDT_CONTRACT}>tUSDT Token</AddressLink>
        <Link href="/admin" className="app-link">
          Admin
        </Link>
        <Link href="/" className="app-link ml-auto text-black phone:ml-0">
          Home
        </Link>
      </div>
    </footer>
  );
}
