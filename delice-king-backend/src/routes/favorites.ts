import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middlewares/auth.js";

const router: IRouter = Router();

router.get("/favorites", requireAuth, async (req, res): Promise<void> => {
  const userId = req.supabaseUser!.id;

  const { data: favs } = await supabaseAdmin
    .from("favorites")
    .select("product_id")
    .eq("user_id", userId);

  if (!favs?.length) { res.json([]); return; }

  const ids = favs.map((f: any) => f.product_id);
  const { data: products } = await supabaseAdmin
    .from("products")
    .select("*, categories(name)")
    .in("id", ids)
    .eq("available", true);

  res.json((products ?? []).map((p: any) => ({
    id: p.id, name: p.name, description: p.description,
    price: Number(p.price), originalPrice: p.original_price ? Number(p.original_price) : null,
    imageUrl: p.image_url, categoryId: p.category_id, categoryName: p.categories?.name ?? null,
    available: p.available, isPopular: p.is_popular, isPromo: p.is_promo,
    prepTime: p.prep_time, ingredients: p.ingredients,
    rating: null, reviewCount: 0, createdAt: p.created_at,
  })));
});

router.post("/favorites/:productId", requireAuth, async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "ID invalide" }); return; }

  await supabaseAdmin.from("favorites")
    .upsert([{ user_id: req.supabaseUser!.id, product_id: productId }], { onConflict: "user_id,product_id" });
  res.status(201).json({ ok: true });
});

router.delete("/favorites/:productId", requireAuth, async (req, res): Promise<void> => {
  const productId = parseInt(Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId, 10);
  if (isNaN(productId)) { res.status(400).json({ error: "ID invalide" }); return; }

  await supabaseAdmin.from("favorites")
    .delete()
    .eq("user_id", req.supabaseUser!.id)
    .eq("product_id", productId);
  res.sendStatus(204);
});

export default router;
