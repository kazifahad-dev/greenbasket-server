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

    if (!session) throw new AppError(401, "Please Login");

    const { user } = session;
    if (user.isActive === false) throw new AppError(403, "Your account is closed");
    if (roles.length > 0 && !roles.includes(user.role as Role)) {
      throw new AppError(403, "You don't have permission for this work");
    }

    res.locals.user = user;
    next();
  };
}