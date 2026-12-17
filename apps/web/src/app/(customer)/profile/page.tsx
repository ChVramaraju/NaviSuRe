import { redirect } from "next/navigation";

export default function ProfileAliasRedirectPage() {
  redirect("/settings/account");
}
