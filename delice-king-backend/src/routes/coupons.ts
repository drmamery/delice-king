import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";

const router: IRouter = Router();

router.post("/coupons/validate", async (req, res): Promise<void> => {
  const code = (req.body?.code as string)?.toUpperCase();
  if (!code) { res.status(400).json({ error: "Code coupon requis" }); return; }

  const { data: coupon, error } = await supabaseAdmin
    .from("coupons")
    .select("*")
    .eq("code", code)
    .eq("is_active", true)
    .single();

  if (error || !coupon) { res.status(404).json({ error: "Coupon invalide ou expiré" }); return; }
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    res.status(404).json({ error: "Coupon expiré" }); return;
  }
  if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
    res.status(404).json({ error: "Coupon épuisé" }); return;
  }

  res.json({
    id: coupon.id,
    code: coupon.code,
    discountType: coupon.discount_type,
    discountValue: Number(coupon.discount_value),
    minOrderAmount: coupon.min_order_amount ? Number(coupon.min_order_amount) : null,
    maxUses: coupon.max_uses,
    usedCount: coupon.used_count,
    expiresAt: coupon.expires_at ?? null,
    isActive: coupon.is_active,
  });
});

export default router;
