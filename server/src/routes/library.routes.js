import express from "express";
import { getBooks, createBook, loanBook, returnBook, getLoans } from "../controllers/library.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/books", protect, authorize("ADMIN", "TEACHER"), getBooks);
router.post("/books", protect, authorize("ADMIN"), validate(schemas.createBook), createBook);
router.get("/loans", protect, authorize("ADMIN", "TEACHER"), getLoans);
router.post("/loans", protect, authorize("ADMIN", "TEACHER"), validate(schemas.createBookLoan), loanBook);
router.put("/loans/:id/return", protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), returnBook);

export default router;
