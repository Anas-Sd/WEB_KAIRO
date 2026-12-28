"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, Lock, ShieldCheck, AlertCircle, Loader2 } from "lucide-react";

function OAuthAuthorizeInner() {
  const sp = useSearchParams();

  const clientId = sp.get("client_id") || "";
  const redirectUri = sp.get("redirect_uri") || "";
  const responseType = sp.get("response_type") || "code";
  const scope = sp.get("scope") || "tasks:read tasks:write offline_access";
  const state = sp.get("state") || "";
  const codeChallenge = sp.get("code_challenge") || "";
  const codeChallengeMethod = sp.get("code_challenge_method") || "";
  const resource = sp.get("resource") || "";

  const [checkingClient, setCheckingClient] = useState(true);
  const [clientName, setClientName] = useState("ChatGPT");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [accessCode, setAccessCode] = useState("");
  const [savedSessionCode, setSavedSessionCode] = useState<string | null>(null);
  const [savedSessionName, setSavedSessionName] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kairo_session");
      if (raw) {
        const parsed = JSON.parse(raw) as { code?: string; name?: string };
        if (parsed?.code) {
          setSavedSessionCode(parsed.code);
          setSavedSessionName(parsed.name || parsed.code);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function validate() {
      setCheckingClient(true);
      setValidationError(null);
      try {
        const q = new URLSearchParams({
          mode: "info",
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
        });
        const resp = await fetch(`/api/oauth/authorize?${q.toString()}`);
        const data = (await resp.json()) as {
          valid?: boolean;
          clientName?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!resp.ok || !data.valid) {
          setValidationError(data.error || "Invalid OAuth authorization request.");
        } else {
          setClientName(data.clientName || "ChatGPT");
        }
      } catch {
        if (!cancelled) {
          setValidationError("Could not validate OAuth client configuration.");
        }
      } finally {
        if (!cancelled) setCheckingClient(false);
      }
    }

    if (clientId && redirectUri) {
      validate();
    } else {
      setCheckingClient(false);
      setValidationError("Missing OAuth request parameters (client_id / redirect_uri).");
    }
    return () => {
      cancelled = true;
    };
  }, [clientId, redirectUri, responseType, codeChallenge, codeChallengeMethod]);

  const handleDecision = async (decision: "allow" | "deny", overrideCode?: string) => {
    setSubmitError(null);
    const codeToUse = (overrideCode ?? accessCode).trim();
    if (decision === "allow" && !codeToUse) {
      setSubmitError("Please enter your Kairo Access Code.");
      return;
    }

    setIsSubmitting(true);
    try {
      const resp = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          accessCode: codeToUse,
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
          scope,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          resource,
        }),
      });
      const data = (await resp.json()) as { redirectUrl?: string; error?: string };
      if (!resp.ok || !data.redirectUrl) {
        setSubmitError(data.error || "Authorization failed.");
        setIsSubmitting(false);
        return;
      }
      window.location.href = data.redirectUrl;
    } catch {
      setSubmitError("Network error while authorizing. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07070A] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/35 flex items-center justify-center text-[#C5C0FF]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Connect Kairo MCP</h1>
            <p className="text-xs text-[#918EA2]">
              Authorize <span className="text-white font-semibold">{clientName}</span> to access your Kairo Tasks
            </p>
          </div>
        </div>

        {checkingClient ? (
          <div className="py-10 flex flex-col items-center gap-3 text-sm text-[#918EA2]">
            <Loader2 className="w-6 h-6 animate-spin text-[#5A45FF]" />
            <span>Verifying authorization request...</span>
          </div>
        ) : validationError ? (
          <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FFB4AB] text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Authorization Request Error</span>
            </div>
            <p>{validationError}</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#131318] border border-[#1C1C20] p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#918EA2]">
                Requested Phase 1 Permissions (Tasks Tab)
              </p>
              <ul className="space-y-2 text-xs text-[#D5D2E3]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#68DBA9] shrink-0 mt-0.5" />
                  <span>Read tasks (Overdue, Snoozed, Today, Tomorrow, Upcoming, Completed, specific dates) & next alarm</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#68DBA9] shrink-0 mt-0.5" />
                  <span>Create, update, complete/uncomplete, snooze, reactivate for today, and delete tasks (with confirmation)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#68DBA9] shrink-0 mt-0.5" />
                  <span>Export filtered tasks in CSV, TXT, and searchable PDF</span>
                </li>
              </ul>
            </div>

            {savedSessionCode && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setAccessCode(savedSessionCode);
                  handleDecision("allow", savedSessionCode);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#5A45FF]/15 hover:bg-[#5A45FF]/25 border border-[#5A45FF]/40 text-xs font-semibold text-[#C5C0FF] flex items-center justify-between transition-colors disabled:opacity-50"
              >
                <span>Continue as signed-in account ({savedSessionName})</span>
                <span className="text-[11px] text-[#68DBA9]">One-click</span>
              </button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDecision("allow");
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#918EA2] mb-1.5">
                  Kairo Access Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#918EA2] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Enter your personal Kairo access code"
                    autoFocus
                    className="w-full bg-[#161619] border border-[#24242C] focus:border-[#5A45FF] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#666375] focus:outline-none"
                  />
                </div>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#FFB4AB] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleDecision("deny")}
                  className="flex-1 py-2.5 rounded-xl bg-[#161619] hover:bg-[#1E1E24] border border-[#24242C] text-xs font-semibold text-[#C8C4D9] transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Authorizing...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Authorize Access</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            <p className="text-[11px] text-[#7A778A] text-center">
              Access is scoped exclusively to your Kairo account&apos;s Tasks via OAuth 2.1 + PKCE.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OAuthAuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07070A] text-white flex items-center justify-center p-4">
          <Loader2 className="w-6 h-6 animate-spin text-[#5A45FF]" />
        </div>
      }
    >
      <OAuthAuthorizeInner />
    </Suspense>
  );
}
