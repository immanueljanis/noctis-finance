import { redirect } from "next/navigation";

/** The overview moved into the proof page. */
export default function DashboardPage() {
  redirect("/proof");
}
