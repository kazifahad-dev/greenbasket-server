import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
export class AppError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function notFound(req: Request, res: Response) {
  res.status(404).json({ success: false, message: "Route not found" });
}

export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction) {
  console.error(error);
    if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    res.status(400).json({ success: false, message: "Information Incorrect : " + error.message });
    return;
  }
  const isKnown = error instanceof AppError;
  res.status(isKnown ? error.status : 500).json({
    success: false,
    message: isKnown ? error.message : "Got problem in server",
  });
}
