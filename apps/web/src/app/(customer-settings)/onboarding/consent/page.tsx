import type { Metadata } from "next";
import { PostAuthConsentPanel } from "@/features/customer/components/settings/PostAuthConsentPanel";

export const metadata: Metadata = {
  title: "Post-Authentication Consent · NaviSuRe",
  description:
    "Review mandatory platform acknowledgments and manage granular optional & capability-gated consent preferences.",
};

export default function PostAuthConsentPage() {
  return <PostAuthConsentPanel />;
}
