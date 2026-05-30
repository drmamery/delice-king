import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";

const router: IRouter = Router();

router.get("/categories", async (_req, res): Promise<void> => {
  const { data, error } = await supabaseAdmin
    .from("categories")
    .select("*")
    .order("id");
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json(data ?? []);
});

router.get("/categories/:id", async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "ID invalide" }); return; }

  const { data, error } = await supabaseAdmin
    .from("categories")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) { res.status(404).json({ error: "Catégorie introuvable" }); return; }
  res.json(data);
});

export default router;
