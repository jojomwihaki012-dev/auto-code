"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Shield, Search, CheckCircle2, Ban, CalendarPlus, ArrowLeft } from "lucide-react";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  accessStatus: string;
  trialExpiresAt: string | null;
  subscriptionExpiresAt: string | null;
}

interface AdminPayment {
  id: string;
  userEmail: string;
  reference: string;
  amountKes: number;
  phoneNumber: string;
  method: string;
  mpesaReceipt: string | null;
  status: string;
  createdAt: string;
}

export default function AdminDashboardPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [priceInput, setPriceInput] = useState("1500");
  const [search, setSearch] = useState("");
  const [grantTarget, setGrantTarget] = useState<AdminUser | null>(null);
  const [grantDuration, setGrantDuration] = useState<number | "permanent">(30);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/overview");
    if (!res.ok) {
      setError("Admin access required.");
      setLoading(false);
      return;
    }
    const data = await res.json();
    setUsers(data.users ?? []);
    setPayments(data.payments ?? []);
    setPriceInput(String(data.settings?.monthlyPriceKes ?? 1500));
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runAction = async (payload: Record<string, unknown>) => {
    await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadData();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07070b] text-zinc-400 flex items-center justify-center text-sm">
        Loading Admin Dashboard...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col items-center justify-center gap-4 p-4">
        <p className="text-rose-400 text-sm">{error}</p>
        <Link href="/" className="text-xs text-cyan-400 underline">
          Return to Workspace
        </Link>
      </div>
    );
  }

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-purple-400" />
            <h1 className="text-xl font-bold text-white">
              CodeBona AI — Admin Dashboard
            </h1>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Workspace
          </Link>
        </div>

        {/* Monthly Price Setting */}
        <div className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Monthly Subscription Price (KES)
            </h2>
            <p className="text-xs text-zinc-400">
              Applies to new M-Pesa STK Push and manual payments.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              className="w-28 rounded-lg border border-zinc-800 bg-[#07070b] px-3 py-1.5 text-sm font-mono text-white"
            />
            <button
              type="button"
              onClick={() =>
                runAction({
                  action: "update_price",
                  monthlyPriceKes: Number(priceInput),
                })
              }
              className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white cursor-pointer"
            >
              Save Price
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">
              Registered Users ({filteredUsers.length})
            </h2>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                className="rounded-lg border border-zinc-800 bg-[#07070b] pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Expires</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-white">{u.name}</p>
                      <p className="text-zinc-400">{u.email}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] uppercase font-mono bg-zinc-800 text-cyan-300">
                        {u.accessStatus}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-zinc-400">
                      {u.subscriptionExpiresAt
                        ? new Date(u.subscriptionExpiresAt).toLocaleDateString()
                        : u.trialExpiresAt
                        ? new Date(u.trialExpiresAt).toLocaleTimeString()
                        : "—"}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setGrantTarget(u);
                          setGrantDuration(30);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-purple-600/20 text-purple-300 border border-purple-500/30 cursor-pointer"
                      >
                        Grant Full Access
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction({ action: "extend_30_days", userId: u.id })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-600/20 text-cyan-300 border border-cyan-500/30 cursor-pointer"
                      >
                        <CalendarPlus className="h-3 w-3" /> +30d
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction({ action: "revoke_access", userId: u.id })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600/20 text-amber-300 border border-amber-500/30 cursor-pointer"
                      >
                        Revoke
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction({ action: "suspend_user", userId: u.id })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600/20 text-rose-300 border border-rose-500/30 cursor-pointer"
                      >
                        <Ban className="h-3 w-3" /> Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payments Table */}
        <div className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            Payment History ({payments.length})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Receipt / Method</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-zinc-300">
                      {p.reference}
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-300">{p.userEmail}</td>
                    <td className="py-2.5 pr-3 font-mono text-zinc-400">
                      {p.mpesaReceipt || "—"} ({p.method})
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-white">
                      KES {p.amountKes}
                    </td>
                    <td className="py-2.5 pr-3 uppercase font-mono text-[10px]">
                      {p.status}
                    </td>
                    <td className="py-2.5 text-right">
                      {p.status === "pending" && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction({
                              action: "approve_payment",
                              paymentId: p.id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {/* Grant Full Access Modal */}
        {grantTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 space-y-4">
              <h3 className="text-base font-semibold text-white">
                Grant Full Access
              </h3>
              <p className="text-xs text-zinc-400">
                Select access duration for{" "}
                <strong className="text-white">{grantTarget.email}</strong>:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { label: "7 Days", value: 7 },
                    { label: "30 Days", value: 30 },
                    { label: "90 Days", value: 90 },
                    { label: "180 Days", value: 180 },
                    { label: "Permanent Access", value: "permanent" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setGrantDuration(opt.value)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      grantDuration === opt.value
                        ? "bg-purple-600/25 border-purple-500 text-purple-200"
                        : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setGrantTarget(null)}
                  className="px-4 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await runAction({
                      action: "grant_access",
                      userId: grantTarget.id,
                      durationDays: grantDuration,
                    });
                    setGrantTarget(null);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-cyan-600 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm &amp; Unlock
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
