import { redirect } from "next/navigation";

/** Private transfer now lives on the account page; old links land on its section. */
export default function ShieldPage() {
  redirect("/account#private-transfer");
}
