import { redirect } from "next/navigation";

/** The first upload is now part of a new patient's first case. */
export default function SignUpRecordsPage() {
  redirect("/portal");
}
