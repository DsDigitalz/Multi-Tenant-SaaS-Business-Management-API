import { Router } from 'express';
import { AuthController } from './auth.controller';
import { validateRequest } from '../../middlewares/validate.middleware';
import { authenticateUser } from '../../middlewares/auth.middleware';
import { registerSchema, loginSchema, refreshTokenSchema } from './auth.validator';

const router = Router();

router.post('/register', validateRequest({ body: registerSchema }), AuthController.register);
router.post('/login', validateRequest({ body: loginSchema }), AuthController.login);
router.post('/refresh', validateRequest({ body: refreshTokenSchema }), AuthController.refresh);
router.post('/logout', validateRequest({ body: refreshTokenSchema }), AuthController.logout);

// Protected routes
router.get('/me', authenticateUser, AuthController.me);

export const authRouter = router;
