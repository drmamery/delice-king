import type { Request, Response, NextFunction } from "express";
import { supabaseAdmin } from "../lib/supabase.js";

declare global {
  namespace Express {
    interface Request {
      supabaseUser?: {
        id: string;
        email?: string;
        role: "user" | "admin" | "superadmin" | "restaurant";
        permissions: Record<string, boolean>;
      };
    }
  }
}

async function resolveUser(token: string) {
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role, permissions")
    .eq("id", user.id)
    .single();

  return {
    id: user.id,
    email: user.email,
    role: (profile?.role ?? "user") as "user" | "admin" | "superadmin" | "restaurant",
    permissions: (profile?.permissions ?? {}) as Record<string, boolean>,
  };
}

/** Vérifie le JWT Supabase et attache l'utilisateur à req.supabaseUser */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token manquant ou invalide" });
  }
  const user = await resolveUser(authHeader.slice(7));
  if (!user) return res.status(401).json({ error: "Session expirée ou invalide" });
  req.supabaseUser = user;
  next();
}

/** Attache l'utilisateur si token présent, mais ne bloque pas */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return next();
  const user = await resolveUser(authHeader.slice(7));
  if (user) req.supabaseUser = user;
  next();
}

/** Requiert admin OU superadmin */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const role = req.supabaseUser?.role;
  if (role !== "admin" && role !== "superadmin") {
    return res.status(403).json({ error: "Accès réservé aux administrateurs" });
  }
  next();
}

/** Requiert uniquement superadmin */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.supabaseUser?.role !== "superadmin") {
    return res.status(403).json({ error: "Accès réservé au super-administrateur" });
  }
  next();
}

/** Vérifie une permission spécifique (test admin) ou laisse passer le superadmin */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.supabaseUser;
    if (!user) return res.status(401).json({ error: "Non authentifié" });
    // superadmin a toutes les permissions
    if (user.role === "superadmin") return next();
    // admin classique vérifie ses permissions
    if (user.permissions[permission] === true) return next();
    return res.status(403).json({
      error: "Permission refusée",
      permission,
      message: "Le super-administrateur peut activer cette fonctionnalité dans les paramètres.",
    });
  };
}
