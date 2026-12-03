"use client";
import Link from "next/link";
import { Sparkles, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { LeadForm } from "@/components/leads";
import { useData, Loading } from "@/components/common";
import type { Auth } from "@/lib/types";
export default function Embed() {
  const query = useData<Auth>("/auth/me");
  return (
    <main className="embed-page">
      <div className="northstar-logo">
        <Sparkles size={23} />
        northstar<span>digital</span>
      </div>
      <h1>Let’s start a conversation.</h1>
      <p>A fictional enquiry. A real automation.</p>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <p>
          <Link href="/" target="_top">
            Start a private LeadFlow demo
          </Link>{" "}
          before using this embedded form.
        </p>
      ) : (
        <LeadForm
          captureMode
          onSuccess={(v) =>
            toast.success(
              v.duplicate
                ? "Duplicate enquiry added to the original record."
                : "Enquiry captured. Return to LeadFlow to watch its workflow.",
            )
          }
        />
      )}
      <div className="embed-credit">
        <ShieldCheck size={14} />
        Demo Project — Developed by BIT-WOLF
      </div>
    </main>
  );
}
