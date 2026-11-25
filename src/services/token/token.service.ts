import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.config';
import { CryptoUtil } from '../../utils/crypto';
import { UnauthorizedError } from '../../errors/app.error';

export interface JwtUserPayload {
  userId: string;
  email: string;
  tenantId: string;
  role: string;
  permissions: string[];
}

export interface GeneratedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export class TokenService {
  public static generateAccessToken(payload: JwtUserPayload): string {
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as any,
      subject: payload.userId,
      issuer: 'nexus-api'
    });
  }

  public static verifyAccessToken(token: string): JwtUserPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        issuer: 'nexus-api'
      }) as JwtUserPayload;
      return decoded;
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        throw new UnauthorizedError('Access token expired');
      }
      throw new UnauthorizedError('Invalid access token');
    }
  }

  public static generateRefreshToken(): {
    rawToken: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
  } {
    const rawToken = `${uuidv4()}.${CryptoUtil.generateRandomToken(32)}`;
    const tokenHash = CryptoUtil.hashToken(rawToken);
    const familyId = uuidv4();
    // Default 7 days
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    return { rawToken, tokenHash, familyId, expiresAt };
  }
}
