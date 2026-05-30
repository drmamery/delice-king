import { Router, type IRouter } from "express";
import healthRouter from "./health";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import reviewsRouter from "./reviews";
import ordersRouter from "./orders";
import couponsRouter from "./coupons";
import favoritesRouter from "./favorites";
import authRouter from "./auth";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(categoriesRouter);
router.use(productsRouter);
router.use(reviewsRouter);
router.use(ordersRouter);
router.use(couponsRouter);
router.use(favoritesRouter);
router.use(authRouter);
router.use(adminRouter);

export default router;
