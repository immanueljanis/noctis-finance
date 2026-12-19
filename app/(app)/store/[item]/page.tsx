import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StoreItemView } from "@/components/app/store/StoreItemView";
import { Loading } from "@/components/app/ui";
import { STORE_ITEMS, findItem } from "@/lib/store-catalog";

type Params = Promise<{ item: string }>;

export function generateStaticParams() {
  return STORE_ITEMS.map((i) => ({ item: i.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const item = findItem((await params).item);
  return { title: `${item?.name ?? "Item"} · Noctis Store`, description: item?.description };
}

async function Item({ params }: { params: Params }) {
  const { item } = await params;
  if (!findItem(item)) notFound();
  return <StoreItemView slug={item} />;
}

export default function StoreItemPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading label="Loading item…" />}>
      <Item params={params} />
    </Suspense>
  );
}
