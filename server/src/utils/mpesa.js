import axios from "axios";

const CONSUMER_KEY    = process.env.MPESA_CONSUMER_KEY;
const CONSUMER_SECRET = process.env.MPESA_CONSUMER_SECRET;
const ENV             = process.env.MPESA_ENV          || "sandbox";
const SHORTCODE       = process.env.MPESA_SHORTCODE || (ENV === "sandbox" ? "174379" : "");
const PASSKEY         = process.env.MPESA_PASSKEY;
const CALLBACK_URL    = process.env.MPESA_CALLBACK_URL;

const BASE_URL = ENV === "sandbox"
  ? "https://sandbox.safaricom.co.ke"
  : "https://api.safaricom.co.ke";

// Get OAuth token from Safaricom
export const getAccessToken = async () => {
  const credentials = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString("base64");
  const { data } = await axios.get(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
  });
  return data.access_token;
};

// Generate the password and timestamp for STK Push
const getTimestampAndPassword = () => {
  const timestamp = new Date()
    .toISOString()
    .replace(/[^0-9]/g, "")
    .slice(0, 14);
  const password = Buffer.from(`${SHORTCODE}${PASSKEY}${timestamp}`).toString("base64");
  return { timestamp, password };
};

export const isMpesaConfigured = () => Boolean(
  CONSUMER_KEY &&
  CONSUMER_SECRET &&
  PASSKEY &&
  SHORTCODE &&
  CALLBACK_URL &&
  !CONSUMER_KEY.includes("your_")
);

// Initiate STK Push — sends payment prompt to parent's phone
export const initiateSTKPush = async ({ phone, amount, accountRef, description }) => {
  if (!CONSUMER_KEY || !CONSUMER_SECRET || !PASSKEY || !SHORTCODE || !CALLBACK_URL) {
    throw Object.assign(new Error("M-Pesa is not fully configured"), { status: 503 });
  }
  const token = await getAccessToken();
  const { timestamp, password } = getTimestampAndPassword();

  // Normalize phone: 0712345678 → 254712345678
  const normalizedPhone = phone.startsWith("0")
    ? `254${phone.slice(1)}`
    : phone.startsWith("+")
    ? phone.slice(1)
    : phone;

  const { data } = await axios.post(
    `${BASE_URL}/mpesa/stkpush/v1/processrequest`,
    {
      BusinessShortCode: SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.ceil(amount),          // M-Pesa requires whole numbers
      PartyA: normalizedPhone,
      PartyB: SHORTCODE,
      PhoneNumber: normalizedPhone,
      CallBackURL: CALLBACK_URL,
      AccountReference: accountRef,
      TransactionDesc: description,
    },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  return data;
};

