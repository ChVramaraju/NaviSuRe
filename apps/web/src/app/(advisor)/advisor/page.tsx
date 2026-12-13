import { redirect } from "next/navigation";

export default function AdvisorIndexRedirectPage() {
  redirect("/advisor/dashboard");
}
