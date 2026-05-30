import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth.js";
import { supabaseAdmin } from "../lib/supabase.js";
import { UpdateProfileBody } from "@workspace/api-zod";

const router: IRouter = Router();

// Auth is handled by Supabase client-side.
// These endpoints only manage profile data.

// GET /auth/me — retourne le profil de l'utilisateur connecté
router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", req.supabaseUser!.id)
    .single();

  if (error || !data) {
    res.status(404).json({ error: "Profil introuvable" });
    return;
  }

  res.json({
    id: data.id,
    email: data.email,
    name: data.name,
    phone: data.phone,
    address: data.address,
    avatarUrl: data.avatar_url,
    role: data.role,
    isBlocked: data.is_blocked,
    createdAt: data.created_at,
  });
});

// PATCH /auth/profile — mise à jour du profil
router.patch("/auth/profile", requireAuth, async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone,
      address: parsed.data.address,
    })
    .eq("id", req.supabaseUser!.id)
    .select()
    .single();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  res.json({
    id: data.id,
    email: data.email,
    name: data.name,
    phone: data.phone,
    address: data.address,
    avatarUrl: data.avatar_url,
    role: data.role,
    isBlocked: data.is_blocked,
    createdAt: data.created_at,
  });
});

// Logout is handled by supabase.auth.signOut() on the frontend.
// This stub is kept for backward compatibility with the generated API client.
router.post("/auth/logout", (_req, res) => res.json({ ok: true }));

// These are no longer used (Supabase handles auth directly), kept as stubs.
router.post("/auth/register", (_req, res) =>
  res.status(410).json({ error: "Utilisez Supabase Auth directement" }));
router.post("/auth/login", (_req, res) =>
  res.status(410).json({ error: "Utilisez Supabase Auth directement" }));

export default router;
