import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Plus, Minus, Trash2, Receipt, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatRupiah } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kasir — KasirKu POS" },
      { name: "description", content: "Layar kasir: pilih produk, hitung keranjang, terima pembayaran, dan cetak struk." },
      { property: "og:title", content: "Kasir — KasirKu POS" },
      { property: "og:description", content: "Layar kasir: pilih produk, hitung keranjang, terima pembayaran, dan cetak struk." },
    ],
  }),
  component: KasirPage,
});

const PAJAK = 0.11;

type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  stock: number;
};

type Receipt = {
  invoice: string;
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  change: number;
};

function KasirPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("semua");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paidInput, setPaidInput] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, sku, price, stock, category_id")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = activeCategory === "semua" || p.category_id === activeCategory;
      const matchSearch =
        !q || p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, search, activeCategory]);

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const tax = Math.round(subtotal * PAJAK);
  const total = subtotal + tax;
  const paid = Number(paidInput) || 0;
  const change = paid - total;

  function addToCart(p: (typeof products)[number]) {
    if (p.stock <= 0) {
      toast.error(`${p.name} stok habis`);
      return;
    }
    setCart((prev) => {
      const found = prev.find((i) => i.id === p.id);
      if (found) {
        if (found.quantity >= p.stock) {
          toast.error(`Stok ${p.name} hanya ${p.stock}`);
          return prev;
        }
        return prev.map((i) => (i.id === p.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        { id: p.id, name: p.name, price: Number(p.price), quantity: 1, stock: p.stock },
      ];
    });
  }

  function changeQty(id: string, delta: number) {
    setCart((prev) =>
      prev.flatMap((i) => {
        if (i.id !== id) return [i];
        const next = i.quantity + delta;
        if (next <= 0) return [];
        if (next > i.stock) {
          toast.error(`Stok ${i.name} hanya ${i.stock}`);
          return [i];
        }
        return [{ ...i, quantity: next }];
      }),
    );
  }

  const checkout = useMutation({
    mutationFn: async () => {
      const invoice = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(Math.random() * 90000 + 10000)}`;
      const { data: trx, error: trxErr } = await supabase
        .from("transactions")
        .insert({
          invoice_number: invoice,
          subtotal,
          tax,
          total,
          paid,
          change: change > 0 ? change : 0,
          payment_method: "cash",
        })
        .select("id, invoice_number")
        .single();
      if (trxErr) throw trxErr;

      const { error: itemErr } = await supabase.from("transaction_items").insert(
        cart.map((i) => ({
          transaction_id: trx.id,
          product_id: i.id,
          product_name: i.name,
          price: i.price,
          quantity: i.quantity,
          subtotal: i.price * i.quantity,
        })),
      );
      if (itemErr) throw itemErr;

      for (const i of cart) {
        const { error } = await supabase
          .from("products")
          .update({ stock: i.stock - i.quantity })
          .eq("id", i.id);
        if (error) throw error;
      }

      return { invoice: trx.invoice_number };
    },
    onSuccess: ({ invoice }) => {
      setReceipt({ invoice, items: cart, subtotal, tax, total, paid, change });
      setCart([]);
      setPaidInput("");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["laporan"] });
      toast.success("Transaksi berhasil disimpan");
    },
    onError: (e: Error) => toast.error(`Gagal menyimpan transaksi: ${e.message}`),
  });

  const bisaBayar = cart.length > 0 && paid >= total && !checkout.isPending;

  return (
    <div className="flex h-screen flex-col lg:flex-row">
      {/* Daftar produk */}
      <section className="flex min-h-0 flex-1 flex-col p-5">
        <header className="mb-4">
          <h1 className="font-display text-2xl font-bold tracking-tight">Kasir</h1>
          <p className="text-sm text-muted-foreground">Pilih produk untuk ditambahkan ke keranjang</p>
        </header>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk atau SKU…"
            className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {[{ id: "semua", name: "Semua" }, ...categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCategory(c.id)}
              className={
                activeCategory === c.id
                  ? "rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground"
                  : "rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
              }
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-2">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Memuat produk…</p>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada produk yang cocok.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={p.stock <= 0}
                  className="group flex flex-col items-start rounded-2xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-ring hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
                >
                  <span className="text-xs font-medium text-muted-foreground">{p.sku}</span>
                  <span className="mt-1 line-clamp-2 font-semibold leading-tight">{p.name}</span>
                  <span className="mt-3 font-display text-lg font-bold text-primary">
                    {formatRupiah(Number(p.price))}
                  </span>
                  <span
                    className={
                      p.stock <= 5
                        ? "mt-1 text-xs font-medium text-destructive"
                        : "mt-1 text-xs text-muted-foreground"
                    }
                  >
                    Stok: {p.stock}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Keranjang */}
      <aside className="flex w-full shrink-0 flex-col border-l border-border bg-card lg:w-96">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-display text-lg font-bold">Keranjang</h2>
          <p className="text-xs text-muted-foreground">{cart.length} jenis produk</p>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <p className="mt-8 text-center text-sm text-muted-foreground">
              Keranjang masih kosong.
            </p>
          ) : (
            <ul className="space-y-3">
              {cart.map((i) => (
                <li key={i.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{i.name}</p>
                      <p className="text-xs text-muted-foreground">{formatRupiah(i.price)}</p>
                    </div>
                    <button
                      onClick={() => setCart((prev) => prev.filter((x) => x.id !== i.id))}
                      aria-label={`Hapus ${i.name}`}
                      className="rounded-md p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => changeQty(i.id, -1)}
                        aria-label="Kurangi"
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border transition hover:bg-accent"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">{i.quantity}</span>
                      <button
                        onClick={() => changeQty(i.id, 1)}
                        aria-label="Tambah"
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border transition hover:bg-accent"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold">{formatRupiah(i.price * i.quantity)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 border-t border-border px-5 py-4">
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{formatRupiah(subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Pajak 11%</span>
              <span>{formatRupiah(tax)}</span>
            </div>
            <div className="flex justify-between pt-1 font-display text-xl font-bold">
              <span>Total</span>
              <span className="text-primary">{formatRupiah(total)}</span>
            </div>
          </div>

          <div>
            <label htmlFor="bayar" className="mb-1 block text-xs font-medium text-muted-foreground">
              Uang dibayar
            </label>
            <input
              id="bayar"
              type="number"
              min={0}
              value={paidInput}
              onChange={(e) => setPaidInput(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-right font-display text-lg font-bold outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[total, 50000, 100000, 200000].map((v, idx) => (
                <button
                  key={idx}
                  onClick={() => setPaidInput(String(v))}
                  disabled={v <= 0}
                  className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium transition hover:bg-accent disabled:opacity-40"
                >
                  {idx === 0 ? "Uang pas" : formatRupiah(v)}
                </button>
              ))}
            </div>
          </div>

          {paid > 0 && (
            <div className="flex justify-between rounded-lg bg-muted px-3 py-2 text-sm font-semibold">
              <span>Kembalian</span>
              <span className={change < 0 ? "text-destructive" : "text-success"}>
                {formatRupiah(Math.max(change, 0))}
              </span>
            </div>
          )}

          <button
            onClick={() => checkout.mutate()}
            disabled={!bisaBayar}
            className="w-full rounded-xl bg-primary py-3 font-display text-base font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {checkout.isPending ? "Memproses…" : "Bayar & Simpan"}
          </button>
        </div>
      </aside>

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function ReceiptModal({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-bold">Struk Pembayaran</h3>
          </div>
          <button onClick={onClose} aria-label="Tutup" className="rounded-md p-1 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-center text-xs text-muted-foreground">{receipt.invoice}</p>
        <div className="my-4 border-t border-dashed border-border" />

        <ul className="space-y-2 text-sm">
          {receipt.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">
                {i.name} <span className="text-muted-foreground">×{i.quantity}</span>
              </span>
              <span className="shrink-0 font-medium">{formatRupiah(i.price * i.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="my-4 border-t border-dashed border-border" />

        <div className="space-y-1 text-sm">
          <Row label="Subtotal" value={formatRupiah(receipt.subtotal)} />
          <Row label="Pajak 11%" value={formatRupiah(receipt.tax)} />
          <div className="flex justify-between pt-1 font-display text-lg font-bold">
            <span>Total</span>
            <span>{formatRupiah(receipt.total)}</span>
          </div>
          <Row label="Tunai" value={formatRupiah(receipt.paid)} />
          <Row label="Kembalian" value={formatRupiah(Math.max(receipt.change, 0))} />
        </div>

        <p className="mt-5 text-center text-xs text-muted-foreground">Terima kasih atas kunjungan Anda</p>

        <button
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          Transaksi Baru
        </button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
