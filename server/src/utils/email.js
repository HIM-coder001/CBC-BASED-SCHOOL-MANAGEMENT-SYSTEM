import nodemailer from "nodemailer";
import prisma from "../../prisma/client.js";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

const normalizeAddress = (value) => {
  const match = value.match(/<([^>]+)>/);
  return (match ? match[1] : value).trim().toLowerCase();
};

const parseSender = (value) => {
  const raw = (value || "").trim();
  if (!raw) return { email: "" };
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    const name = match[1].trim().replace(/^"|"$/g, "");
    return { email: match[2].trim(), ...(name ? { name } : {}) };
  }
  return { email: raw };
};

const resolveFromAddress = (host, user) => {
  const configured = process.env.SMTP_FROM?.trim();
  if (!configured) return user || "noreply@schoolhub.ke";
  if (host.toLowerCase() === "smtp.gmail.com" && user) {
    const fromDomain = normalizeAddress(configured).split("@")[1];
    const userDomain = normalizeAddress(user).split("@")[1];
    if (fromDomain !== userDomain) return user;
  }
  return configured;
};

const getBrevoConfig = () => {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!apiKey) return null;
  const senderValue = process.env.BREVO_SENDER_EMAIL?.trim()
    || process.env.SMTP_FROM?.trim()
    || process.env.SMTP_USER?.trim()
    || process.env.EMAIL_USER?.trim()
    || "";
  const parsed = parseSender(senderValue);
  const name = process.env.BREVO_SENDER_NAME?.trim() || parsed.name || "EDU LINK";
  return {
    apiKey,
    sender: { ...(parsed.email ? { email: parsed.email } : {}), name },
  };
};

const sendViaBrevo = async (config, { to, subject, html }) => {
  const payload = JSON.stringify({
    sender: config.sender,
    to: [{ email: to }],
    subject,
    htmlContent: html,
  });
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    try {
      response = await fetch(BREVO_API_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": config.apiKey,
        },
        body: payload,
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      const cause = err.cause?.code || err.cause?.message || err.name || err.message;
      throw new Error(`Brevo network error: ${cause}`);
    }
    if (!response.ok) {
      let detail = "";
      try {
        const data = await response.json();
        detail = data?.message || data?.error || "";
      } catch {
        detail = "";
      }
      throw new Error(detail ? `Brevo API ${response.status}: ${detail}` : `Brevo API returned ${response.status}`);
    }
    return response.json().catch(() => null);
  }
  return null;
};

const getMailConfig = () => {
  const host = process.env.SMTP_HOST || process.env.EMAIL_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT ?? process.env.EMAIL_PORT ?? 587);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === "true"
    : port === 465;
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user || pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return { transport, from: resolveFromAddress(host, user) };
};

export const sendEmail = async (to, subject, html, template = "general", schoolId = null) => {
  const settings = schoolId
    ? await prisma.schoolSettings.findFirst({ where: { schoolId } })
    : null;
  const SYSTEM_TEMPLATES = ["password_reset"];
  if (settings && !settings.emailEnabled && !SYSTEM_TEMPLATES.includes(template)) {
    console.log(`[Email:disabled] To ${to}: ${subject}`);
    return { ok: false, status: "DISABLED" };
  }

  const brevo = getBrevoConfig();
  const smtp = brevo ? null : getMailConfig();
  let status = "SENT";
  let errorMsg = null;

  if (brevo) {
    if (!brevo.sender.email) {
      status = "FAILED";
      errorMsg = "BREVO_SENDER_EMAIL is not configured";
      console.error(`[Email:failed] template=${template} error=${errorMsg}`);
    } else {
      try {
        await sendViaBrevo(brevo, { to, subject, html });
      } catch (err) {
        status = "FAILED";
        errorMsg = err.message;
        console.error(`[Email:failed] template=${template} error=${errorMsg}`);
      }
    }
  } else if (!smtp) {
    if (process.env.NODE_ENV === "production") {
      status = "FAILED";
      errorMsg = "Email transport is not configured";
      console.error(`[Email:failed] template=${template} error=${errorMsg}`);
    } else {
      console.log(`[Email:dev] To ${to}: ${subject}`);
      status = "DEV_LOG";
    }
  } else {
    try {
      await smtp.transport.sendMail({
        from: smtp.from,
        to,
        subject,
        html,
      });
    } catch (err) {
      status = "FAILED";
      errorMsg = err.message;
      console.error(`[Email:failed] template=${template} error=${errorMsg}`);
    }
  }

  try {
    await prisma.notificationLog.create({
      data: {
        schoolId: schoolId ?? settings?.schoolId ?? null,
        channel: "EMAIL",
        recipient: to,
        template,
        status,
        payload: { subject, error: errorMsg },
      },
    });
  } catch (err) {
    console.error(`[Email:log-failed] ${err.message}`);
  }

  return { ok: status === "SENT" || status === "DEV_LOG", status, error: errorMsg };
};
