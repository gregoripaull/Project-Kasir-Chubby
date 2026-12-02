import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Search, X, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatRupiah } from "@/lib/format";

export const Route = createFileRoute("/produk")({
  head: () => ({
    meta: [
      { title: "Produk & Stok — KasirKu POS" },
      { name: "description", content: "Kelola daftar produk, harga, kategori, dan jumlah stok toko Anda." },
      { property: "og:title", content: "Produk & Stok — KasirKu POS" },
      { property: "og:description", content: "Kelola daftar produk, harga, kategori, dan jumlah stok toko Anda." },
    ],
  }),
  component: ProdukPage,
});

type FormState = {
  id?: string;
  name: string;
  sku: string;
  price: string;
  cost: string;
  stock: string;
  category_id: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  sku: "",
  price: "",
  cost: "",
  stock: "",
  category_id: "",
};

function ProdukPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<FormState | null>(null);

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
        .select("id, name, sku, price, cost, stock, category_id, is_active")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const catName = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q),
    );
  }, [products, search]);

  const stokMenipis = products.filter((p) => p.stock <= 5).length;

  const save = useMutation({
    mutationFn: async (f: FormState) => {
      const payload = {
        name: f.name.trim(),
        sku: f.sku.trim() || null,
        price: Number(f.price) || 0,
        cost: Number(f.cost) || 0,
        stock: Number(f.stock) || 0,
        category_id: f.category_id || null,
      };
      if (!payload.name) throw new Error("Nama produk wajib diisi");
      if (f.id) {
        const { error } = await supabase.from("products").update(payload).eq("id", f.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("products").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setForm(null);
      toast.success("Produk tersimpan");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("Produk dihapus");
    },
    onError: (e: Error) => toast.error(`Gagal menghapus: ${e.message}`),
  });

  return (
    <div className="min-h-screen p-5">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Produk & Stok</h1>
          <p className="text-sm text-muted-foreground">
            {products.length} produk terdaftar
            {stokMenipis > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                <AlertTriangle className="h-3 w-3" /> {stokMenipis} stok menipis
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => setForm(EMPTY_FORM)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" /> Tambah Produk
        </button>
      </header>

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari produk…"
          className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-ring focus:ring-2 focus:ring-ring/20"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Produk</th>
                <th className="px-4 py-3 font-semibold">Kategori</th>
                <th className="px-4 py-3 text-right font-semibold">Modal</th>
                <th className="px-4 py-3 text-right font-semibold">Harga Jual</th>
                <th className="px-4 py-3 text-right font-semibold">Stok</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Memuat data…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Belum ada produk.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="border-t border-border transition hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{p.sku ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {p.category_id ? (catName[p.category_id] ?? "—") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground">
                      {formatRupiah(Number(p.cost))}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatRupiah(Number(p.price))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={
                          p.stock <= 5
                            ? "rounded-md bg-destructive/10 px-2 py-0.5 font-semibold text-destructive"
                            : "font-medium"
                        }
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          aria-label={`Ubah ${p.name}`}
                          onClick={() =>
                            setForm({
                              id: p.id,
                              name: p.name,
                              sku: p.sku ?? "",
                              price: String(p.price),
                              cost: String(p.cost),
                              stock: String(p.stock),
                              category_id: p.category_id ?? "",
                            })
                          }
                          className="rounded-lg p-2 text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          aria-label={`Hapus ${p.name}`}
                          onClick={() => {
                            if (confirm(`Hapus produk "${p.name}"?`)) remove.mutate(p.id);
                          }}
                          className="rounded-lg p-2 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {form && (
        <ProductForm
          form={form}
          categories={categories}
          saving={save.isPending}
          onChange={setForm}
          onClose={() => setForm(null)}
          onSubmit={() => save.mutate(form)}
        />
      )}
    </div>
  );
}

function ProductForm({
  form,
  categories,
  saving,
  onChange,
  onClose,
  onSubmit,
}: {
  form: FormState;
  categories: { id: string; name: string }[];
  saving: boolean;
  onChange: (f: FormState) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold">
            {form.id ? "Ubah Produk" : "Tambah Produk"}
          </h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-md p-1 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <Field label="Nama produk">
            <input
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              required
              className="input-pos"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU">
              <input
                value={form.sku}
                onChange={(e) => onChange({ ...form, sku: e.target.value })}
                className="input-pos"
              />
            </Field>
            <Field label="Kategori">
              <select
                value={form.category_id}
                onChange={(e) => onChange({ ...form, category_id: e.target.value })}
                className="input-pos"
              >
                <option value="">— Pilih —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Modal">
              <input
                type="number"
                min={0}
                value={form.cost}
                onChange={(e) => onChange({ ...form, cost: e.target.value })}
                className="input-pos"
              />
            </Field>
            <Field label="Harga jual">
              <input
                type="number"
                min={0}
                value={form.price}
                onChange={(e) => onChange({ ...form, price: e.target.value })}
                className="input-pos"
              />
            </Field>
            <Field label="Stok">
              <input
                type="number"
                min={0}
                value={form.stock}
                onChange={(e) => onChange({ ...form, stock: e.target.value })}
                className="input-pos"
              />
            </Field>
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-border py-2.5 text-sm font-semibold transition hover:bg-muted"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
