import express from "express";
import {
  getSubscription,
  getBillingTerms,
  getBillingPayments,
  initiateSubscriptionPayment,
  getSubscriptionPaymentStatus,
  recordManualSubscriptionPayment,
} from "../controllers/billing.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize, authorizePlatform } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/subscription", protect, getSubscription);
router.get("/terms", protect, authorize("ADMIN"), getBillingTerms);
router.get("/payments", protect, authorize("ADMIN"), getBillingPayments);
router.post("/mpesa", protect, authorize("ADMIN"), validate(schemas.initiateSubscriptionPayment), initiateSubscriptionPayment);
router.get(
  "/payments/status/:checkoutRequestId",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.checkoutRequestIdParams),
  getSubscriptionPaymentStatus
);
router.post(
  "/manual",
  protect,
  authorizePlatform,
  validate(schemas.recordManualSubscriptionPayment),
  recordManualSubscriptionPayment
);

export default router;
