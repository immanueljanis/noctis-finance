import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "My Plans · Noctis Finance",
  description: "Pay Later checkout happens on each Store item. Your plans and cash loans are on My Plans.",
};

/** Checkout moved to the Store item pages, so old links to /checkout land on My Plans. */
export default function CheckoutPage() {
  redirect("/plans");
}
