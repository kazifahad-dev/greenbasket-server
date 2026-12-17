import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { AppError } from "./error.js";

export type Role = "admin" | "manager" | "customer";

export function requireAuth(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) throw new AppError(401, "আগে লগইন করুন");

    const { user } = session;
    if (user.isActive === false) throw new AppError(403, "আপনার অ্যাকাউন্ট বন্ধ আছে");
    if (roles.length > 0 && !roles.includes(user.role as Role)) {
      throw new AppError(403, "আপনার এই কাজের অনুমতি নেই");
    }

    res.locals.user = user;
    next();
  };
}