import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Wallet, ReceiptText, TrendingUp, Package } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { formatRupiah, formatTanggal } from "@/lib/format";

export const Route = createFileRoute("/laporan")({
  head: () => ({
    meta: [
      { title: "Laporan Penjualan — KasirKu POS" },
      { name: "description", content: "Rekap omzet, jumlah transaksi, produk terlaris, dan riwayat penjualan." },
      { property: "og:title", content: "Laporan Penjualan — KasirKu POS" },
      { property: "og:description", content: "Rekap omzet, jumlah transaksi, produk terlaris, dan riwayat penjualan." },
    ],
  }),
  component: LaporanPage,
});

type Rentang = "hari_ini" | "7_hari" | "30_hari" | "semua";

const RENTANG_OPTIONS: { value: Rentang; label: string }[] = [
  { value: "hari_ini", label: "Hari ini" },
  { value: "7_hari", label: "7 hari" },
  { value: "30_hari", label: "30 hari" },
  { value: "semua", label: "Semua" },
];

function mulaiDari(rentang: Rentang): string | null {
  if (rentang === "semua") return null;
  const now = new Date();
  if (rentang === "hari_ini") {
    now.setHours(0, 0, 0, 0);
    return now.toISOString();
  }
  const days = rentang === "7_hari" ? 7 : 30;
  now.setDate(now.getDate() - days);
  now.setHours(0, 0, 0, 0);
  return now.toISOString();
}

function LaporanPage() {
  const [rentang, setRentang] = useState<Rentang>("7_hari");

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["laporan", rentang],
    queryFn: async () => {
      let query = supabase
        .from("transactions")
        .select("id, invoice_number, total, created_at, transaction_items(product_name, quantity, subtotal)")
        .order("created_at", { ascending: false });
      const from = mulaiDari(rentang);
      if (from) query = query.gte("created_at", from);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const ringkasan = useMemo(() => {
    const omzet = transactions.reduce((s, t) => s + Number(t.total), 0);
    const jumlahTrx = transactions.length;
    const itemTerjual = transactions.reduce(
      (s, t) => s + t.transaction_items.reduce((a, i) => a + i.quantity, 0),
      0,
    );
    const rataRata = jumlahTrx > 0 ? omzet / jumlahTrx : 0;
    return { omzet, jumlahTrx, itemTerjual, rataRata };
  }, [transactions]);

  const grafikHarian = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      const key = new Date(t.created_at).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
      });
      map.set(key, (map.get(key) ?? 0) + Number(t.total));
    }
    return Array.from(map.entries())
      .map(([tanggal, total]) => ({ tanggal, total }))
      .reverse();
  }, [transactions]);

  const terlaris = useMemo(() => {
    const map = new Map<string, { qty: number; total: number }>();
    for (const t of transactions) {
      for (const i of t.transaction_items) {
        const cur = map.get(i.product_name) ?? { qty: 0, total: 0 };
        cur.qty += i.quantity;
        cur.total += Number(i.subtotal);
        map.set(i.product_name, cur);
      }
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [transactions]);

  return (
    <div className="min-h-screen p-5">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Laporan Penjualan</h1>
          <p className="text-sm text-muted-foreground">Pantau performa penjualan toko Anda</p>
        </div>
        <div className="flex gap-1.5 rounded-xl border border-border bg-card p-1">
          {RENTANG_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => setRentang(o.value)}
              className={
                rentang === o.value
                  ? "rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                  : "rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-accent"
              }
            >
              {o.label}
            </button>
          ))}
        </div>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Memuat laporan…</p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard icon={Wallet} label="Total Omzet" value={formatRupiah(ringkasan.omzet)} />
            <StatCard icon={ReceiptText} label="Transaksi" value={String(ringkasan.jumlahTrx)} />
            <StatCard icon={Package} label="Item Terjual" value={String(ringkasan.itemTerjual)} />
            <StatCard
              icon={TrendingUp}
              label="Rata-rata / Transaksi"
              value={formatRupiah(Math.round(ringkasan.rataRata))}
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 xl:col-span-2">
              <h2 className="mb-4 font-display text-base font-bold">Omzet per Hari</h2>
              {grafikHarian.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Belum ada transaksi pada rentang ini.
                </p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={grafikHarian}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                      <XAxis dataKey="tanggal" tick={{ fontSize: 12 }} stroke="var(--color-muted-foreground)" />
                      <YAxis
                        tick={{ fontSize: 12 }}
                        stroke="var(--color-muted-foreground)"
                        tickFormatter={(v: number) => `${Math.round(v / 1000)}rb`}
                      />
                      <Tooltip
                        formatter={(value) => [formatRupiah(Number(value)), "Omzet"]}
                        contentStyle={{
                          background: "var(--color-card)",
                          border: "1px solid var(--color-border)",
                          borderRadius: "0.75rem",
                          fontSize: "0.875rem",
                        }}
                      />
                      <Bar dataKey="total" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="mb-4 font-display text-base font-bold">Produk Terlaris</h2>
              {terlaris.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Belum ada data.</p>
              ) : (
                <ol className="space-y-3">
                  {terlaris.map((p, idx) => (
                    <li key={p.name} className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent font-display text-xs font-bold text-accent-foreground">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{p.qty} terjual</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold">{formatRupiah(p.total)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">
            <h2 className="border-b border-border px-5 py-4 font-display text-base font-bold">
              Riwayat Transaksi
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Invoice</th>
                    <th className="px-5 py-3 font-semibold">Waktu</th>
                    <th className="px-5 py-3 text-right font-semibold">Item</th>
                    <th className="px-5 py-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                        Belum ada transaksi.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((t) => (
                      <tr key={t.id} className="border-t border-border transition hover:bg-muted/40">
                        <td className="px-5 py-3 font-mono text-xs font-semibold">
                          {t.invoice_number}
                        </td>
                        <td className="px-5 py-3 text-muted-foreground">
                          {formatTanggal(t.created_at)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {t.transaction_items.reduce((a, i) => a + i.quantity, 0)}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold">
                          {formatRupiah(Number(t.total))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 font-display text-xl font-bold tracking-tight">{value}</p>
    </div>
  );
}
