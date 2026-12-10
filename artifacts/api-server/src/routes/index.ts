import { Router, type IRouter } from "express";
import healthRouter from "./health";
import nutritionRouter from "./nutrition";
import recipesRouter from "./recipes";

const router: IRouter = Router();

router.use(healthRouter);
router.use(nutritionRouter);
router.use(recipesRouter);

export default router;
