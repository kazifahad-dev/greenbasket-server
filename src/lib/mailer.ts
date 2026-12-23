import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export async function sendMail(to: string, subject: string, html: string) {
  if (!env.smtpUser || !env.smtpPass) {
    throw new Error("ইমেইল সার্ভিস সেট করা নেই");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: env.smtpUser, pass: env.smtpPass },
  });

  await transporter.sendMail({ from: `GreenBasket <${env.smtpUser}>`, to, subject, html });
}