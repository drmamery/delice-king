import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";
import { optionalAuth } from "../middlewares/auth.js";

const router: IRouter = Router();

router.get("/products/:id/reviews", async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID invalide" }); return; }

  const { data, error } = await supabaseAdmin
    .from("reviews")
    .select("*")
    .eq("product_id", id)
    .order("created_at", { ascending: false });

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json((data ?? []).map((r: any) => ({
    id: r.id, productId: r.product_id, userId: r.user_id,
    userName: r.user_name, rating: r.rating, comment: r.comment, createdAt: r.created_at,
  })));
});

router.post("/products/:id/reviews", optionalAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID invalide" }); return; }

  const { rating, comment, userName } = req.body;
  if (!rating || rating < 1 || rating > 5) { res.status(400).json({ error: "Note invalide (1-5)" }); return; }

  const { data, error } = await supabaseAdmin.from("reviews").insert([{
    product_id: id,
    user_id: req.supabaseUser?.id ?? null,
    user_name: userName ?? "Anonyme",
    rating,
    comment: comment ?? null,
  }]).select().single();

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.status(201).json(data);
});

export default router;
