import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";
import { requireAuth, requireAdmin, requirePermission } from "../middlewares/auth.js";
import {
  ListProductsQueryParams,
  GetProductParams,
  CreateProductBody,
  UpdateProductParams,
  UpdateProductBody,
  DeleteProductParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function fmt(p: any) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    originalPrice: p.original_price ? Number(p.original_price) : null,
    imageUrl: p.image_url,
    categoryId: p.category_id,
    categoryName: p.categories?.name ?? null,
    available: p.available,
    isPopular: p.is_popular,
    isPromo: p.is_promo,
    prepTime: p.prep_time,
    ingredients: p.ingredients,
    rating: p.rating ?? null,
    reviewCount: p.review_count ?? 0,
    deliveryFee: p.delivery_fee ? Number(p.delivery_fee) : 1500,
    createdAt: p.created_at,
  };
}

// GET /products/featured
router.get("/products/featured", async (_req, res): Promise<void> => {
  const { data, error } = await supabaseAdmin
    .from("products")
    .select("*, categories(name)")
    .eq("is_popular", true)
    .eq("available", true)
    .order("created_at", { ascending: false })
    .limit(8);

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json((data ?? []).map(fmt));
});

// GET /products
router.get("/products", async (req, res): Promise<void> => {
  const parsed = ListProductsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { categoryId, search, page = 1, limit = 12, popular } = parsed.data;
  const from = ((page as number) - 1) * (limit as number);
  const to = from + (limit as number) - 1;

  let query = supabaseAdmin
    .from("products")
    .select("*, categories(name)", { count: "exact" })
    .eq("available", true)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (categoryId) query = query.eq("category_id", categoryId);
  if (search) query = query.ilike("name", `%${search}%`);
  if (popular) query = query.eq("is_popular", true);

  const { data, count, error } = await query;
  if (error) { res.status(500).json({ error: error.message }); return; }

  res.json({ items: (data ?? []).map(fmt), total: count ?? 0, page, limit });
});

// POST /products  (admin only)
router.post("/products", requireAuth, requireAdmin, requirePermission("products_create"), async (req, res): Promise<void> => {
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { data, error } = await supabaseAdmin.from("products").insert([{
    name: parsed.data.name,
    description: parsed.data.description,
    price: parsed.data.price,
    original_price: parsed.data.originalPrice ?? null,
    image_url: parsed.data.imageUrl ?? null,
    category_id: parsed.data.categoryId,
    available: parsed.data.available ?? true,
    is_popular: parsed.data.isPopular ?? false,
    is_promo: parsed.data.isPromo ?? false,
    prep_time: parsed.data.prepTime ?? null,
    ingredients: parsed.data.ingredients ?? null,
    delivery_fee: (parsed.data as any).deliveryFee ?? 1500,
  }]).select("*, categories(name)").single();

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.status(201).json(fmt(data));
});

// GET /products/:id
router.get("/products/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetProductParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const { data: product, error } = await supabaseAdmin
    .from("products")
    .select("*, categories(name)")
    .eq("id", params.data.id)
    .single();

  if (error || !product) { res.status(404).json({ error: "Produit introuvable" }); return; }

  // Get reviews for rating
  const { data: reviews } = await supabaseAdmin
    .from("reviews")
    .select("rating")
    .eq("product_id", params.data.id);

  const reviewArr = reviews ?? [];
  const rating = reviewArr.length > 0
    ? reviewArr.reduce((s: number, r: any) => s + r.rating, 0) / reviewArr.length
    : null;

  res.json(fmt({ ...product, rating, review_count: reviewArr.length }));
});

// PATCH /products/:id  (admin only)
router.patch("/products/:id", requireAuth, requireAdmin, requirePermission("products_edit"), async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateProductParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const parsed = UpdateProductBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const update: any = {};
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.description !== undefined) update.description = parsed.data.description;
  if (parsed.data.price !== undefined) update.price = parsed.data.price;
  if (parsed.data.originalPrice !== undefined) update.original_price = parsed.data.originalPrice;
  if (parsed.data.imageUrl !== undefined) update.image_url = parsed.data.imageUrl;
  if (parsed.data.categoryId !== undefined) update.category_id = parsed.data.categoryId;
  if (parsed.data.available !== undefined) update.available = parsed.data.available;
  if (parsed.data.isPopular !== undefined) update.is_popular = parsed.data.isPopular;
  if (parsed.data.isPromo !== undefined) update.is_promo = parsed.data.isPromo;
  if (parsed.data.prepTime !== undefined) update.prep_time = parsed.data.prepTime;
  if (parsed.data.ingredients !== undefined) update.ingredients = parsed.data.ingredients;
  if ((parsed.data as any).deliveryFee !== undefined) update.delivery_fee = (parsed.data as any).deliveryFee;

  const { data, error } = await supabaseAdmin
    .from("products")
    .update(update)
    .eq("id", params.data.id)
    .select("*, categories(name)")
    .single();

  if (error) { res.status(404).json({ error: "Produit introuvable" }); return; }
  res.json(fmt(data));
});

// DELETE /products/:id  (admin only)
router.delete("/products/:id", requireAuth, requireAdmin, requirePermission("products_delete"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteProductParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const { error } = await supabaseAdmin.from("products").delete().eq("id", params.data.id);
  if (error) { res.status(404).json({ error: "Produit introuvable" }); return; }
  res.sendStatus(204);
});

export default router;
