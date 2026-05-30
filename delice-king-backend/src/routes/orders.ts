import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";
import { requireAuth, optionalAuth } from "../middlewares/auth.js";
import {
  ListOrdersQueryParams,
  CreateOrderBody,
  GetOrderParams,
  UpdateOrderStatusParams,
  UpdateOrderStatusBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

function fmt(o: any) {
  return {
    id: o.id,
    userId: o.user_id,
    customerName: o.customer_name,
    customerPhone: o.customer_phone,
    customerAddress: o.customer_address,
    status: o.status,
    total: Number(o.total),
    subtotal: Number(o.subtotal),
    deliveryFee: Number(o.delivery_fee),
    discount: Number(o.discount),
    couponCode: o.coupon_code,
    paymentMethod: o.payment_method,
    items: o.items ?? [],
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

// GET /orders
router.get("/orders", optionalAuth, async (req, res): Promise<void> => {
  const parsed = ListOrdersQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { status, page = 1 } = parsed.data;
  const limit = 20;
  const from = ((page as number) - 1) * limit;
  const to = from + limit - 1;

  let query = supabaseAdmin
    .from("orders")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  // Non-admin users only see their own orders
  if (req.supabaseUser?.role !== "admin") {
    if (!req.supabaseUser?.id) { res.json({ items: [], total: 0, page, limit }); return; }
    query = query.eq("user_id", req.supabaseUser.id);
  }

  if (status) query = query.eq("status", status);

  const { data, count, error } = await query;
  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ items: (data ?? []).map(fmt), total: count ?? 0, page, limit });
});

// POST /orders
router.post("/orders", optionalAuth, async (req, res): Promise<void> => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const userId = req.supabaseUser?.id ?? null;
  const { items, customerName, customerPhone, customerAddress, couponCode, paymentMethod, deliveryFee = 1500 } = parsed.data;

  let subtotal = 0;
  let maxDeliveryFee: number = 0;
  const orderItems = [];

  for (const item of items) {
    const { data: product } = await supabaseAdmin
      .from("products")
      .select("id, name, price, image_url")
      .eq("id", item.productId)
      .single();

    if (!product) { res.status(400).json({ error: `Produit ${item.productId} introuvable` }); return; }
    const unitPrice = Number(product.price);
    const productDeliveryFee = Number((product as any).delivery_fee ?? 1500);
    subtotal += unitPrice * item.quantity;
    // Use highest delivery fee among ordered products
    if (productDeliveryFee > (maxDeliveryFee as number)) maxDeliveryFee = productDeliveryFee;
    orderItems.push({ productId: item.productId, productName: product.name, quantity: item.quantity, unitPrice, imageUrl: product.image_url });
  }

  let discount = 0;
  if (couponCode) {
    const { data: coupon } = await supabaseAdmin
      .from("coupons")
      .select("*")
      .eq("code", couponCode.toUpperCase())
      .eq("is_active", true)
      .single();

    if (coupon) {
      discount = coupon.discount_type === "percentage"
        ? subtotal * (Number(coupon.discount_value) / 100)
        : Number(coupon.discount_value);
      await supabaseAdmin.from("coupons").update({ used_count: coupon.used_count + 1 }).eq("id", coupon.id);
    }
  }

  const finalDeliveryFee = maxDeliveryFee > 0 ? maxDeliveryFee : Number(deliveryFee ?? 1500);
  const total = subtotal + finalDeliveryFee - discount;

  const { data: order, error } = await supabaseAdmin.from("orders").insert([{
    user_id: userId,
    customer_name: customerName,
    customer_phone: customerPhone ?? null,
    customer_address: customerAddress ?? null,
    status: "pending",
    total,
    subtotal,
    delivery_fee: finalDeliveryFee,
    discount,
    coupon_code: couponCode ?? null,
    payment_method: paymentMethod ?? "cash",
    items: orderItems,
  }]).select().single();

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.status(201).json(fmt(order));
});

// GET /orders/:id
router.get("/orders/:id", optionalAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetOrderParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("*")
    .eq("id", params.data.id)
    .single();

  if (error || !order) { res.status(404).json({ error: "Commande introuvable" }); return; }
  res.json(fmt(order));
});

// PATCH /orders/:id  (admin only)
router.patch("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateOrderStatusParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }

  const parsed = UpdateOrderStatusBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  if (req.supabaseUser?.role !== "admin") {
    res.status(403).json({ error: "Accès refusé" });
    return;
  }

  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .update({ status: parsed.data.status })
    .eq("id", params.data.id)
    .select()
    .single();

  if (error || !order) { res.status(404).json({ error: "Commande introuvable" }); return; }
  res.json(fmt(order));
});

export default router;
