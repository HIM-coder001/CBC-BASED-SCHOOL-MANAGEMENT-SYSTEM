import jwt from "jsonwebtoken";
import prisma from "../../prisma/client.js";

export const protect = async (req,res,next) => {
    try {
        const authHeader = req.headers.authorization;

        if(!authHeader?.startsWith("Bearer ")) {
            return res.status(401).json({
                success : false ,
                message : "No token provided",
            });
        }

        const token = authHeader.slice(7).trim();
        if (!token) throw new Error("Missing token");

        const decoded = jwt.verify(token, process.env.JWT_SECRET, {
            issuer: "schoolhub-api",
            audience: "schoolhub-client",
        });
        const user = await prisma.user.findUnique({
            where: { id: Number(decoded.id) },
            select: { id: true, role: true, schoolId: true },
        });
        if (!user || user.role !== decoded.role || user.schoolId !== decoded.schoolId) {
            throw new Error("Invalid session");
        }

        req.user = { id: user.id, role: user.role, schoolId: user.schoolId };

        next();
        
    } catch (err) {
        return res.status(401).json({
            success : false,
            message : "Invalid token"
        });
        
    }
}