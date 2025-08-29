// contact-api-server.js
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "http://localhost:5173,http://localhost:3000").split(",");

app.use(helmet());
app.use(express.json({ limit: "200kb" }));
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    },
    methods: ["POST", "GET", "OPTIONS"],
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/", limiter);

app.get("/health", (req, res) => res.status(200).json({ ok: true }));

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function sanitize(str = "") {
  return String(str).replace(/[\r\n]/g, " ").trim();
}

app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, message, phone } = req.body || {};

    const errors = [];
    if (!name || sanitize(name).length < 2) errors.push("Name is required");
    const emailRegex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
    if (!email || !emailRegex.test(email)) errors.push("Valid email is required");
    if (!message || sanitize(message).length < 5) errors.push("Message is too short");
    if (errors.length) return res.status(400).json({ ok: false, errors });

    const html = `
      <h2>New Contact Form Submission</h2>
      <p><strong>Name:</strong> ${sanitize(name)}</p>
      <p><strong>Email:</strong> ${sanitize(email)}</p>
      ${phone ? `<p><strong>Phone:</strong> ${sanitize(phone)}</p>` : ""}
      <p><strong>Message:</strong></p>
      <p>${sanitize(message)}</p>
      <hr/>
      <small>Sent from Devansh & Diya Enterprises website</small>
    `;

    const info = await transporter.sendMail({
      from: `Website Contact <${process.env.FROM_EMAIL || process.env.SMTP_USER}>`,
      to: process.env.TO_EMAILS,
      subject: `New inquiry from ${sanitize(name)}`,
      replyTo: sanitize(email),
      html,
    });

    return res.status(200).json({ ok: true, id: info.messageId });
  } catch (err) {
    console.error("/api/contact error", err);
    return res.status(500).json({ ok: false, error: "Internal Server Error" });
  }
});

app.listen(PORT, () => {
  console.log(`Contact API listening on http://localhost:${PORT}`);
});