import { Router, type IRouter } from "express";
import { supabaseAdmin } from "../lib/supabase.js";
import { requireAuth, requireAdmin, requireSuperAdmin } from "../middlewares/auth.js";

const router: IRouter = Router();

router.use(requireAuth, requireAdmin);

// GET /admin/stats
router.get("/admin/stats", async (_req, res): Promise<void> => {
  const [ordersRes, profilesRes, productsRes, pendingRes, todayRes] = await Promise.all([
    supabaseAdmin.from("orders").select("total", { count: "exact" }),
    supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("products").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabaseAdmin.from("orders").select("total").gte("created_at", new Date().toISOString().slice(0, 10)),
  ]);

  const orders = ordersRes.data ?? [];
  const totalRevenue = orders.reduce((s: number, o: any) => s + Number(o.total), 0);
  const todayOrders = todayRes.data ?? [];
  const todayRevenue = todayOrders.reduce((s: number, o: any) => s + Number(o.total), 0);

  res.json({
    totalOrders: ordersRes.count ?? 0,
    totalRevenue,
    totalUsers: profilesRes.count ?? 0,
    totalProducts: productsRes.count ?? 0,
    pendingOrders: pendingRes.count ?? 0,
    todayOrders: todayOrders.length,
    todayRevenue,
    avgOrderValue: orders.length ? totalRevenue / orders.length : 0,
  });
});

// GET /admin/sales-chart
router.get("/admin/sales-chart", async (req, res): Promise<void> => {
  const days = parseInt((req.query.days as string) ?? "7", 10) || 7;
  const since = new Date();
  since.setDate(since.getDate() - days);

  const { data: orders } = await supabaseAdmin
    .from("orders")
    .select("total, created_at")
    .gte("created_at", since.toISOString())
    .neq("status", "cancelled");

  const map: Record<string, { revenue: number; orders: number }> = {};
  for (const o of orders ?? []) {
    const day = (o.created_at as string).slice(0, 10);
    if (!map[day]) map[day] = { revenue: 0, orders: 0 };
    map[day].revenue += Number(o.total);
    map[day].orders += 1;
  }

  res.json(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v })));
});

// GET /admin/top-products
router.get("/admin/top-products", async (_req, res): Promise<void> => {
  const { data: orders } = await supabaseAdmin.from("orders").select("items");
  const productMap: Record<number, any> = {};

  for (const order of orders ?? []) {
    for (const item of (order.items as any[]) ?? []) {
      if (!productMap[item.productId]) {
        productMap[item.productId] = { name: item.productName, totalSold: 0, revenue: 0, imageUrl: item.imageUrl };
      }
      productMap[item.productId].totalSold += item.quantity;
      productMap[item.productId].revenue += item.quantity * item.unitPrice;
    }
  }

  res.json(
    Object.entries(productMap)
      .map(([id, d]) => ({ id: parseInt(id, 10), ...d }))
      .sort((a, b) => b.totalSold - a.totalSold)
      .slice(0, 10)
  );
});

// GET /admin/users
router.get("/admin/users", async (req, res): Promise<void> => {
  const page = parseInt((req.query.page as string) ?? "1", 10);
  const limit = 20;
  const from = (page - 1) * limit;

  const { data, count, error } = await supabaseAdmin
    .from("profiles")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + limit - 1);

  if (error) { res.status(500).json({ error: error.message }); return; }

  res.json({
    items: (data ?? []).map((u: any) => ({
      id: u.id, email: u.email, name: u.name, phone: u.phone,
      address: u.address, avatarUrl: u.avatar_url, role: u.role,
      isBlocked: u.is_blocked, permissions: u.permissions, createdAt: u.created_at,
    })),
    total: count ?? 0, page, limit,
  });
});

// PATCH /admin/users/:id — superadmin uniquement pour changer rôle/permissions
router.patch("/admin/users/:id", async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const { name, role, isBlocked, permissions } = req.body;
  const caller = req.supabaseUser!;

  // Seul le superadmin peut changer le rôle ou les permissions
  if ((role !== undefined || permissions !== undefined) && caller.role !== "superadmin") {
    res.status(403).json({ error: "Seul le super-administrateur peut modifier les rôles et permissions" });
    return;
  }

  const update: any = {};
  if (name !== undefined) update.name = name;
  if (role !== undefined) update.role = role;
  if (isBlocked !== undefined) update.is_blocked = isBlocked;
  if (permissions !== undefined) update.permissions = permissions;

  const { error } = await supabaseAdmin.from("profiles").update(update).eq("id", id);
  if (error) { res.status(500).json({ error: error.message }); return; }

  if (role !== undefined) {
    await supabaseAdmin.auth.admin.updateUserById(id, { app_metadata: { role } });
  }

  res.json({ success: true });
});

// GET /admin/test-admin-permissions — récupère les permissions du compte test
router.get("/admin/test-admin-permissions", requireSuperAdmin, async (_req, res): Promise<void> => {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, name, email, permissions")
    .eq("email", "admin.test@deliceking.ci")
    .single();

  if (error || !data) { res.status(404).json({ error: "Compte test introuvable" }); return; }
  res.json(data);
});

// PATCH /admin/test-admin-permissions — superadmin configure les permissions du test admin
router.patch("/admin/test-admin-permissions", requireSuperAdmin, async (req, res): Promise<void> => {
  const { permissions } = req.body;
  if (!permissions || typeof permissions !== "object") {
    res.status(400).json({ error: "Permissions invalides" }); return;
  }

  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ permissions })
    .eq("email", "admin.test@deliceking.ci");

  if (error) { res.status(500).json({ error: error.message }); return; }
  res.json({ success: true });
});

export default router;
