CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT UNIQUE,
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  change NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL,
  quantity INTEGER NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transaction_items TO anon;
GRANT ALL ON public.categories TO service_role;
GRANT ALL ON public.products TO service_role;
GRANT ALL ON public.transactions TO service_role;
GRANT ALL ON public.transaction_items TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public access" ON public.categories FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.products FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.transactions FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "public access" ON public.transaction_items FOR ALL TO anon USING (true) WITH CHECK (true);

INSERT INTO public.categories (name) VALUES ('Makanan'), ('Minuman'), ('Snack'), ('Lainnya');

INSERT INTO public.products (category_id, name, sku, price, cost, stock)
SELECT c.id, p.name, p.sku, p.price, p.cost, p.stock
FROM (VALUES
  ('Makanan','Nasi Goreng Spesial','MKN-001',25000,15000,50),
  ('Makanan','Mie Ayam Bakso','MKN-002',20000,12000,40),
  ('Makanan','Ayam Geprek','MKN-003',18000,10000,35),
  ('Makanan','Soto Ayam','MKN-004',22000,13000,30),
  ('Minuman','Es Teh Manis','MNM-001',5000,2000,100),
  ('Minuman','Kopi Susu Gula Aren','MNM-002',15000,8000,60),
  ('Minuman','Jus Alpukat','MNM-003',12000,7000,25),
  ('Minuman','Es Jeruk','MNM-004',7000,3000,80),
  ('Snack','Kentang Goreng','SNK-001',12000,6000,45),
  ('Snack','Pisang Goreng Keju','SNK-002',10000,5000,20),
  ('Snack','Roti Bakar Coklat','SNK-003',13000,6500,30),
  ('Lainnya','Air Mineral 600ml','LNY-001',4000,2500,120)
) AS p(cat, name, sku, price, cost, stock)
JOIN public.categories c ON c.name = p.cat;