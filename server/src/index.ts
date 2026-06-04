import express from "express";
import cors from "cors";
import "./db.js";
import { router } from "./routes.js";

const app = express();
app.use(cors());
app.use(express.json());

// הפרופיל הפעיל מגיע מ-header X-Profile-Id (ברירת מחדל: 1 = "בית")
app.use((req, _res, next) => {
  (req as any).profileId = Number(req.header("x-profile-id")) || 1;
  next();
});

app.use("/api", router);

const PORT = Number(process.env.PORT ?? 3001);
app.listen(PORT, () => {
  console.log(`✓ שרת ההוצאות פועל על http://localhost:${PORT}`);
});
